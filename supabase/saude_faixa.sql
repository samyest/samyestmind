-- ============================================================================
--  samyest.mind — Saúde: faixa de repetições do treino de força — RFC 0010
-- ============================================================================
--
--  ONDE RODAR
--    Supabase -> SQL Editor -> New query -> colar tudo -> Run
--    Precisa de supabase/saude.sql já aplicado.
--
--  Pode rodar mais de uma vez sem problema. Nenhum dado é apagado. As regras de
--  acesso da tabela não mudam: cada pessoa só lê e grava a própria linha.
-- ============================================================================

alter table public.saude_metas
  add column if not exists reps_min int,
  add column if not exists reps_max int;

alter table public.saude_metas drop constraint if exists saude_metas_reps_check;
alter table public.saude_metas add constraint saude_metas_reps_check
  check (
    (reps_min is null and reps_max is null)
    or (reps_min is not null and reps_max is not null
        and reps_min >= 1 and reps_max <= 30 and reps_min < reps_max)
  );

-- O site enxerga as colunas novas sem esperar.
notify pgrst, 'reload schema';

-- Conferência: as duas colunas têm que vir true.
select
  (select count(*) = 2 from information_schema.columns
    where table_schema = 'public' and table_name = 'saude_metas'
      and column_name in ('reps_min', 'reps_max')) as colunas_ok,
  exists (select 1 from pg_constraint
    where conname = 'saude_metas_reps_check'
      and conrelid = 'public.saude_metas'::regclass) as regra_ok;
