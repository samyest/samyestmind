-- ============================================================================
--  samyest.mind — Saúde (Apple Watch, Hevy, foto da refeição) — RFC 0007
-- ============================================================================
--
--  ONDE RODAR
--    Supabase -> SQL Editor -> New query -> colar tudo -> Run
--    Precisa de supabase/desafio.sql e supabase/desafio_v2.sql já aplicados.
--
--  Pode rodar mais de uma vez sem problema.
--
--  O Supabase vai avisar "destructive operations" por causa dos DROP: eles só
--  trocam regras e policies. Nenhuma tabela e nenhum dado é apagado.
--
--  O QUE É
--    challenge_entries  — ganha o tipo 'cintura' (medida em cm). Comida e peso
--                         continuam onde já estavam.
--    saude_metas        — metas da conta: kcal, proteína, passos e altura.
--    saude_dias         — um registro por dia vindo do Apple Watch.
--    saude_treinos      — treinos do Hevy e do app Saúde.
--    saude_conexoes     — chave do Hevy e hash da chave do iPhone. RLS ligado e
--                         SEM policy: só as funções em api/ leem (SEC-092).
--    saude_fotos_uso    — quantas fotos foram analisadas em cada dia.
--
--  QUEM VÊ
--    Só a conta dona, como no Desafio.
-- ============================================================================


-- 1. Quem pode usar -----------------------------------------------------------

create or replace function public.saude_liberada()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce((auth.jwt() ->> 'email') = 'samirahmadpour@gmail.com', false);
$$;

revoke all on function public.saude_liberada() from public, anon;
grant execute on function public.saude_liberada() to authenticated;


-- 2. Cintura junto do peso e da comida ----------------------------------------

alter table public.challenge_entries
  drop constraint if exists challenge_entries_kind_check;

alter table public.challenge_entries
  add constraint challenge_entries_kind_check
  check (kind in ('peso', 'freela', 'vaga', 'meta', 'comida', 'alimento', 'cintura'));


-- 3. Metas --------------------------------------------------------------------

create table if not exists public.saude_metas (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  kcal        int  not null check (kcal between 1500 and 5000),
  proteina    int  not null check (proteina between 40 and 300),
  passos      int  not null check (passos between 1000 and 40000),
  altura_cm   int  check (altura_cm between 120 and 230),
  updated_at  timestamptz not null default now()
);

alter table public.saude_metas enable row level security;

drop policy if exists "own saude metas" on public.saude_metas;
create policy "own saude metas"
  on public.saude_metas
  for all
  to authenticated
  using (auth.uid() = user_id and public.saude_liberada())
  with check (auth.uid() = user_id and public.saude_liberada());


-- 4. Dias do Apple Watch ------------------------------------------------------
--    O navegador só lê. Quem grava é a api/saude/apple, pela função do passo 7.

create table if not exists public.saude_dias (
  user_id        uuid not null references auth.users(id) on delete cascade,
  day            date not null,
  passos         int,
  kcal_ativas    numeric,
  kcal_repouso   numeric,
  exercicio_min  numeric,
  sono_min       numeric,
  fc_repouso     numeric,
  updated_at     timestamptz not null default now(),
  primary key (user_id, day)
);

alter table public.saude_dias enable row level security;
revoke insert, update, delete, truncate on public.saude_dias from anon, authenticated;

drop policy if exists "ler saude dias" on public.saude_dias;
create policy "ler saude dias"
  on public.saude_dias
  for select
  to authenticated
  using (auth.uid() = user_id and public.saude_liberada());


-- 5. Treinos ------------------------------------------------------------------

create table if not exists public.saude_treinos (
  user_id      uuid not null references auth.users(id) on delete cascade,
  fonte        text not null check (fonte in ('hevy', 'apple')),
  externo_id   text not null check (char_length(externo_id) between 1 and 120),
  titulo       text not null default '',
  inicio       timestamptz not null,
  fim          timestamptz,
  series       int,
  volume_kg    numeric,
  kcal         numeric,
  exercicios   jsonb not null default '[]'::jsonb,
  updated_at   timestamptz not null default now(),
  primary key (user_id, fonte, externo_id)
);

create index if not exists saude_treinos_inicio_idx
  on public.saude_treinos (user_id, inicio desc);

alter table public.saude_treinos enable row level security;
revoke insert, update, delete, truncate on public.saude_treinos from anon, authenticated;

drop policy if exists "ler saude treinos" on public.saude_treinos;
create policy "ler saude treinos"
  on public.saude_treinos
  for select
  to authenticated
  using (auth.uid() = user_id and public.saude_liberada());


-- 6. Conexões e uso da foto: nada disso chega ao navegador ---------------------

create table if not exists public.saude_conexoes (
  user_id            uuid primary key references auth.users(id) on delete cascade,
  hevy_api_key       text,
  hevy_sync_em       timestamptz,
  apple_token_hash   text unique,
  apple_recebido_em  timestamptz,
  updated_at         timestamptz not null default now()
);

alter table public.saude_conexoes enable row level security;
revoke all on public.saude_conexoes from anon, authenticated;

create table if not exists public.saude_fotos_uso (
  user_id  uuid not null references auth.users(id) on delete cascade,
  day      date not null,
  total    int  not null default 0,
  primary key (user_id, day)
);

alter table public.saude_fotos_uso enable row level security;
revoke all on public.saude_fotos_uso from anon, authenticated;


-- Permissões por extenso: não dependem do padrão do projeto no Supabase.
grant select, insert, update, delete on public.saude_metas to authenticated;
grant select on public.saude_dias, public.saude_treinos to authenticated;
grant select, insert, update, delete
  on public.saude_dias, public.saude_treinos, public.saude_conexoes, public.saude_fotos_uso
  to service_role;


-- 7. Funções só da service role -----------------------------------------------

-- O iPhone manda o dia várias vezes, e às vezes só um pedaço dele. O que soma
-- ao longo do dia fica com o maior valor já visto, para um envio parcial não
-- apagar o total.
create or replace function public.gravar_saude_dias(p_user uuid, p_dias jsonb)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  n int;
begin
  insert into public.saude_dias as d
    (user_id, day, passos, kcal_ativas, kcal_repouso, exercicio_min, sono_min, fc_repouso, updated_at)
  select p_user, x.day, x.passos, x.kcal_ativas, x.kcal_repouso, x.exercicio_min, x.sono_min, x.fc_repouso, now()
  from jsonb_to_recordset(p_dias) as x(
    day date, passos int, kcal_ativas numeric, kcal_repouso numeric,
    exercicio_min numeric, sono_min numeric, fc_repouso numeric)
  on conflict (user_id, day) do update set
    passos        = greatest(d.passos, excluded.passos),
    kcal_ativas   = greatest(d.kcal_ativas, excluded.kcal_ativas),
    kcal_repouso  = greatest(d.kcal_repouso, excluded.kcal_repouso),
    exercicio_min = greatest(d.exercicio_min, excluded.exercicio_min),
    sono_min      = greatest(d.sono_min, excluded.sono_min),
    fc_repouso    = coalesce(excluded.fc_repouso, d.fc_repouso),
    updated_at    = now();
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke all on function public.gravar_saude_dias(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.gravar_saude_dias(uuid, jsonb) to service_role;

-- true = pode analisar mais uma foto hoje. Conta e confere no mesmo comando,
-- senão dois envios juntos passariam do limite.
create or replace function public.registrar_foto_saude(p_user uuid, p_limite int)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  usado int;
begin
  insert into public.saude_fotos_uso as u (user_id, day, total)
  values (p_user, (now() at time zone 'America/Sao_Paulo')::date, 1)
  on conflict (user_id, day) do update set total = u.total + 1
    where u.total < p_limite
  returning u.total into usado;
  return usado is not null;
end;
$$;

revoke all on function public.registrar_foto_saude(uuid, int) from public, anon, authenticated;
grant execute on function public.registrar_foto_saude(uuid, int) to service_role;


-- 8. Atualiza o cache de esquema ----------------------------------------------

notify pgrst, 'reload schema';


-- 9. Verificação --------------------------------------------------------------
--    Uma linha, com as quatro colunas true.

select
  (select count(*) = 5 and bool_and(c.relrowsecurity)
     from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname in ('saude_metas','saude_dias','saude_treinos','saude_conexoes','saude_fotos_uso')) as tabelas_com_rls,
  not has_table_privilege('authenticated', 'public.saude_conexoes', 'select')                           as conexoes_trancadas,
  not has_function_privilege('authenticated', 'public.gravar_saude_dias(uuid, jsonb)', 'execute')
    and not has_function_privilege('authenticated', 'public.registrar_foto_saude(uuid, int)', 'execute') as funcoes_trancadas,
  (select pg_get_constraintdef(oid) like '%cintura%'
     from pg_constraint where conname = 'challenge_entries_kind_check')                                  as cintura_liberada;
