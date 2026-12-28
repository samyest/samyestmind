-- ============================================================================
--  samyest.mind — Saúde para convidados e para Android — RFC 0008,
--  SEC-093, SEC-094 e SEC-096
-- ============================================================================
--
--  ONDE RODAR
--    Supabase -> SQL Editor -> New query -> colar tudo -> Run
--    Precisa de supabase/saude_completa.sql já aplicado.
--
--  Pode rodar mais de uma vez sem problema. Nenhum dado é apagado: o aviso de
--  "destructive operations" é só a troca de regras, policies e do gatilho.
--
--  O QUE É
--    saude_convidados   — emails que o dono liberou. Só ele vê e mexe.
--    saude_liberada()   — passa a aceitar o dono OU um email da lista. As policies
--                         e as rotas já perguntam a ela, então nada mais muda.
--    saude_consentimentos — quando cada convidado aceitou guardar dado de saúde.
-- ============================================================================


-- 1. Dono e convidados --------------------------------------------------------

create or replace function public.saude_dono()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce((auth.jwt() ->> 'email') = 'samirahmadpour@gmail.com', false);
$$;

revoke all on function public.saude_dono() from public, anon;
grant execute on function public.saude_dono() to authenticated;

create table if not exists public.saude_convidados (
  email       text primary key check (email = lower(btrim(email)) and email like '%_@_%._%' and char_length(email) <= 254),
  created_at  timestamptz not null default now()
);

alter table public.saude_convidados enable row level security;
revoke all on public.saude_convidados from anon, authenticated;
grant select, insert, delete on public.saude_convidados to authenticated;

drop policy if exists "dono cuida dos convidados" on public.saude_convidados;
create policy "dono cuida dos convidados"
  on public.saude_convidados
  for all
  to authenticated
  using (public.saude_dono())
  with check (public.saude_dono());

-- security definer: o convidado não pode ler a lista, só saber se está nela.
create or replace function public.saude_liberada()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.saude_dono()
      or exists (select 1
                   from auth.users u
                   join public.saude_convidados c on c.email = lower(u.email)
                  where u.id = auth.uid() and u.email_confirmed_at is not null);
$$;

revoke all on function public.saude_liberada() from public, anon;
grant execute on function public.saude_liberada() to authenticated;


-- 2. Tirou da lista, o celular para de enviar -----------------------------------
--    A chave do celular não passa por saude_liberada(): sem isto ela continuaria
--    gravando. O que já veio fica, e volta a aparecer se a pessoa for liberada.

create or replace function public.saude_convidado_saiu()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.saude_conexoes x
   using auth.users u
   where u.id = x.user_id and lower(u.email) = old.email;
  return old;
end;
$$;

revoke all on function public.saude_convidado_saiu() from public, anon, authenticated;

drop trigger if exists saude_convidado_saiu on public.saude_convidados;
create trigger saude_convidado_saiu
  after delete on public.saude_convidados
  for each row execute function public.saude_convidado_saiu();


-- 3. Comida, peso e cintura do convidado ----------------------------------------
--    A policy antiga, do Desafio, continua só do dono. Esta abre só estes tipos.

drop policy if exists "lancamentos da saude" on public.challenge_entries;
create policy "lancamentos da saude"
  on public.challenge_entries
  for all
  to authenticated
  using (auth.uid() = user_id and kind in ('peso', 'cintura', 'comida', 'alimento') and public.saude_liberada())
  with check (auth.uid() = user_id and kind in ('peso', 'cintura', 'comida', 'alimento') and public.saude_liberada());


-- 4. Consentimento --------------------------------------------------------------

create table if not exists public.saude_consentimentos (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  aceito_em  timestamptz not null default now()
);

alter table public.saude_consentimentos enable row level security;
revoke all on public.saude_consentimentos from anon, authenticated;
grant select, insert on public.saude_consentimentos to authenticated;
grant select on public.saude_consentimentos to service_role;

drop policy if exists "ler meu consentimento" on public.saude_consentimentos;
create policy "ler meu consentimento"
  on public.saude_consentimentos
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "dar meu consentimento" on public.saude_consentimentos;
create policy "dar meu consentimento"
  on public.saude_consentimentos
  for insert
  to authenticated
  with check (auth.uid() = user_id and public.saude_liberada());


-- 5. Apagar os próprios dados ----------------------------------------------------
--    Vale até para quem já saiu da lista. Do Desafio, só os tipos da Saúde.

create or replace function public.apagar_minha_saude()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  eu uuid := auth.uid();
begin
  if eu is null then raise exception 'sem sessão'; end if;
  delete from public.saude_conexoes       where user_id = eu;
  delete from public.saude_amostras       where user_id = eu;
  delete from public.saude_dias           where user_id = eu;
  delete from public.saude_treinos        where user_id = eu;
  delete from public.saude_metas          where user_id = eu;
  delete from public.saude_consentimentos where user_id = eu;
  delete from public.challenge_entries    where user_id = eu and kind in ('peso', 'cintura', 'comida', 'alimento');
end;
$$;

revoke all on function public.apagar_minha_saude() from public, anon;
grant execute on function public.apagar_minha_saude() to authenticated;


-- 6. Android ----------------------------------------------------------------------
--    grupo = a noite inteira a que o trecho de sono pertence. O Android reescreve a
--    noite quando a pessoa corrige o horário, e os trechos antigos precisam sair.

alter table public.saude_treinos drop constraint if exists saude_treinos_fonte_check;
alter table public.saude_treinos add constraint saude_treinos_fonte_check
  check (fonte in ('hevy', 'apple', 'android'));

alter table public.saude_amostras add column if not exists grupo uuid;

create index if not exists saude_amostras_grupo_idx
  on public.saude_amostras (user_id, grupo) where grupo is not null;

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

  -- Sai o que foi apagado no celular e o que sobrou de uma noite reescrita.
  with fora as (
    delete from public.saude_amostras a
     where a.user_id = p_user
       and (a.id in (select x.id::uuid from jsonb_array_elements_text(p_apagadas) as x(id))
         or a.grupo in (select x.id::uuid from jsonb_array_elements_text(p_apagadas) as x(id))
         or (a.grupo in (select x.grupo from jsonb_to_recordset(p_amostras) as x(grupo uuid) where x.grupo is not null)
             and a.id not in (select x.id from jsonb_to_recordset(p_amostras) as x(id uuid) where x.id is not null)))
    returning a.day, a.tipo
  )
  select coalesce(jsonb_agg(distinct jsonb_build_object('day', day, 'tipo', tipo)), '[]') into mudou2 from fora;

  -- Fora da janela o resto do dia já foi embora, e o total sairia pela metade.
  -- Leitura igual à guardada não conta de novo; corrigida no celular, troca.
  with novas as (
    insert into public.saude_amostras as a (user_id, id, tipo, day, origem, inicio, fim, valor, fase, grupo)
    select distinct on (x.id) p_user, x.id, x.tipo, x.day, x.origem, x.inicio, x.fim, x.valor, x.fase, x.grupo
      from jsonb_to_recordset(p_amostras) as x(
        id uuid, tipo text, day date, origem text, inicio timestamptz, fim timestamptz, valor numeric, fase text, grupo uuid)
     where x.day between hoje - 60 and hoje + 1
    on conflict (user_id, id) do update
      set inicio = excluded.inicio, fim = excluded.fim, valor = excluded.valor, fase = coalesce(excluded.fase, a.fase)
      where a.day = excluded.day and a.tipo = excluded.tipo
        and ((a.inicio, a.fim, a.valor) is distinct from (excluded.inicio, excluded.fim, excluded.valor)
          or (excluded.fase is not null and a.fase is distinct from excluded.fase))
    returning a.day, a.tipo
  )
  select coalesce(jsonb_agg(distinct jsonb_build_object('day', day, 'tipo', tipo)), '[]') into mudou from novas;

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
      -- least() ignora null: sem este if, o dia que ficou sem leitura viraria o teto.
      if total is not null then
        total := least(round(total, case when r.tipo = 'passos' then 0 else 1 end),
                       case r.tipo when 'passos' then 100000 when 'kcal_ativas' then 10000 when 'fc_repouso' then 220 else 1440 end);
      end if;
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


-- 7. Atualiza o cache de esquema --------------------------------------------------

notify pgrst, 'reload schema';


-- 8. Verificação ------------------------------------------------------------------
--    Uma linha, com as quatro colunas true.

select
  (select count(*) = 2 and bool_and(c.relrowsecurity)
     from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname in ('saude_convidados', 'saude_consentimentos'))          as tabelas_com_rls,
  (select count(*) = 1 from pg_policies
    where schemaname = 'public' and tablename = 'challenge_entries' and policyname = 'lancamentos da saude') as comida_do_convidado,
  (select count(*) = 1 from pg_trigger where tgname = 'saude_convidado_saiu' and not tgisinternal)     as remocao_corta_o_envio,
  (select pg_get_constraintdef(oid) like '%android%' from pg_constraint where conname = 'saude_treinos_fonte_check')
    and not has_function_privilege('authenticated', 'public.gravar_saude_amostras(uuid, jsonb, jsonb)', 'execute') as android_pronto;
