-- ============================================================================
--  samyest.mind — excluir a conta e convite que vence (RFC 0013)
-- ============================================================================
--
--  ONDE RODAR
--    Supabase -> SQL Editor -> New query -> colar tudo -> Run
--    Depois de todos os outros arquivos desta pasta. Pode rodar mais de uma
--    vez. Não apaga conta, tarefa nem projeto de ninguém.
--
--  O QUE FAZ
--    1. Código de convite vale 7 dias. Os que já existem ganham 7 dias a
--       partir de agora (SEC-046).
--    2. Dez códigos errados em 15 minutos travam novas tentativas daquela
--       conta até o prazo passar (SEC-046).
--    3. Cria a função que prepara a exclusão de uma conta. Só o servidor
--       (service role) executa; o navegador não alcança (SEC-099).
-- ============================================================================


-- 1. Validade do código ---------------------------------------------------------
--    Quem define o prazo é o gatilho: o que vier do navegador é ignorado.
--    Convite por email não vence, porque só serve para aquele email.

alter table public.project_members add column if not exists expira_em timestamptz;

create or replace function public.convite_validade()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  new.expira_em := case when new.code is not null then now() + interval '7 days' end;
  return new;
end $$;

revoke all on function public.convite_validade() from public, anon, authenticated;

drop trigger if exists project_members_validade on public.project_members;
create trigger project_members_validade
  before insert on public.project_members
  for each row execute function public.convite_validade();

update public.project_members
   set expira_em = now() + interval '7 days'
 where code is not null and status = 'pending' and expira_em is null;


-- 2. Tentativas erradas -----------------------------------------------------------
--    Sem policy e sem grant: só a função abaixo lê e escreve.

create table if not exists public.convite_tentativas (
  user_id uuid not null references auth.users(id) on delete cascade,
  em      timestamptz not null default now()
);

create index if not exists convite_tentativas_pessoa on public.convite_tentativas (user_id, em);

alter table public.convite_tentativas enable row level security;
revoke all on public.convite_tentativas from anon, authenticated;


-- 3. Entrar por código --------------------------------------------------------------
--    A mesma função do rls_correcoes.sql, com prazo e limite. Ela devolve o erro
--    em vez de lançar: um raise desfaria o registro da tentativa.

create or replace function public.accept_invite_by_code(p_code text)
returns json
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_eu uuid := auth.uid();
  v_row project_members%rowtype;
  v_already boolean;
begin
  if v_eu is null then
    return json_build_object('success', false, 'error', 'Entre na sua conta para usar o código');
  end if;

  -- Uma tentativa por vez: pedidos em paralelo passariam todos pela contagem.
  perform pg_advisory_xact_lock(hashtextextended('convite:' || v_eu::text, 0));
  delete from convite_tentativas where user_id = v_eu and em < now() - interval '15 minutes';
  if (select count(*) from convite_tentativas where user_id = v_eu) >= 10 then
    return json_build_object('success', false, 'error', 'Muitas tentativas. Espere 15 minutos e tente de novo');
  end if;

  select * into v_row from project_members
   where code = upper(p_code) and status = 'pending'
   limit 1
   for update;
  if not found then
    insert into convite_tentativas (user_id) values (v_eu);
    return json_build_object('success', false, 'error', 'Código inválido ou já usado');
  end if;

  if v_row.expira_em is null or v_row.expira_em <= now() then
    insert into convite_tentativas (user_id) values (v_eu);
    return json_build_object('success', false, 'error', 'Esse código venceu. Peça um novo para quem te convidou');
  end if;

  select exists(
    select 1 from project_members
    where project_id = v_row.project_id and user_id = v_eu and status = 'accepted'
  ) into v_already;

  if v_already then
    delete from project_members where id = v_row.id;
    return json_build_object('success', true, 'project_id', v_row.project_id, 'already_member', true);
  end if;

  update project_members
  set user_id = v_eu,
      status = 'accepted',
      invited_email = coalesce((auth.jwt() ->> 'email'), invited_email),
      code = null,
      expira_em = null
  where id = v_row.id;

  return json_build_object('success', true, 'project_id', v_row.project_id);
end;
$function$;

revoke execute on function public.accept_invite_by_code(text) from public, anon;
grant execute on function public.accept_invite_by_code(text) to authenticated;


-- 4. Preparar a exclusão da conta -----------------------------------------------------
--    Apagar a linha de auth.users leva junto, por cascade, quase tudo: perfil,
--    tarefas, projetos da pessoa, metas, rotinas, saúde e credencial do Google.
--    Aqui fica o que o cascade não resolve:
--      - tarefa criada no projeto de OUTRA pessoa passa para o dono dele, sem
--        ligação com a agenda de ninguém, em vez de sumir do quadro do time;
--      - mensagem em projeto de outra pessoa fica sem nome e sem foto;
--      - email guardado em convite pendente e na lista da Saúde sai.
--    Devolve os arquivos da pessoa, que só a API de Storage pode apagar.
--    Pode rodar de novo se a exclusão parar no meio.

create or replace function public.preparar_exclusao_conta(p_user uuid)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text;
  v_arquivos json;
begin
  select lower(email) into v_email from auth.users where id = p_user for update;
  if not found then
    raise exception 'conta não encontrada' using errcode = 'P0002';
  end if;

  select coalesce(json_agg(json_build_object('bucket', o.bucket_id, 'nome', o.name)), '[]'::json)
    into v_arquivos
    from storage.objects o
   where (o.bucket_id = 'avatars' and split_part(o.name, '/', 1) = p_user::text)
      or (o.bucket_id = 'chat' and (
            split_part(split_part(o.name, '/', 3), '_', 1) = p_user::text
            or exists (select 1 from public.projects p
                        where p.owner_id = p_user and p.id::text = split_part(o.name, '/', 1))));

  update public.tasks t
     set user_id = p.owner_id, google_event_id = null, sync_google = false
    from public.projects p
   where p.id = t.project_id and t.user_id = p_user and p.owner_id <> p_user;

  update public.projects
     set icone_imagem = null
   where owner_id <> p_user and split_part(icone_imagem, '/', 1) = p_user::text;

  update public.project_messages
     set autor_nome = null,
         apagada_em = case when imagem is not null and btrim(body) = '' then coalesce(apagada_em, now()) else apagada_em end,
         imagem = null
   where author_id = p_user;

  delete from public.project_members
   where status = 'pending' and lower(invited_email) = v_email;

  if to_regclass('public.saude_convidados') is not null then
    delete from public.saude_convidados where email = v_email;
  end if;

  return json_build_object('arquivos', v_arquivos);
end $$;

revoke all on function public.preparar_exclusao_conta(uuid) from public, anon, authenticated;
grant execute on function public.preparar_exclusao_conta(uuid) to service_role;


-- 5. Atualiza o cache de esquema ---------------------------------------------------------

notify pgrst, 'reload schema';


-- 6. Verificação ---------------------------------------------------------------------------
--    Deve retornar UMA linha com tudo true.

select
  exists (select 1 from pg_trigger
           where not tgisinternal and tgname = 'project_members_validade')
  and not exists (select 1 from public.project_members
                   where code is not null and status = 'pending' and expira_em is null)      as validade,
  (select relrowsecurity from pg_class where oid = 'public.convite_tentativas'::regclass)
  and not has_table_privilege('authenticated', 'public.convite_tentativas', 'SELECT')
  and not has_table_privilege('authenticated', 'public.convite_tentativas', 'DELETE')        as tentativas,
  has_function_privilege('authenticated', 'public.accept_invite_by_code(text)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.accept_invite_by_code(text)', 'EXECUTE')    as codigo,
  has_function_privilege('service_role', 'public.preparar_exclusao_conta(uuid)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.preparar_exclusao_conta(uuid)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.preparar_exclusao_conta(uuid)', 'EXECUTE')  as exclusao;
