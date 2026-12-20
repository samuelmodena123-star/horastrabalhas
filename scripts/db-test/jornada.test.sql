\pset tuples_only on
-- Jornada de 42h a partir de 16/12/2026 (0028): o passado continua com a jornada antiga.
CREATE OR REPLACE FUNCTION pg_temp.confere(descricao text, veio text, esperado text) RETURNS text LANGUAGE sql AS
$$ SELECT rpad(descricao, 58) || CASE WHEN veio IS NOT DISTINCT FROM esperado THEN 'OK' ELSE 'FALHOU (esperado ' || esperado || ', veio ' || coalesce(veio, 'nulo') || ')' END $$;
CREATE OR REPLACE FUNCTION pg_temp.tentar(cmd text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE n integer;
BEGIN EXECUTE cmd; GET DIAGNOSTICS n = ROW_COUNT; RETURN CASE WHEN n > 0 THEN 'PERMITIU' ELSE 'BLOQUEOU' END;
EXCEPTION WHEN others THEN RETURN 'BLOQUEOU'; END $$;
-- Minutos previstos e se trabalha, de uma pessoa numa data.
CREATE OR REPLACE FUNCTION pg_temp.dia(p uuid, d date) RETURNS text LANGUAGE sql AS
$$ SELECT works || ' ' || expected_minutes FROM public.resolve_schedule_days(ARRAY[p], d, d) $$;

-- Gestão (a), Olga (o, sem escala) e Paulo (p, sem escala, compensa o sábado). Nomes fictícios.
INSERT INTO auth.users (id) VALUES ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b'),
  ('00000000-0000-0000-0000-00000000000c');
INSERT INTO public.user_roles (user_id, role) VALUES ('00000000-0000-0000-0000-00000000000a', 'admin') ON CONFLICT DO NOTHING;
UPDATE public.profiles SET approval_status = 'aprovado', tracking_start = '2026-01-01';
UPDATE public.profiles SET saturday_compensation = true WHERE user_id = '00000000-0000-0000-0000-00000000000c';

SELECT pg_temp.confere('Jornada atual passou para 42h sem sábado', (SELECT weekly_minutes || '/' || saturday_minutes FROM public.app_settings WHERE id = 1), '2520/0');
SELECT pg_temp.confere('Jornada antiga guardada até 15/12/2026', (SELECT weekly_minutes || '/' || saturday_minutes FROM public.workweek_history WHERE valid_until = '2026-12-15'), '2640/240');
SELECT pg_temp.confere('Seg 14/12/2026: 8h (regra antiga)', pg_temp.dia('00000000-0000-0000-0000-00000000000b', '2026-12-14'), 'true 480');
SELECT pg_temp.confere('Ter 15/12/2026: ainda 8h', pg_temp.dia('00000000-0000-0000-0000-00000000000b', '2026-12-15'), 'true 480');
SELECT pg_temp.confere('Sáb 12/12/2026: 4h (regra antiga)', pg_temp.dia('00000000-0000-0000-0000-00000000000b', '2026-12-12'), 'true 240');
SELECT pg_temp.confere('Qua 16/12/2026: 8h24 (42h em 5 dias)', pg_temp.dia('00000000-0000-0000-0000-00000000000b', '2026-12-16'), 'true 504');
SELECT pg_temp.confere('Sáb 19/12/2026: folga', pg_temp.dia('00000000-0000-0000-0000-00000000000b', '2026-12-19'), 'false 0');
SELECT pg_temp.confere('Quem compensava o sábado: 8h48 antes', pg_temp.dia('00000000-0000-0000-0000-00000000000c', '2026-12-14'), 'true 528');
SELECT pg_temp.confere('Quem compensava o sábado: 8h24 depois', pg_temp.dia('00000000-0000-0000-0000-00000000000c', '2026-12-16'), 'true 504');
SELECT pg_temp.confere('Semana da virada: 8+8+8,4+8,4+8,4 = 41h12', (SELECT sum(expected_minutes)::text FROM public.resolve_schedule_days(ARRAY['00000000-0000-0000-0000-00000000000b'::uuid], '2026-12-14', '2026-12-20')), '2472');

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
SELECT pg_temp.confere('Colaborador lê as jornadas antigas', (SELECT count(*) FROM public.workweek_history)::text, '1');
SELECT pg_temp.confere('Colaborador não muda a jornada', pg_temp.tentar($q$SELECT public.change_workweek(2400, 0, '2027-12-16')$q$), 'BLOQUEOU');
SELECT pg_temp.confere('Colaborador não grava no histórico', pg_temp.tentar($q$INSERT INTO public.workweek_history (valid_until, weekly_minutes, saturday_minutes) VALUES ('2030-01-01', 60, 0)$q$), 'BLOQUEOU');
SELECT pg_temp.confere('Colaborador não apaga o histórico', pg_temp.tentar($q$DELETE FROM public.workweek_history$q$), 'BLOQUEOU');

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
SELECT pg_temp.confere('Gestão não grava jornada inválida', pg_temp.tentar($q$SELECT public.change_workweek(2400, 3000, '2027-12-16')$q$), 'BLOQUEOU');
-- Próxima etapa da lei: 40h a partir de 16/12/2027.
SELECT public.change_workweek(2400, 0, '2027-12-16', '40h semanais');
SELECT public.change_workweek(2400, 0, '2027-12-16', '40h semanais'); -- repetir não duplica
SELECT pg_temp.confere('Status do banco confere a 0028', (public.db_status() ->> '0028'), 'true');
RESET ROLE;
SELECT pg_temp.confere('Histórico: 44h até 15/12/26, 42h até 15/12/27', (SELECT string_agg(valid_until || '=' || weekly_minutes, ' ' ORDER BY valid_until) FROM public.workweek_history), '2026-12-15=2640 2027-12-15=2520');
SELECT pg_temp.confere('Qua 15/12/2027: 8h24', pg_temp.dia('00000000-0000-0000-0000-00000000000b', '2027-12-15'), 'true 504');
SELECT pg_temp.confere('Qui 16/12/2027: 8h (40h)', pg_temp.dia('00000000-0000-0000-0000-00000000000b', '2027-12-16'), 'true 480');
SELECT pg_temp.confere('O passado não mudou (14/12/2026)', pg_temp.dia('00000000-0000-0000-0000-00000000000b', '2026-12-14'), 'true 480');
