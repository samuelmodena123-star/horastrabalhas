\pset tuples_only on
-- Férias lançadas de uma vez (0029). Nomes e datas fictícios.
CREATE OR REPLACE FUNCTION pg_temp.confere(descricao text, veio text, esperado text) RETURNS text LANGUAGE sql AS
$$ SELECT rpad(descricao, 62) || CASE WHEN veio IS NOT DISTINCT FROM esperado THEN 'OK' ELSE 'FALHOU (esperado ' || esperado || ', veio ' || coalesce(veio, 'nulo') || ')' END $$;
CREATE OR REPLACE FUNCTION pg_temp.tentar(cmd text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE n integer;
BEGIN EXECUTE cmd; GET DIAGNOSTICS n = ROW_COUNT; RETURN CASE WHEN n > 0 THEN 'PERMITIU' ELSE 'BLOQUEOU' END;
EXCEPTION WHEN others THEN RETURN 'BLOQUEOU'; END $$;

-- Gestão (a), Olga (b) e Paulo (c), os dois sem escala própria: segunda a sexta pela regra geral.
INSERT INTO auth.users (id) VALUES ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b'),
  ('00000000-0000-0000-0000-00000000000c');
INSERT INTO public.user_roles (user_id, role) VALUES ('00000000-0000-0000-0000-00000000000a', 'admin') ON CONFLICT DO NOTHING;
UPDATE public.profiles SET approval_status = 'aprovado', tracking_start = '2026-01-01';

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
SELECT pg_temp.confere('Colaborador não lança as próprias férias', pg_temp.tentar($q$SELECT public.register_vacation('00000000-0000-0000-0000-00000000000b', '2027-01-04', '2027-01-17')$q$), 'BLOQUEOU');
SELECT pg_temp.confere('Colaborador não grava direto na tabela', pg_temp.tentar($q$INSERT INTO public.vacations (user_id, start_date, end_date) VALUES ('00000000-0000-0000-0000-00000000000b', '2027-01-04', '2027-01-17')$q$), 'BLOQUEOU');

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
SELECT pg_temp.confere('Gestão não lança fim antes do início', pg_temp.tentar($q$SELECT public.register_vacation('00000000-0000-0000-0000-00000000000b', '2027-01-10', '2027-01-04')$q$), 'BLOQUEOU');
SELECT pg_temp.confere('Gestão não lança mais de 60 dias de uma vez', pg_temp.tentar($q$SELECT public.register_vacation('00000000-0000-0000-0000-00000000000b', '2027-01-01', '2027-03-15')$q$), 'BLOQUEOU');

-- 04/01 (segunda) a 17/01/2027 (domingo): 10 dias úteis, mas 04/01 é feriado de Rondônia (0030): 9 viram férias.
CREATE TEMP TABLE r AS SELECT public.register_vacation('00000000-0000-0000-0000-00000000000b', '2027-01-04', '2027-01-17', 'Férias de janeiro') AS j;
SELECT pg_temp.confere('Marcou os 9 dias úteis (04/01 é feriado)', (SELECT j ->> 'marked' FROM r), '9');
SELECT pg_temp.confere('Nenhum dia pulado', (SELECT j -> 'skipped' FROM r)::text, '[]');
SELECT pg_temp.confere('Volta na segunda 18/01/2027', (SELECT j ->> 'back' FROM r), '2027-01-18');
SELECT pg_temp.confere('Ponto: 9 dias com tipo Férias', (SELECT count(*) FROM public.time_records WHERE user_id = '00000000-0000-0000-0000-00000000000b' AND day_type = 'vacation')::text, '9');
SELECT pg_temp.confere('Escala: os 14 dias viram folga (Férias)', (SELECT count(*) FROM public.schedule_overrides WHERE user_id = '00000000-0000-0000-0000-00000000000b' AND NOT works AND note = 'Férias')::text, '14');
RESET ROLE;
SELECT pg_temp.confere('Nas férias a escala não espera nenhuma hora', (SELECT sum(expected_minutes) FROM public.resolve_schedule_days(ARRAY['00000000-0000-0000-0000-00000000000b'::uuid], '2027-01-04', '2027-01-17'))::text, '0');
SET ROLE authenticated;
SELECT pg_temp.confere('Uma mensagem só para ela (e não uma por dia)', (SELECT count(*) FROM public.announcements WHERE target_user = '00000000-0000-0000-0000-00000000000b')::text, '1');
SELECT pg_temp.confere('A mensagem é a de boas férias', (SELECT title FROM public.announcements WHERE target_user = '00000000-0000-0000-0000-00000000000b'), 'Boas férias!');
SELECT pg_temp.confere('A mensagem traz o período e a volta', (SELECT (message LIKE '%04/01 a 17/01/2027%' AND message LIKE '%dia 18/01%')::text FROM public.announcements WHERE target_user = '00000000-0000-0000-0000-00000000000b'), 'true');
SELECT pg_temp.confere('Escala da equipe marca os dias como férias', (SELECT count(*) FROM public.team_schedule('2027-01-01', '2027-01-20') WHERE user_id = '00000000-0000-0000-0000-00000000000b' AND source = 'ferias')::text, '14');
SELECT pg_temp.confere('Não lança férias por cima de outras', pg_temp.tentar($q$SELECT public.register_vacation('00000000-0000-0000-0000-00000000000b', '2027-01-15', '2027-01-20')$q$), 'BLOQUEOU');

-- Paulo já tem batida em 01/02 e atestado em 02/02: esses dias não são mexidos.
INSERT INTO public.time_records (user_id, date, day_type, entry1, exit1, entry2, exit2) VALUES
  ('00000000-0000-0000-0000-00000000000c', '2027-02-01', 'work', '08:00', '12:00', '13:36', '18:00');
INSERT INTO public.time_records (user_id, date, day_type) VALUES ('00000000-0000-0000-0000-00000000000c', '2027-02-02', 'medical');
CREATE TEMP TABLE r2 AS SELECT public.register_vacation('00000000-0000-0000-0000-00000000000c', '2027-02-01', '2027-02-05') AS j;
SELECT pg_temp.confere('Dias com batida ou atestado ficam de fora', (SELECT j -> 'skipped' FROM r2)::text, '["2027-02-01", "2027-02-02"]');
SELECT pg_temp.confere('Os outros 3 dias viram férias', (SELECT j ->> 'marked' FROM r2), '3');
SELECT pg_temp.confere('A batida de 01/02 continua lá', (SELECT entry1 FROM public.time_records WHERE user_id = '00000000-0000-0000-0000-00000000000c' AND date = '2027-02-01'), '08:00');

-- Quem vê o quê.
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
SELECT pg_temp.confere('Olga vê as próprias férias', (SELECT count(*) FROM public.vacations)::text, '1');
SELECT pg_temp.confere('Olga não cancela férias', pg_temp.tentar($q$SELECT public.cancel_vacation((SELECT id FROM public.vacations LIMIT 1))$q$), 'BLOQUEOU');
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
SELECT pg_temp.confere('Paulo não vê as férias da Olga', (SELECT count(*) FROM public.vacations WHERE user_id = '00000000-0000-0000-0000-00000000000b')::text, '0');

-- Cancelar desfaz tudo o que o lançamento fez.
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
SELECT public.cancel_vacation((SELECT (j ->> 'id')::uuid FROM r)) IS NULL AS cancelado \gset
SELECT pg_temp.confere('Cancelar tira os dias de férias do ponto', (SELECT count(*) FROM public.time_records WHERE user_id = '00000000-0000-0000-0000-00000000000b' AND day_type = 'vacation')::text, '0');
SELECT pg_temp.confere('Cancelar devolve a escala normal', (SELECT count(*) FROM public.schedule_overrides WHERE user_id = '00000000-0000-0000-0000-00000000000b')::text, '0');
SELECT pg_temp.confere('Cancelar apaga a mensagem de boas férias', (SELECT count(*) FROM public.announcements WHERE target_user = '00000000-0000-0000-0000-00000000000b')::text, '0');
RESET ROLE;
SELECT pg_temp.confere('Escala volta a esperar as 9 jornadas (sem o feriado)', (SELECT count(*) FROM public.resolve_schedule_days(ARRAY['00000000-0000-0000-0000-00000000000b'::uuid], '2027-01-04', '2027-01-17') WHERE works)::text, '9');
SET ROLE authenticated;

-- O silêncio vale só durante o lançamento: um ajuste comum depois continua avisando.
INSERT INTO public.schedule_overrides (user_id, date, works, note) VALUES ('00000000-0000-0000-0000-00000000000b', '2027-03-01', false, 'Folga');
SELECT pg_temp.confere('Ajuste comum de escala ainda gera aviso', (SELECT count(*) FROM public.announcements WHERE target_user = '00000000-0000-0000-0000-00000000000b' AND title LIKE 'Escala: dia%')::text, '1');
SELECT pg_temp.confere('Status do banco confere a 0029', (public.db_status() ->> '0029'), 'true');
RESET ROLE;
