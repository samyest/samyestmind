-- ============================================================================
--  samyest.mind — Saúde: batimentos, variabilidade, peso, fases do sono e
--  detalhes dos treinos — RFC 0007, SEC-094
-- ============================================================================
--
--  ONDE RODAR
--    Supabase -> SQL Editor -> New query -> colar tudo -> Run
--    Precisa de supabase/saude.sql e supabase/saude_amostras.sql já aplicados.
--
--  Pode rodar mais de uma vez sem problema. Nenhum dado é apagado: o aviso de
--  "destructive operations" é só a troca da regra que lista os tipos de leitura.
-- ============================================================================


-- 1. Colunas novas ------------------------------------------------------------

alter table public.saude_dias
  add column if not exists fc_media       numeric,
  add column if not exists fc_min         numeric,
  add column if not exists fc_max         numeric,
  add column if not exists fc_horas       jsonb,
  add column if not exists vfc_ms         numeric,
  add column if not exists peso_kg        numeric,
  add column if not exists sono_profundo  numeric,
  add column if not exists sono_rem       numeric,
  add column if not exists sono_leve      numeric,
  add column if not exists sono_acordado  numeric;

alter table public.saude_treinos
  add column if not exists distancia_km  numeric,
  add column if not exists fc_media      numeric,
  add column if not exists fc_max        numeric;

alter table public.saude_amostras
  add column if not exists fase text;

alter table public.saude_amostras drop constraint if exists saude_amostras_fase_check;
alter table public.saude_amostras add constraint saude_amostras_fase_check
  check (fase in ('profundo', 'rem', 'leve', 'acordado', 'dormindo'));

alter table public.saude_amostras drop constraint if exists saude_amostras_tipo_check;
alter table public.saude_amostras add constraint saude_amostras_tipo_check
  check (tipo in ('passos', 'kcal_ativas', 'exercicio_min', 'fc_repouso', 'sono_min', 'fc', 'vfc_ms', 'peso_kg'));


-- 2. Fases do sono ------------------------------------------------------------
--    Mesma regra do total: vale o relógio, e o resto só completa os buracos.

create or replace function public.saude_fases_do_sono(p_user uuid, p_day date)
returns table (fase text, minutos numeric)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  o        record;
  coberto  tstzmultirange := '{}';
begin
  for o in
    select a.origem, range_agg(tstzrange(a.inicio, a.fim, '[]')) as tudo
      from public.saude_amostras a
     where a.user_id = p_user and a.day = p_day and a.tipo = 'sono_min'
     group by a.origem
     order by case when a.origem ilike '%watch%' then 1 when a.origem ilike '%iphone%' then 3 else 2 end, a.origem
  loop
    return query
      select f.fase, sum(extract(epoch from upper(t) - lower(t))) / 60
        from (select a.fase, range_agg(tstzrange(a.inicio, a.fim, '[]')) as trechos
                from public.saude_amostras a
               where a.user_id = p_user and a.day = p_day and a.tipo = 'sono_min'
                 and a.origem = o.origem and a.fase is not null
               group by a.fase) f,
             unnest(f.trechos - coberto) as t
       group by f.fase;
    coberto := coberto + o.tudo;
  end loop;
end;
$$;

revoke all on function public.saude_fases_do_sono(uuid, date) from public, anon, authenticated;
grant execute on function public.saude_fases_do_sono(uuid, date) to service_role;


-- 3. Gravar -------------------------------------------------------------------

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
  -- Leitura repetida não entra de novo, mas ganha a fase do sono se não tinha.
  with novas as (
    insert into public.saude_amostras as a (user_id, id, tipo, day, origem, inicio, fim, valor, fase)
    select distinct on (x.id) p_user, x.id, x.tipo, x.day, x.origem, x.inicio, x.fim, x.valor, x.fase
      from jsonb_to_recordset(p_amostras) as x(
        id uuid, tipo text, day date, origem text, inicio timestamptz, fim timestamptz, valor numeric, fase text)
     where x.day between hoje - 60 and hoje + 1
    on conflict (user_id, id) do update set fase = excluded.fase
      where a.fase is null and excluded.fase is not null
    returning a.day, a.tipo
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
    insert into public.saude_dias (user_id, day) values (p_user, r.day) on conflict (user_id, day) do nothing;

    if r.tipo = 'fc' then
      update public.saude_dias d
         set fc_media = f.media, fc_min = f.menor, fc_max = f.maior, fc_horas = f.horas, updated_at = now()
        from (select round(sum(h.soma) / sum(h.qtd)) as media, round(min(h.menor)) as menor, round(max(h.maior)) as maior,
                     jsonb_agg(jsonb_build_array(h.hora, round(h.menor), round(h.maior)) order by h.hora) as horas
                from (select extract(hour from a.inicio at time zone 'America/Sao_Paulo')::int as hora,
                             min(a.valor) as menor, max(a.valor) as maior, sum(a.valor) as soma, count(*) as qtd
                        from public.saude_amostras a
                       where a.user_id = p_user and a.day = r.day and a.tipo = 'fc'
                       group by 1) h) f
       where d.user_id = p_user and d.day = r.day;

    elsif r.tipo = 'vfc_ms' then
      update public.saude_dias d
         set vfc_ms = (select round(avg(a.valor)) from public.saude_amostras a
                        where a.user_id = p_user and a.day = r.day and a.tipo = 'vfc_ms'),
             updated_at = now()
       where d.user_id = p_user and d.day = r.day;

    elsif r.tipo = 'peso_kg' then
      update public.saude_dias d
         set peso_kg = (select round(a.valor, 1) from public.saude_amostras a
                         where a.user_id = p_user and a.day = r.day and a.tipo = 'peso_kg'
                         order by a.inicio desc limit 1),
             updated_at = now()
       where d.user_id = p_user and d.day = r.day;

    else
      total := public.saude_total_do_dia(p_user, r.day, r.tipo);
      total := least(round(total, case when r.tipo = 'passos' then 0 else 1 end),
                     case r.tipo when 'passos' then 100000 when 'kcal_ativas' then 10000 when 'fc_repouso' then 220 else 1440 end);
      update public.saude_dias d set
        passos        = case when r.tipo = 'passos' then total::int else d.passos end,
        kcal_ativas   = case when r.tipo = 'kcal_ativas' then total else d.kcal_ativas end,
        exercicio_min = case when r.tipo = 'exercicio_min' then total else d.exercicio_min end,
        sono_min      = case when r.tipo = 'sono_min' then total else d.sono_min end,
        fc_repouso    = case when r.tipo = 'fc_repouso' then total else d.fc_repouso end,
        updated_at    = now()
      where d.user_id = p_user and d.day = r.day;

      if r.tipo = 'sono_min' then
        update public.saude_dias d
           set sono_profundo = f.profundo, sono_rem = f.rem, sono_leve = f.leve, sono_acordado = f.acordado
          from (select round(sum(s.minutos) filter (where s.fase = 'profundo')) as profundo,
                       round(sum(s.minutos) filter (where s.fase = 'rem'))      as rem,
                       round(sum(s.minutos) filter (where s.fase = 'leve'))     as leve,
                       round(sum(s.minutos) filter (where s.fase = 'acordado')) as acordado
                  from public.saude_fases_do_sono(p_user, r.day) s) f
         where d.user_id = p_user and d.day = r.day;
      end if;
    end if;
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
  (select count(*) = 13 from information_schema.columns
    where table_schema = 'public'
      and ((table_name = 'saude_dias' and column_name in ('fc_media','fc_min','fc_max','fc_horas','vfc_ms','peso_kg','sono_profundo','sono_rem','sono_leve','sono_acordado'))
        or (table_name = 'saude_treinos' and column_name in ('distancia_km','fc_media','fc_max'))))            as colunas_novas,
  (select pg_get_constraintdef(oid) like '%vfc_ms%'
     from pg_constraint where conname = 'saude_amostras_tipo_check')                                          as tipos_novos,
  not has_function_privilege('authenticated', 'public.gravar_saude_amostras(uuid, jsonb, jsonb)', 'execute')
    and not has_function_privilege('authenticated', 'public.saude_fases_do_sono(uuid, date)', 'execute')       as funcoes_trancadas;
