\pset tuples_only on
-- Fechamento da folha por mês (0023).
CREATE OR REPLACE FUNCTION pg_temp.confere(descricao text, veio text, esperado text) RETURNS text LANGUAGE sql AS
$$ SELECT rpad(descricao, 55) || CASE WHEN veio IS NOT DISTINCT FROM esperado THEN 'OK' ELSE 'FALHOU (esperado ' || esperado || ', veio ' || coalesce(veio, 'nulo') || ')' END $$;
CREATE OR REPLACE FUNCTION pg_temp.tentar(cmd text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE n integer;
BEGIN EXECUTE cmd; GET DIAGNOSTICS n = ROW_COUNT; RETURN CASE WHEN n > 0 THEN 'PERMITIU' ELSE 'BLOQUEOU' END;
EXCEPTION WHEN others THEN RETURN 'BLOQUEOU'; END $$;

INSERT INTO auth.users (id) VALUES ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000f'), ('00000000-0000-0000-0000-000000000009');
INSERT INTO public.user_roles (user_id, role) VALUES ('00000000-0000-0000-0000-00000000000a', 'admin') ON CONFLICT DO NOTHING;
UPDATE public.profiles SET approval_status = 'aprovado';
UPDATE public.profiles SET approval_status = 'pendente' WHERE user_id = '00000000-0000-0000-0000-000000000009';

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
SELECT pg_temp.confere('Admin define o fechamento de novembro', pg_temp.tentar($q$INSERT INTO public.payroll_closings (reference_month, closing_date) VALUES ('2026-11-01', '2026-11-25')$q$), 'PERMITIU');
SELECT pg_temp.confere('Mês de referência sempre no dia 1', pg_temp.tentar($q$INSERT INTO public.payroll_closings (reference_month, closing_date) VALUES ('2026-12-05', '2026-12-25')$q$), 'BLOQUEOU');
SELECT pg_temp.confere('Fechamento longe do mês é recusado', pg_temp.tentar($q$INSERT INTO public.payroll_closings (reference_month, closing_date) VALUES ('2026-12-01', '2027-03-01')$q$), 'BLOQUEOU');

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000f', false);
SELECT pg_temp.confere('Colaborador lê o fechamento', (SELECT closing_date::text FROM public.payroll_closings), '2026-11-25');
SELECT pg_temp.confere('Colaborador não muda o fechamento', pg_temp.tentar($q$UPDATE public.payroll_closings SET closing_date = '2026-11-20'$q$), 'BLOQUEOU');
SELECT pg_temp.confere('Colaborador não cria fechamento', pg_temp.tentar($q$INSERT INTO public.payroll_closings (reference_month, closing_date) VALUES ('2026-10-01', '2026-10-25')$q$), 'BLOQUEOU');

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000009', false);
SELECT pg_temp.confere('Cadastro pendente não lê os fechamentos', (SELECT count(*) FROM public.payroll_closings)::text, '0');
RESET ROLE;
