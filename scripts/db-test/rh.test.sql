\pset tuples_only on
-- Espelho do RH importado (0020): cada um vê e grava só o seu; admin só lê.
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
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000f', false);
SELECT pg_temp.confere('Colaborador salva o próprio espelho do RH', pg_temp.tentar($q$INSERT INTO public.rh_mirrors (user_id, period_start, period_end, closing_balance_minutes, days) VALUES (auth.uid(), '2026-06-26', '2026-07-25', -120, '[{"date":"2026-07-06","punches":["08:00","12:00","13:00","17:00"],"worked_minutes":480}]')$q$), 'PERMITIU');
SELECT pg_temp.confere('Colaborador não grava espelho em nome de outro', pg_temp.tentar($q$INSERT INTO public.rh_mirrors (user_id, period_start, period_end) VALUES ('00000000-0000-0000-0000-00000000000a', '2026-06-26', '2026-07-25')$q$), 'BLOQUEOU');
SELECT pg_temp.confere('Dias precisam ser uma lista', pg_temp.tentar($q$INSERT INTO public.rh_mirrors (user_id, period_start, period_end, days) VALUES (auth.uid(), '2026-05-26', '2026-06-25', '{}')$q$), 'BLOQUEOU');
SELECT pg_temp.confere('Mesmo período não duplica', pg_temp.tentar($q$INSERT INTO public.rh_mirrors (user_id, period_start, period_end) VALUES (auth.uid(), '2026-06-26', '2026-07-25')$q$), 'BLOQUEOU');

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000009', false);
SELECT pg_temp.confere('Pendente não salva espelho', pg_temp.tentar($q$INSERT INTO public.rh_mirrors (user_id, period_start, period_end) VALUES (auth.uid(), '2026-06-26', '2026-07-25')$q$), 'BLOQUEOU');
SELECT pg_temp.confere('Outro colaborador não vê o espelho alheio', (SELECT count(*) FROM public.rh_mirrors)::text, '0');

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
SELECT pg_temp.confere('Admin lê o espelho do colaborador', (SELECT closing_balance_minutes FROM public.rh_mirrors)::text, '-120');
SELECT pg_temp.confere('Admin não altera o espelho do colaborador', pg_temp.tentar($q$UPDATE public.rh_mirrors SET closing_balance_minutes = 0$q$), 'BLOQUEOU');
RESET ROLE;
