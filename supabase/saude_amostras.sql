-- ============================================================================
--  samyest.mind — Saúde: leituras avulsas do iPhone — RFC 0007, SEC-094
-- ============================================================================
--
--  ONDE RODAR
--    Supabase -> SQL Editor -> New query -> colar tudo -> Run
--    Precisa de supabase/saude.sql já aplicado.
--
--  Pode rodar mais de uma vez sem problema. Nenhum dado é apagado.
--
--  O QUE É
--    O app grátis Actually Free Health Data não manda o total do dia: manda cada
--    leitura nova, uma vez só. Para somar é preciso guardar as leituras.
--
--    saude_amostras          — leituras dos últimos 60 dias. RLS ligado e SEM
--                              policy: só as funções em api/ mexem.
--    gravar_saude_amostras   — guarda, tira as apagadas e refaz o total do dia.
-- ============================================================================


-- 1. Leituras -----------------------------------------------------------------
--    valor no sono: 1 = dormindo, 0 = acordado no meio da noite.

create table if not exists public.saude_amostras (
  user_id  uuid not null references auth.users(id) on delete cascade,
  id       uuid not null,
  tipo     text not null check (tipo in ('passos', 'kcal_ativas', 'exercicio_min', 'fc_repouso', 'sono_min')),
  day      date not null,
  origem   text not null default '' check (char_length(origem) <= 120),
  inicio   timestamptz not null,
  fim      timestamptz not null,
  valor    numeric not null check (valor >= 0),
  primary key (user_id, id),
  check (fim >= inicio)
);

create index if not exists saude_amostras_dia_idx
  on public.saude_amostras (user_id, day, tipo);

alter table public.saude_amostras enable row level security;
revoke all on public.saude_amostras from anon, authenticated;
grant select, insert, update, delete on public.saude_amostras to service_role;


-- 2. Total de um dia ----------------------------------------------------------
--    iPhone e relógio contam os mesmos passos. Como no app Saúde, vale o
--    relógio, e o iPhone só completa os horários que ele não cobriu.

create or replace function public.saude_total_do_dia(p_user uuid, p_day date, p_tipo text)
returns numeric
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  o        record;
  coberto  tstzmultirange := '{}';
  total    numeric;
  parcial  numeric;
begin
  if p_tipo = 'fc_repouso' then
    select a.valor into total
      from public.saude_amostras a
     where a.user_id = p_user and a.day = p_day and a.tipo = p_tipo
     order by a.inicio desc
     limit 1;
    return total;
  end if;

  for o in
    select a.origem,
           range_agg(tstzrange(a.inicio, a.fim, '[]'))                             as tudo,
           range_agg(tstzrange(a.inicio, a.fim, '[]')) filter (where a.valor > 0)  as dormindo
      from public.saude_amostras a
     where a.user_id = p_user and a.day = p_day and a.tipo = p_tipo
     group by a.origem
     order by case when a.origem ilike '%watch%' then 1 when a.origem ilike '%iphone%' then 3 else 2 end, a.origem
  loop
    if p_tipo = 'sono_min' then
      select sum(extract(epoch from upper(t) - lower(t))) / 60 into parcial
        from unnest(coalesce(o.dormindo, '{}'::tstzmultirange) - coberto) as t;
    else
      select sum(a.valor * case
               when a.fim = a.inicio then case when coberto @> a.inicio then 0 else 1 end
               else 1 - coalesce((select sum(extract(epoch from upper(t) - lower(t)))
                                    from unnest(tstzmultirange(tstzrange(a.inicio, a.fim, '[]')) * coberto) as t), 0)
                        / extract(epoch from a.fim - a.inicio)
             end) into parcial
        from public.saude_amostras a
       where a.user_id = p_user and a.day = p_day and a.tipo = p_tipo and a.origem = o.origem;
    end if;
    total := coalesce(total, 0) + coalesce(parcial, 0);
    coberto := coberto + o.tudo;
  end loop;
  return total;
end;
$$;

revoke all on function public.saude_total_do_dia(uuid, date, text) from public, anon, authenticated;
grant execute on function public.saude_total_do_dia(uuid, date, text) to service_role;


-- 3. Gravar -------------------------------------------------------------------
--    Reenvio da mesma leitura não soma de novo: o id é o do HealthKit. O total é
--    refeito, e não o maior, porque o relógio troca leituras antigas por outras.

create or replace function public.gravar_saude_amostras(p_user uuid, p_amostras jsonb, p_apagadas jsonb)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  hoje     date := (now() at time zone 'America/Sao_Paulo')::date;
  mudou    jsonb;
  mudou2   jsonb;
  r        record;
  total    numeric;
  n        int := 0;
begin
  -- Dois envios ao mesmo tempo somariam sem ver um ao outro.
  perform pg_advisory_xact_lock(hashtextextended('saude_amostras:' || p_user::text, 0));

  delete from public.saude_amostras where user_id = p_user and day < hoje - 60;

  -- Fora da janela o resto do dia já foi embora, e o total sairia pela metade.
  with novas as (
    insert into public.saude_amostras (user_id, id, tipo, day, origem, inicio, fim, valor)
    select p_user, x.id, x.tipo, x.day, x.origem, x.inicio, x.fim, x.valor
      from jsonb_to_recordset(p_amostras) as x(
        id uuid, tipo text, day date, origem text, inicio timestamptz, fim timestamptz, valor numeric)
     where x.day between hoje - 60 and hoje + 1
    on conflict (user_id, id) do nothing
    returning day, tipo
  )
  select coalesce(jsonb_agg(distinct jsonb_build_object('day', day, 'tipo', tipo)), '[]') into mudou from novas;

  with fora as (
    delete from public.saude_amostras a
     using jsonb_array_elements_text(p_apagadas) as x(id)
     where a.user_id = p_user and a.id = x.id::uuid
    returning a.day, a.tipo
  )
  select coalesce(jsonb_agg(distinct jsonb_build_object('day', day, 'tipo', tipo)), '[]') into mudou2 from fora;

  for r in select distinct x.day, x.tipo from jsonb_to_recordset(mudou || mudou2) as x(day date, tipo text) loop
    total := public.saude_total_do_dia(p_user, r.day, r.tipo);
    total := least(round(total, case when r.tipo = 'passos' then 0 else 1 end),
                   case r.tipo when 'passos' then 100000 when 'kcal_ativas' then 10000 when 'fc_repouso' then 220 else 1440 end);
    insert into public.saude_dias as d (user_id, day, passos, kcal_ativas, exercicio_min, sono_min, fc_repouso, updated_at)
    values (p_user, r.day,
      case when r.tipo = 'passos' then total::int end,
      case when r.tipo = 'kcal_ativas' then total end,
      case when r.tipo = 'exercicio_min' then total end,
      case when r.tipo = 'sono_min' then total end,
      case when r.tipo = 'fc_repouso' then total end,
      now())
    on conflict (user_id, day) do update set
      passos        = case when r.tipo = 'passos' then excluded.passos else d.passos end,
      kcal_ativas   = case when r.tipo = 'kcal_ativas' then excluded.kcal_ativas else d.kcal_ativas end,
      exercicio_min = case when r.tipo = 'exercicio_min' then excluded.exercicio_min else d.exercicio_min end,
      sono_min      = case when r.tipo = 'sono_min' then excluded.sono_min else d.sono_min end,
      fc_repouso    = case when r.tipo = 'fc_repouso' then excluded.fc_repouso else d.fc_repouso end,
      updated_at    = now();
    n := n + 1;
  end loop;
  return n;
end;
$$;

revoke all on function public.gravar_saude_amostras(uuid, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.gravar_saude_amostras(uuid, jsonb, jsonb) to service_role;


-- 4. Atualiza o cache de esquema ----------------------------------------------

notify pgrst, 'reload schema';


-- 5. Verificação --------------------------------------------------------------
--    Uma linha, com as três colunas true.

select
  (select c.relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'saude_amostras')                                              as tabela_com_rls,
  not has_table_privilege('authenticated', 'public.saude_amostras', 'select')                                 as leituras_trancadas,
  not has_function_privilege('authenticated', 'public.gravar_saude_amostras(uuid, jsonb, jsonb)', 'execute')
    and has_function_privilege('service_role', 'public.gravar_saude_amostras(uuid, jsonb, jsonb)', 'execute') as funcao_trancada;
