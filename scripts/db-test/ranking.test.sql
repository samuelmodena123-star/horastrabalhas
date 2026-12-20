\pset tuples_only on
CREATE OR REPLACE FUNCTION public.confere(descricao text, veio text, esperado text) RETURNS text
LANGUAGE sql AS $$
  SELECT rpad(descricao, 58) || CASE WHEN veio IS NOT DISTINCT FROM esperado THEN 'OK'
    ELSE 'FALHOU (esperado ' || coalesce(esperado, 'nulo') || ', veio ' || coalesce(veio, 'nulo') || ')' END
$$;
GRANT EXECUTE ON FUNCTION public.confere(text, text, text) TO authenticated;

-- Admin, colaborador F (Opção 1, entrada 08:00), colaborador G (regra antiga), P pendente.
INSERT INTO auth.users (id) VALUES ('00000000-0000-0000-0000-00000000000a');
INSERT INTO auth.users (id) VALUES ('00000000-0000-0000-0000-00000000000f');
INSERT INTO auth.users (id) VALUES ('00000000-0000-0000-0000-000000000009');
INSERT INTO auth.users (id) VALUES ('00000000-0000-0000-0000-00000000000b');
-- O admin é definido explicitamente (cadastro novo é sempre usuário comum).
INSERT INTO public.user_roles (user_id, role) VALUES ('00000000-0000-0000-0000-00000000000a', 'admin') ON CONFLICT DO NOTHING;
-- As contas de teste valem desde janeiro (as datas testadas são de julho).
UPDATE public.profiles SET tracking_start = '2026-01-01';
UPDATE public.profiles SET approval_status = 'aprovado' WHERE user_id <> '00000000-0000-0000-0000-00000000000b';
UPDATE public.profiles SET work_schedule_id = (SELECT id FROM public.work_schedules WHERE name LIKE 'Opção 1%')
 WHERE user_id = '00000000-0000-0000-0000-00000000000f';
-- Ajuste: F entra às 09:00 na terça 07/07.
INSERT INTO public.schedule_overrides (user_id, date, works, entry1, exit1, entry2, exit2)
VALUES ('00000000-0000-0000-0000-00000000000f', DATE '2026-07-07', true, '09:00', '12:00', '13:00', '18:00');

-- Pontos de dias passados: desliga os triggers só para montar o cenário.
SET session_replication_role = replica;
INSERT INTO public.time_records (user_id, date, day_type, entry1, exit1, entry2, exit2, total_minutes, justification) VALUES
 ('00000000-0000-0000-0000-00000000000f', '2026-07-06', 'work', '08:25', '12:00', '13:36', '18:00', 479, NULL),
 ('00000000-0000-0000-0000-00000000000f', '2026-07-07', 'work', '09:05', '12:00', '13:00', '18:00', 475, NULL),
 ('00000000-0000-0000-0000-00000000000f', '2026-07-08', 'work', '08:30', '12:00', '13:36', '18:00', 474, 'Consulta'),
 ('00000000-0000-0000-0000-000000000009', '2026-07-06', 'work', '08:05', '12:00', '14:00', '18:00', 475, NULL);
SET session_replication_role = DEFAULT;
INSERT INTO public.rewards (user_id, title, points) VALUES ('00000000-0000-0000-0000-000000000009', 'Destaque', 30);

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000009', false) \g /dev/null
\echo '--- Colaborador comum vê o ranking de todos ---'
CREATE TEMP TABLE k AS SELECT * FROM public.ranking_period('2026-07-06', '2026-07-12');
SELECT public.confere('Vê os colegas aprovados (admin, F e ele mesmo)', count(DISTINCT user_id)::text, '3') FROM k;
SELECT public.confere('Pendente fica de fora', count(*)::text, '0') FROM k WHERE user_id = '00000000-0000-0000-0000-00000000000b';
SELECT public.confere('Uma linha por pessoa por dia (3 x 7)', count(*)::text, '21') FROM k;
SELECT public.confere('F 06/07 08:25: atraso', late::text, 'true') FROM k WHERE user_id = '00000000-0000-0000-0000-00000000000f' AND date = '2026-07-06';
SELECT public.confere('F 07/07 09:05 com ajuste das 09:00: sem atraso', late::text, 'false') FROM k WHERE user_id = '00000000-0000-0000-0000-00000000000f' AND date = '2026-07-07';
SELECT public.confere('F 08/07 justificado', justified::text, 'true') FROM k WHERE user_id = '00000000-0000-0000-0000-00000000000f' AND date = '2026-07-08';
SELECT public.confere('F 09/07 sem registro: tipo nulo, 0 min', coalesce(day_type, 'nulo') || ' ' || total_minutes, 'nulo 0') FROM k WHERE user_id = '00000000-0000-0000-0000-00000000000f' AND date = '2026-07-09';
SELECT public.confere('F sábado 11/07 pela Opção 1: folga (0 min previstos)', expected_minutes::text, '0') FROM k WHERE user_id = '00000000-0000-0000-0000-00000000000f' AND date = '2026-07-11';
SELECT public.confere('G 06/07 08:05: dentro da tolerância', late::text, 'false') FROM k WHERE user_id = '00000000-0000-0000-0000-000000000009' AND date = '2026-07-06';
SELECT public.confere('Pontos de premiação de G', max(reward_points)::text, '30') FROM k WHERE user_id = '00000000-0000-0000-0000-000000000009';
SELECT public.confere('Continua sem ler pontos dos colegas na tabela', count(*)::text, '0') FROM public.time_records WHERE user_id <> auth.uid();

\echo '--- Limites ---'
DO $$ BEGIN PERFORM public.ranking_period('2026-01-01', '2026-12-31'); RAISE NOTICE 'FALHOU: aceitou período de 1 ano';
EXCEPTION WHEN others THEN RAISE NOTICE 'Período longo recusado: OK'; END $$;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false) \g /dev/null
DO $$ BEGIN PERFORM public.ranking_period('2026-07-06', '2026-07-12'); RAISE NOTICE 'FALHOU: pendente viu o ranking';
EXCEPTION WHEN others THEN RAISE NOTICE 'Colaborador pendente recusado: OK'; END $$;
RESET ROLE;
