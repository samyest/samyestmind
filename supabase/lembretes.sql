-- ============================================================================
--  samyest.mind — lembretes com o site fechado (RFC 0014)
-- ============================================================================
--
--  ONDE RODAR
--    Supabase -> SQL Editor -> New query -> colar tudo -> Run
--    Depois de todos os outros arquivos desta pasta. Pode rodar mais de uma vez.
--
--  DEPOIS DESTE ARQUIVO
--    O segredo que liga o banco ao servidor entra por um comando à parte, que o
--    scripts/chaves-lembretes.mjs copia. Ele nunca fica escrito aqui. Sem ele,
--    nada é enviado e nada quebra.
--
--  COMO FUNCIONA
--    A cada minuto o pg_cron pergunta se algo vence. Só quando vence ele chama
--    /api/lembretes/enviar, que reserva os avisos, manda e confirma.
-- ============================================================================

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;


-- 1. Quando a data ou a hora mudou ---------------------------------------------
--    Uma tarefa criada hoje para hoje, com aviso de "1 dia antes", já nasce com o
--    momento do aviso no passado. Com esta data dá para saber disso e avisar na hora.

alter table public.tasks add column if not exists marcada_em timestamptz;

create or replace function public.tarefa_marcada_em()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if tg_op = 'INSERT' or new.date is distinct from old.date or new.time is distinct from old.time then
    new.marcada_em := now();
  else
    new.marcada_em := old.marcada_em;
  end if;
  return new;
end $$;

revoke all on function public.tarefa_marcada_em() from public, anon, authenticated;

drop trigger if exists tasks_marcada_em on public.tasks;
create trigger tasks_marcada_em
  before insert or update on public.tasks
  for each row execute function public.tarefa_marcada_em();

create index if not exists tasks_com_hora on public.tasks (date)
  where time is not null and completed_at is null;


-- 2. Preferências de cada pessoa -----------------------------------------------
--    Fora de profiles de propósito: quem divide um projeto lê o perfil dos outros.

create table if not exists public.lembretes_config (
  user_id       uuid primary key references auth.users(id) on delete cascade,
  fuso          text not null default 'America/Sao_Paulo' check (char_length(fuso) between 1 and 64),
  minutos       int  not null default 10 check (minutos in (-1, 0, 10, 30, 60, 1440)),
  resumo        boolean not null default false,
  resumo_hora   text not null default '08:00' check (resumo_hora ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  esconder_nome boolean not null default false,
  regra_em      timestamptz not null default now()
);

-- Um fuso que o Postgres não conhece derrubaria a consulta de todo mundo.
create or replace function public.lembretes_config_confere()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  begin
    perform now() at time zone new.fuso;
  exception when others then
    raise exception 'fuso desconhecido' using errcode = '22023';
  end;
  if tg_op = 'INSERT' or new.minutos is distinct from old.minutos or new.fuso is distinct from old.fuso then
    new.regra_em := now();
  else
    new.regra_em := old.regra_em;
  end if;
  return new;
end $$;

revoke all on function public.lembretes_config_confere() from public, anon, authenticated;

drop trigger if exists lembretes_config_confere on public.lembretes_config;
create trigger lembretes_config_confere
  before insert or update on public.lembretes_config
  for each row execute function public.lembretes_config_confere();

alter table public.lembretes_config enable row level security;
revoke all on public.lembretes_config from anon, authenticated;
grant select, insert, update on public.lembretes_config to authenticated;

drop policy if exists lembretes_config_propria on public.lembretes_config;
create policy lembretes_config_propria on public.lembretes_config
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));


-- 3. A antecedência escolhida em cada item ---------------------------------------
--    É de cada pessoa: tirar o aviso de uma reunião não tira o dos outros.

create table if not exists public.lembretes_escolhas (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  task_id    uuid references public.tasks(id) on delete cascade,
  routine_id uuid references public.routines(id) on delete cascade,
  minutos    int not null check (minutos in (-1, 0, 10, 30, 60, 1440)),
  mudada_em  timestamptz not null default now(),
  check (num_nonnulls(task_id, routine_id) = 1),
  unique (user_id, task_id),
  unique (user_id, routine_id)
);

create index if not exists lembretes_escolhas_tarefa on public.lembretes_escolhas (task_id);
create index if not exists lembretes_escolhas_rotina on public.lembretes_escolhas (routine_id);

create or replace function public.lembretes_escolha_mudou()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  new.mudada_em := now();
  return new;
end $$;

revoke all on function public.lembretes_escolha_mudou() from public, anon, authenticated;

drop trigger if exists lembretes_escolha_mudou on public.lembretes_escolhas;
create trigger lembretes_escolha_mudou
  before insert or update on public.lembretes_escolhas
  for each row execute function public.lembretes_escolha_mudou();

alter table public.lembretes_escolhas enable row level security;
revoke all on public.lembretes_escolhas from anon, authenticated;
grant select, insert, update, delete on public.lembretes_escolhas to authenticated;

-- O exists passa pelo RLS de tasks e de routines: só dá para escolher em item
-- que a pessoa vê.
drop policy if exists lembretes_escolhas_proprias on public.lembretes_escolhas;
create policy lembretes_escolhas_proprias on public.lembretes_escolhas
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (task_id is null or exists (select 1 from public.tasks t where t.id = task_id))
    and (routine_id is null or exists (select 1 from public.routines r where r.id = routine_id))
  );


-- 4. Aparelhos -------------------------------------------------------------------
--    O endereço vem do navegador, e o nosso servidor vai chamá-lo: só entram os
--    serviços de aviso conhecidos (SEC-101). A api confere de novo antes de chamar.

create or replace function public.endereco_de_aviso_ok(p_endereco text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_endereco ~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)+push\.apple\.com|([a-z0-9-]+\.)+notify\.windows\.com)/[!-~]+$'
     and char_length(p_endereco) <= 1000
$$;

create table if not exists public.lembretes_aparelhos (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  endereco   text not null unique check (public.endereco_de_aviso_ok(endereco)),
  p256dh     text not null check (p256dh ~ '^[A-Za-z0-9_-]{87}$'),
  auth       text not null check (auth ~ '^[A-Za-z0-9_-]{22}$'),
  visto_em   timestamptz not null default now(),
  testado_em timestamptz
);

create index if not exists lembretes_aparelhos_pessoa on public.lembretes_aparelhos (user_id, visto_em);

-- Sem leitura pelo navegador: as chaves do aparelho não voltam (SEC-102).
alter table public.lembretes_aparelhos enable row level security;
revoke all on public.lembretes_aparelhos from anon, authenticated;

-- Liga este aparelho para quem está na conta. Se ele era de outra conta, passa a ser
-- desta: o mesmo navegador não pode receber os avisos de duas pessoas.
create or replace function public.ligar_lembretes(p_endereco text, p_p256dh text, p_auth text, p_fuso text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_eu uuid := auth.uid();
begin
  if v_eu is null then
    raise exception 'sem sessão' using errcode = '42501';
  end if;

  insert into lembretes_config (user_id, fuso) values (v_eu, p_fuso)
  on conflict (user_id) do update set fuso = excluded.fuso;

  insert into lembretes_aparelhos (user_id, endereco, p256dh, auth)
  values (v_eu, p_endereco, p_p256dh, p_auth)
  on conflict (endereco) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, visto_em = now();

  delete from lembretes_aparelhos
   where id in (select id from lembretes_aparelhos where user_id = v_eu
                 order by visto_em desc, id offset 10);
end $$;

create or replace function public.desligar_lembretes(p_endereco text)
returns void
language sql
security definer
set search_path = public
as $$
  delete from lembretes_aparelhos where endereco = p_endereco and user_id = auth.uid();
$$;

revoke execute on function public.ligar_lembretes(text, text, text, text) from public, anon;
revoke execute on function public.desligar_lembretes(text) from public, anon;
grant execute on function public.ligar_lembretes(text, text, text, text) to authenticated;
grant execute on function public.desligar_lembretes(text) to authenticated;


-- 5. Avisos reservados e entregues -------------------------------------------------
--    A chave é pessoa, origem e hora do item. A origem da tarefa de uma rotina é a
--    rotina: abrir o site entre um e outro não pode render dois avisos.

create table if not exists public.lembretes_enviados (
  user_id      uuid not null references auth.users(id) on delete cascade,
  origem       uuid not null,
  hora         timestamptz not null,
  tentativas   int not null default 1,
  reservado_em timestamptz not null default now(),
  entregue_em  timestamptz,
  primary key (user_id, origem, hora)
);

alter table public.lembretes_enviados enable row level security;
revoke all on public.lembretes_enviados from anon, authenticated;


-- 6. O que vence agora ---------------------------------------------------------------

create or replace function public.lembretes_vencidos(p_agora timestamptz)
returns table (user_id uuid, origem uuid, hora timestamptz, tipo text, item uuid,
               titulo text, fuso text, tarefas int, eventos int)
language sql
stable
security definer
set search_path = public
as $$
  with pessoas as (
    select c.* , (p_agora at time zone c.fuso)::date as hoje
      from lembretes_config c
     where exists (select 1 from lembretes_aparelhos a where a.user_id = c.user_id)
  ),
  -- O acesso é o de agora: quem saiu do projeto não recebe mais nada dele (SEC-103).
  tarefas_da_pessoa as (
    select p.user_id as pessoa, t.*
      from pessoas p
      join tasks t on t.date between p.hoje - 1 and p.hoje + 2
     where t.completed_at is null
       and case
             when t.project_id is null then t.user_id = p.user_id
             else (t.kind = 'evento' or t.assigned_to = p.user_id)
              and (exists (select 1 from projects pr where pr.id = t.project_id and pr.owner_id = p.user_id)
                or exists (select 1 from project_members m
                            where m.project_id = t.project_id and m.user_id = p.user_id and m.status = 'accepted'))
           end
  ),
  rotinas_do_dia as (
    select r.*, d.dia::date as dia
      from pessoas p
      join routines r on r.user_id = p.user_id and r.active
      cross join lateral generate_series(p.hoje - 1, p.hoje + 2, interval '1 day') as d(dia)
     where extract(dow from d.dia)::int = any (r.weekdays)
       and (r.last_generated_date is null or r.last_generated_date < d.dia::date)
  ),
  itens as (
    select t.pessoa as user_id, coalesce(t.routine_id, t.id) as origem, 'tarefa'::text as tipo, t.id as item, t.title as titulo,
           -- Dentro do case: o Postgres pode calcular isto antes de filtrar, e uma
           -- hora mal escrita derrubaria o aviso de todo mundo.
           case when t.time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]'
                then (t.date + left(t.time, 5)::time) at time zone p.fuso end as hora,
           coalesce(et.minutos, er.minutos, case when t.from_google then -1 else p.minutos end) as minutos,
           greatest(t.marcada_em, et.mudada_em, er.mudada_em, p.regra_em) as regra_em
      from tarefas_da_pessoa t
      join pessoas p on p.user_id = t.pessoa
      left join lembretes_escolhas et on et.user_id = t.pessoa and et.task_id = t.id
      left join lembretes_escolhas er on er.user_id = t.pessoa and er.routine_id = t.routine_id
    union all
    select r.user_id, r.id, 'rotina', r.id, r.title,
           case when r.time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]'
                then (r.dia + left(r.time, 5)::time) at time zone p.fuso end,
           coalesce(er.minutos, p.minutos),
           greatest(r.updated_at, er.mudada_em, p.regra_em)
      from rotinas_do_dia r
      join pessoas p on p.user_id = r.user_id
      left join lembretes_escolhas er on er.user_id = r.user_id and er.routine_id = r.id
  ),
  com_momento as (
    select i.*, case when i.regra_em > i.hora - make_interval(mins => i.minutos) then i.hora
                     else i.hora - make_interval(mins => i.minutos) end as momento
      from itens i
     where i.hora is not null and i.minutos >= 0
  ),
  resumos as (
    select p.user_id, (p.hoje + p.resumo_hora::time) at time zone p.fuso as hora, p.fuso,
           (select count(*) from tarefas_da_pessoa t where t.pessoa = p.user_id and t.date = p.hoje and t.kind <> 'evento')
             + (select count(*) from rotinas_do_dia r where r.user_id = p.user_id and r.dia = p.hoje) as tarefas,
           (select count(*) from tarefas_da_pessoa t where t.pessoa = p.user_id and t.date = p.hoje and t.kind = 'evento') as eventos
      from pessoas p
     where p.resumo
  ),
  tudo as (
    select m.user_id, m.origem, m.hora, m.tipo, m.item, m.titulo, p.fuso, 0 as tarefas, 0 as eventos
      from com_momento m join pessoas p on p.user_id = m.user_id
     where p_agora >= m.momento and p_agora < m.momento + interval '10 minutes'
    union all
    select s.user_id, s.user_id, s.hora, 'resumo', null, null, s.fuso, s.tarefas::int, s.eventos::int
      from resumos s
     where p_agora >= s.hora and p_agora < s.hora + interval '10 minutes' and s.tarefas + s.eventos > 0
  )
  -- A tarefa de hoje adiada para o dia seguinte cai na mesma hora da próxima rotina.
  select distinct on (v.user_id, v.origem, v.hora) v.*
    from tudo v
   where not exists (select 1 from lembretes_enviados e
                      where e.user_id = v.user_id and e.origem = v.origem and e.hora = v.hora
                        and (e.entregue_em is not null or e.tentativas >= 3
                             or e.reservado_em > p_agora - interval '50 seconds'))
   order by v.user_id, v.origem, v.hora, v.tipo desc
$$;

revoke all on function public.lembretes_vencidos(timestamptz) from public, anon, authenticated;


-- 7. Reservar e confirmar (só a api) ---------------------------------------------------

create or replace function public.reservar_lembretes(p_agora timestamptz default now())
returns json
language sql
security definer
set search_path = public
as $$
  with venc as materialized (
    select * from lembretes_vencidos(p_agora) order by hora limit 500
  ),
  reservados as (
    insert into lembretes_enviados as e (user_id, origem, hora, reservado_em)
    select v.user_id, v.origem, v.hora, p_agora from venc v
    on conflict (user_id, origem, hora) do update
      set tentativas = e.tentativas + 1, reservado_em = excluded.reservado_em
      where e.entregue_em is null and e.tentativas < 3
        and e.reservado_em <= excluded.reservado_em - interval '50 seconds'
    returning e.user_id, e.origem, e.hora
  )
  select coalesce(json_agg(json_build_object(
    'pessoa', v.user_id, 'origem', v.origem, 'hora', v.hora, 'tipo', v.tipo, 'item', v.item,
    'titulo', case when not c.esconder_nome then left(v.titulo, 120) end,
    'relogio', to_char(v.hora at time zone v.fuso, 'HH24:MI'),
    'dias', (v.hora at time zone v.fuso)::date - (p_agora at time zone v.fuso)::date,
    'faltam', greatest(0, ceil(extract(epoch from v.hora - p_agora) / 60))::int,
    'tarefas', v.tarefas, 'eventos', v.eventos,
    'aparelhos', (select json_agg(json_build_object('id', a.id, 'endereco', a.endereco, 'p256dh', a.p256dh, 'auth', a.auth))
                    from lembretes_aparelhos a where a.user_id = v.user_id)
  )), '[]'::json)
    from reservados r
    join venc v using (user_id, origem, hora)
    join lembretes_config c on c.user_id = v.user_id
$$;

create or replace function public.concluir_lembretes(p_entregues jsonb, p_mortos uuid[])
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  update lembretes_enviados e set entregue_em = now()
    from jsonb_to_recordset(p_entregues) as x(pessoa uuid, origem uuid, hora timestamptz)
   where e.user_id = x.pessoa and e.origem = x.origem and e.hora = x.hora;
  delete from lembretes_aparelhos where id = any (p_mortos);
  return true;
end $$;

-- Um teste a cada 10 segundos, e só no aparelho da própria pessoa.
create or replace function public.aparelho_de_teste(p_user uuid, p_endereco text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ap lembretes_aparelhos%rowtype;
begin
  select * into v_ap from lembretes_aparelhos where user_id = p_user and endereco = p_endereco for update;
  if not found then return json_build_object('motivo', 'desligado'); end if;
  if v_ap.testado_em > now() - interval '10 seconds' then return json_build_object('motivo', 'espere'); end if;
  update lembretes_aparelhos set testado_em = now() where id = v_ap.id;
  return json_build_object('aparelho', json_build_object('id', v_ap.id, 'endereco', v_ap.endereco, 'p256dh', v_ap.p256dh, 'auth', v_ap.auth));
end $$;

revoke all on function public.reservar_lembretes(timestamptz) from public, anon, authenticated;
revoke all on function public.concluir_lembretes(jsonb, uuid[]) from public, anon, authenticated;
revoke all on function public.aparelho_de_teste(uuid, text) from public, anon, authenticated;
grant execute on function public.reservar_lembretes(timestamptz) to service_role;
grant execute on function public.concluir_lembretes(jsonb, uuid[]) to service_role;
grant execute on function public.aparelho_de_teste(uuid, text) to service_role;


-- 8. O relógio ---------------------------------------------------------------------------

create or replace function public.disparar_lembretes()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_segredo text;
begin
  if not exists (select 1 from lembretes_vencidos(now())) then return; end if;
  select decrypted_secret into v_segredo from vault.decrypted_secrets where name = 'lembretes_segredo';
  if v_segredo is null then return; end if;
  perform net.http_post(
    url := 'https://samyestmind.vercel.app/api/lembretes/enviar',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_segredo),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  );
end $$;

revoke all on function public.disparar_lembretes() from public, anon, authenticated;

-- O histórico do pg_cron cresce 1.440 linhas por dia e ninguém limpa sozinho.
create or replace function public.limpar_lembretes()
returns void
language sql
security definer
set search_path = public
as $$
  delete from lembretes_enviados where hora < now() - interval '30 days';
  delete from cron.job_run_details where end_time < now() - interval '2 days';
$$;

revoke all on function public.limpar_lembretes() from public, anon, authenticated;

select cron.schedule('lembretes-enviar', '* * * * *', 'select public.disparar_lembretes()');
select cron.schedule('lembretes-limpar', '17 6 * * *', 'select public.limpar_lembretes()');

notify pgrst, 'reload schema';


-- 9. Verificação ---------------------------------------------------------------------------
--    Deve voltar UMA linha com tudo true:
--      tabelas — as quatro com RLS, e as duas internas fechadas para o navegador
--      funcoes — o navegador só liga e desliga; o resto é da api
--      relogio — as duas tarefas agendadas

select
  (select count(*) = 4 and bool_and(relrowsecurity) from pg_class
    where oid in ('public.lembretes_config'::regclass, 'public.lembretes_escolhas'::regclass,
                  'public.lembretes_aparelhos'::regclass, 'public.lembretes_enviados'::regclass))
  and not has_table_privilege('authenticated', 'public.lembretes_aparelhos', 'SELECT')
  and not has_table_privilege('authenticated', 'public.lembretes_enviados', 'SELECT')              as tabelas,
  has_function_privilege('authenticated', 'public.ligar_lembretes(text, text, text, text)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.ligar_lembretes(text, text, text, text)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.reservar_lembretes(timestamptz)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.concluir_lembretes(jsonb, uuid[])', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.aparelho_de_teste(uuid, text)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.lembretes_vencidos(timestamptz)', 'EXECUTE')
  and has_function_privilege('service_role', 'public.reservar_lembretes(timestamptz)', 'EXECUTE')     as funcoes,
  (select count(*) = 2 from cron.job where jobname in ('lembretes-enviar', 'lembretes-limpar'))       as relogio;
