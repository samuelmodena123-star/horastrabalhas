\pset tuples_only on
-- Cada verificação imprime "OK" ou "FALHOU (esperado X, veio Y)".
CREATE OR REPLACE FUNCTION public.confere(descricao text, veio text, esperado text) RETURNS text
LANGUAGE sql AS $$
  SELECT rpad(descricao, 58) || CASE WHEN veio IS NOT DISTINCT FROM esperado THEN 'OK'
    ELSE 'FALHOU (esperado ' || coalesce(esperado, 'nulo') || ', veio ' || coalesce(veio, 'nulo') || ')' END
$$;
CREATE OR REPLACE FUNCTION public.tentar(cmd text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE n int;
BEGIN
  EXECUTE cmd; GET DIAGNOSTICS n = ROW_COUNT;
  RETURN CASE WHEN n = 0 THEN 'BLOQUEOU' ELSE 'PERMITIU' END;
EXCEPTION WHEN others THEN RETURN 'BLOQUEOU';
END $$;
GRANT EXECUTE ON FUNCTION public.confere(text, text, text), public.tentar(text) TO authenticated;

-- Admin (1º usuário), colaborador F com escala, colaborador G sem escala (regra antiga).
-- Um INSERT por usuário: o trigger que torna admin o primeiro cadastro conta os usuários existentes.
INSERT INTO auth.users (id) VALUES ('00000000-0000-0000-0000-00000000000a');
INSERT INTO auth.users (id) VALUES ('00000000-0000-0000-0000-00000000000f');
INSERT INTO auth.users (id) VALUES ('00000000-0000-0000-0000-000000000009');
-- O admin é definido explicitamente (cadastro novo é sempre usuário comum).
INSERT INTO public.user_roles (user_id, role) VALUES ('00000000-0000-0000-0000-00000000000a', 'admin') ON CONFLICT DO NOTHING;
-- As contas de teste valem desde janeiro (as datas testadas são de julho).
UPDATE public.profiles SET tracking_start = '2026-01-01';
UPDATE public.profiles SET approval_status = 'aprovado';
UPDATE public.profiles SET work_schedule_id = (SELECT id FROM public.work_schedules WHERE name LIKE 'Opção 1%')
 WHERE user_id = '00000000-0000-0000-0000-00000000000f';

-- Semana de 2026-07-06 (segunda) a 2026-07-12 (domingo). Plantão no sábado 11/07.
INSERT INTO public.schedule_weeks (user_id, week_start, schedule_id)
SELECT '00000000-0000-0000-0000-00000000000f', DATE '2026-07-06', saturday_shift_schedule_id FROM public.app_settings;
-- Ajuste: folga extra na quinta 16/07 (semana seguinte).
INSERT INTO public.schedule_overrides (user_id, date, works, note) VALUES ('00000000-0000-0000-0000-00000000000f', DATE '2026-07-16', false, 'Folga');

CREATE TEMP TABLE r AS SELECT * FROM public.resolve_schedule_days(
  ARRAY['00000000-0000-0000-0000-00000000000f', '00000000-0000-0000-0000-000000000009']::uuid[], DATE '2026-07-06', DATE '2026-07-19');
GRANT SELECT ON r TO authenticated;
CREATE TEMP VIEW f AS SELECT * FROM r WHERE user_id = '00000000-0000-0000-0000-00000000000f';
CREATE TEMP VIEW g AS SELECT * FROM r WHERE user_id = '00000000-0000-0000-0000-000000000009';

\echo '--- Resolução da escala ---'
SELECT public.confere('Semana do plantão: segunda 06/07 é folga', works::text, 'false') FROM f WHERE date = '2026-07-06';
SELECT public.confere('Semana do plantão: sábado 11/07 trabalha 8h24', expected_minutes::text, '504') FROM f WHERE date = '2026-07-11';
SELECT public.confere('Semana do plantão: sábado tem 4 batidas', punches::text, '4') FROM f WHERE date = '2026-07-11';
SELECT public.confere('Semana do plantão: origem é "semana"', source, 'semana') FROM f WHERE date = '2026-07-11';
SELECT public.confere('Semana do plantão: total 42h', (sum(expected_minutes) / 60.0)::text, '42.0000000000000000') FROM f WHERE date BETWEEN '2026-07-06' AND '2026-07-12';
SELECT public.confere('Semana normal: segunda 13/07 trabalha (escala padrão)', works::text || '/' || source, 'true/padrao') FROM f WHERE date = '2026-07-13';
SELECT public.confere('Semana normal: sábado 18/07 é folga', works::text, 'false') FROM f WHERE date = '2026-07-18';
SELECT public.confere('Ajuste: quinta 16/07 é folga', works::text || '/' || source, 'false/ajuste') FROM f WHERE date = '2026-07-16';
SELECT public.confere('Semana normal com ajuste: total 33h36', sum(expected_minutes)::text, '2016') FROM f WHERE date BETWEEN '2026-07-13' AND '2026-07-19';
SELECT public.confere('Sem escala: segunda vale a regra antiga (8h)', expected_minutes::text || '/' || source, '480/regra_geral') FROM g WHERE date = '2026-07-06';
SELECT public.confere('Sem escala: sábado 4h com 4 batidas (5x2)', expected_minutes::text || '/' || punches::text, '240/4') FROM g WHERE date = '2026-07-11';
SELECT public.confere('Sem escala: domingo folga', works::text, 'false') FROM g WHERE date = '2026-07-12';

\echo '--- Validação dos modelos ---'
SELECT public.confere('Recusa horário de saída antes da entrada', public.tentar($q$
  INSERT INTO public.schedule_overrides (user_id, date, works, entry1, exit1) VALUES ('00000000-0000-0000-0000-000000000009', '2026-07-20', true, '10:00', '09:00')$q$), 'BLOQUEOU');
SELECT public.confere('Recusa folga com horários preenchidos', public.tentar($q$
  INSERT INTO public.schedule_overrides (user_id, date, works, entry1, exit1) VALUES ('00000000-0000-0000-0000-000000000009', '2026-07-20', false, '08:00', '12:00')$q$), 'BLOQUEOU');
SELECT public.confere('Recusa semana que não começa na segunda', public.tentar($q$
  INSERT INTO public.schedule_weeks (user_id, week_start, schedule_id) SELECT '00000000-0000-0000-0000-000000000009', '2026-07-07', id FROM public.work_schedules LIMIT 1$q$), 'BLOQUEOU');

\echo '--- Permissões do colaborador ---'
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000f', false) \g /dev/null
SELECT public.confere('Vê a própria escala', count(*)::text, '7') FROM public.schedule_days('2026-07-06', '2026-07-12');
SELECT public.confere('Não vê a escala de outro colaborador', public.tentar($q$
  SELECT * FROM public.schedule_days('2026-07-06', '2026-07-12', '00000000-0000-0000-0000-000000000009')$q$), 'BLOQUEOU');
SELECT public.confere('Não cria plantão para si', public.tentar($q$
  INSERT INTO public.schedule_weeks (user_id, week_start, schedule_id) SELECT auth.uid(), '2026-07-13', id FROM public.work_schedules LIMIT 1$q$), 'BLOQUEOU');
SELECT public.confere('Não cria folga para si', public.tentar($q$
  INSERT INTO public.schedule_overrides (user_id, date, works) VALUES (auth.uid(), '2026-07-20', false)$q$), 'BLOQUEOU');
SELECT public.confere('Não edita modelos de escala', public.tentar($q$
  UPDATE public.work_schedule_days SET exit2 = '17:00' WHERE weekday = 1$q$), 'BLOQUEOU');
SELECT public.tentar($q$UPDATE public.profiles SET work_schedule_id = NULL WHERE user_id = auth.uid()$q$) \g /dev/null
SELECT public.confere('Não troca a própria escala padrão', (work_schedule_id IS NOT NULL)::text, 'true') FROM public.profiles WHERE user_id = auth.uid();
SELECT public.confere('Não acessa a função interna', public.tentar($q$
  SELECT * FROM public.resolve_schedule_days(ARRAY['00000000-0000-0000-0000-000000000009']::uuid[], '2026-07-06', '2026-07-06')$q$), 'BLOQUEOU');

\echo '--- Batidas conforme a escala (dia de hoje) ---'
RESET ROLE;
-- Hoje com jornada sem almoço (2 batidas).
INSERT INTO public.schedule_overrides (user_id, date, works, entry1, exit1)
VALUES ('00000000-0000-0000-0000-00000000000f', (now() AT TIME ZONE 'America/Manaus')::date, true, '08:00', '12:00');
SET ROLE authenticated;
-- 0036: batida nova só com a hora de agora. As duas primeiras ficam em 00:00 (lançadas pela
-- gestão, que pode qualquer horário), e o colaborador tenta a 3ª com o horário atual.
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false) \g /dev/null
SELECT public.tentar(format($q$INSERT INTO public.time_records (user_id, date, day_type, entry1, exit1) VALUES ('00000000-0000-0000-0000-00000000000f', (now() AT TIME ZONE 'America/Manaus')::date, %L, '00:00', '00:00')$q$,
  CASE WHEN extract(isodow FROM (now() AT TIME ZONE 'America/Manaus')::date) = 6 THEN 'saturday' ELSE 'work' END)) \g /dev/null
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000f', false) \g /dev/null
SELECT public.confere('Dia de 2 batidas: recusa a 3ª batida', public.tentar($q$
  UPDATE public.time_records SET entry2 = to_char(now() AT TIME ZONE 'America/Manaus', 'HH24:MI') WHERE user_id = auth.uid()$q$), 'BLOQUEOU');
RESET ROLE;
UPDATE public.schedule_overrides SET entry2 = '13:36', exit2 = '18:00'
 WHERE user_id = '00000000-0000-0000-0000-00000000000f' AND date = (now() AT TIME ZONE 'America/Manaus')::date;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000f', false) \g /dev/null
SELECT public.confere('Dia de 4 batidas (ex.: sábado de plantão): aceita a 3ª', public.tentar($q$
  UPDATE public.time_records SET entry2 = to_char(now() AT TIME ZONE 'America/Manaus', 'HH24:MI') WHERE user_id = auth.uid()$q$), 'PERMITIU');
-- Total com almoço: horários lançados pela gestão.
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false) \g /dev/null
SELECT public.tentar($q$UPDATE public.time_records SET entry1 = '08:00', exit1 = '12:00', entry2 = '13:36', exit2 = '18:00' WHERE user_id = '00000000-0000-0000-0000-00000000000f'$q$) \g /dev/null
SELECT public.confere('Total com almoço descontado: 8h24', total_minutes::text, '504') FROM public.time_records WHERE user_id = '00000000-0000-0000-0000-00000000000f';

\echo '--- Admin ---'
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false) \g /dev/null
SELECT public.confere('Admin vê a escala de todos os ativos', count(DISTINCT user_id)::text, '3') FROM public.schedule_days('2026-07-06', '2026-07-12');
SELECT public.confere('Admin marca plantão', public.tentar($q$
  INSERT INTO public.schedule_weeks (user_id, week_start, schedule_id) SELECT '00000000-0000-0000-0000-000000000009', '2026-07-13', id FROM public.work_schedules LIMIT 1$q$), 'PERMITIU');
SELECT public.confere('Admin troca a escala padrão de alguém', public.tentar($q$
  UPDATE public.profiles SET work_schedule_id = (SELECT id FROM public.work_schedules LIMIT 1) WHERE user_id = '00000000-0000-0000-0000-000000000009'$q$), 'PERMITIU');
SELECT public.confere('Período acima de 400 dias é recusado', public.tentar($q$
  SELECT * FROM public.schedule_days('2025-01-01', '2026-12-31')$q$), 'BLOQUEOU');

-- Início da contagem (0018): antes da data, o dia não tem jornada.
RESET ROLE;
UPDATE public.profiles SET tracking_start = '2026-07-08' WHERE user_id = '00000000-0000-0000-0000-000000000009';
WITH g AS (SELECT * FROM public.resolve_schedule_days(ARRAY['00000000-0000-0000-0000-000000000009'::uuid], '2026-07-06', '2026-07-08'))
SELECT public.confere('Início 08/07: dia 07/07 sem jornada', expected_minutes::text || '/' || source, '0/antes_do_inicio') FROM g WHERE date = '2026-07-07'
UNION ALL
SELECT public.confere('Início 08/07: dia 08/07 já cobra jornada', (expected_minutes > 0)::text, 'true') FROM g WHERE date = '2026-07-08';
-- O colaborador não consegue mudar o próprio início.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000009', false);
UPDATE public.profiles SET tracking_start = '2026-01-01' WHERE user_id = auth.uid();
RESET ROLE;
SELECT public.confere('Colaborador não muda o próprio início', tracking_start::text, '2026-07-08') FROM public.profiles WHERE user_id = '00000000-0000-0000-0000-000000000009';
