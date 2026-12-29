\pset tuples_only on
-- Pedido de ajuste do ponto (0022).
CREATE OR REPLACE FUNCTION pg_temp.confere(descricao text, veio text, esperado text) RETURNS text LANGUAGE sql AS
$$ SELECT rpad(descricao, 55) || CASE WHEN veio IS NOT DISTINCT FROM esperado THEN 'OK' ELSE 'FALHOU (esperado ' || esperado || ', veio ' || coalesce(veio, 'nulo') || ')' END $$;
CREATE OR REPLACE FUNCTION pg_temp.tentar(cmd text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE n integer;
BEGIN EXECUTE cmd; GET DIAGNOSTICS n = ROW_COUNT; RETURN CASE WHEN n > 0 THEN 'PERMITIU' ELSE 'BLOQUEOU' END;
EXCEPTION WHEN others THEN RETURN 'BLOQUEOU'; END $$;

INSERT INTO auth.users (id) VALUES ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000f'), ('00000000-0000-0000-0000-000000000009');
INSERT INTO public.user_roles (user_id, role) VALUES ('00000000-0000-0000-0000-00000000000a', 'admin') ON CONFLICT DO NOTHING;
UPDATE public.profiles SET approval_status = 'aprovado', tracking_start = '2026-01-01';
SET session_replication_role = replica;
INSERT INTO public.time_records (user_id, date, day_type, entry1, exit1, entry2, exit2, total_minutes) VALUES
  ('00000000-0000-0000-0000-00000000000f', '2026-07-06', 'work', '08:00', '12:00', '13:00', NULL, 240);
SET session_replication_role = DEFAULT;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000f', false);
SELECT pg_temp.confere('Colaborador pede ajuste de dia passado', pg_temp.tentar($q$INSERT INTO public.adjustment_requests (id, user_id, date, entry1, exit1, entry2, exit2, reason) VALUES ('22222222-2222-2222-2222-222222222222', auth.uid(), '2026-07-06', '08:00', '12:00', '13:00', '17:00', 'Esqueci de bater a saída')$q$), 'PERMITIU');
SELECT pg_temp.confere('Não abre dois pedidos para o mesmo dia', pg_temp.tentar($q$INSERT INTO public.adjustment_requests (user_id, date, reason) VALUES (auth.uid(), '2026-07-06', 'De novo')$q$), 'BLOQUEOU');
SELECT pg_temp.confere('Não pede ajuste de dia futuro', pg_temp.tentar($q$INSERT INTO public.adjustment_requests (user_id, date, reason) VALUES (auth.uid(), (now() AT TIME ZONE 'America/Manaus')::date + 3, 'Futuro')$q$), 'BLOQUEOU');
SELECT pg_temp.confere('Não pede em nome de outro', pg_temp.tentar($q$INSERT INTO public.adjustment_requests (user_id, date, reason) VALUES ('00000000-0000-0000-0000-000000000009', '2026-07-06', 'Outro')$q$), 'BLOQUEOU');
SELECT pg_temp.confere('Não cria pedido já aprovado', pg_temp.tentar($q$INSERT INTO public.adjustment_requests (user_id, date, reason, status) VALUES (auth.uid(), '2026-07-07', 'Aprovado', 'aprovado')$q$), 'BLOQUEOU');
SELECT pg_temp.confere('Horário inválido é recusado', pg_temp.tentar($q$INSERT INTO public.adjustment_requests (user_id, date, entry1, reason) VALUES (auth.uid(), '2026-07-08', '25:00', 'Hora errada')$q$), 'BLOQUEOU');
SELECT pg_temp.confere('Colaborador não aprova o próprio pedido', pg_temp.tentar($q$SELECT public.review_adjustment('22222222-2222-2222-2222-222222222222', true)$q$), 'BLOQUEOU');
SELECT pg_temp.confere('Colaborador não muda o status direto', pg_temp.tentar($q$UPDATE public.adjustment_requests SET status = 'aprovado'$q$), 'BLOQUEOU');

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000009', false);
SELECT pg_temp.confere('Colega não vê o pedido', (SELECT count(*) FROM public.adjustment_requests)::text, '0');
SELECT pg_temp.confere('Colega não cancela o pedido', pg_temp.tentar($q$DELETE FROM public.adjustment_requests$q$), 'BLOQUEOU');

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
SELECT pg_temp.confere('Gestão aprova o pedido', pg_temp.tentar($q$SELECT public.review_adjustment('22222222-2222-2222-2222-222222222222', true, 'Ok')$q$), 'PERMITIU');
SELECT pg_temp.confere('Ponto corrigido: 08-12 e 13-17 = 8h', (SELECT exit2 || ' ' || total_minutes FROM public.time_records WHERE date = '2026-07-06'), '17:00 480');
SELECT pg_temp.confere('Histórico registra a correção pela gestão', (SELECT right(changed_by::text, 1) || ' ' || (new_values ->> 'exit2') FROM public.time_record_history WHERE action = 'alterado'), 'a 17:00');
SELECT pg_temp.confere('Pedido respondido não é respondido de novo', pg_temp.tentar($q$SELECT public.review_adjustment('22222222-2222-2222-2222-222222222222', false)$q$), 'BLOQUEOU');

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000f', false);
SELECT pg_temp.confere('Pedido respondido não pode ser cancelado', pg_temp.tentar($q$DELETE FROM public.adjustment_requests$q$), 'BLOQUEOU');
INSERT INTO public.adjustment_requests (id, user_id, date, entry1, reason) VALUES ('33333333-3333-3333-3333-333333333333', auth.uid(), '2026-07-09', '08:00', 'Outro dia');
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
SELECT public.review_adjustment('33333333-3333-3333-3333-333333333333', false, '  Sem comprovante ');
SELECT pg_temp.confere('Recusa guarda a resposta e não mexe no ponto', (SELECT status || ' ' || review_note FROM public.adjustment_requests WHERE id = '33333333-3333-3333-3333-333333333333') || ' ' || (SELECT count(*) FROM public.time_records WHERE date = '2026-07-09'), 'recusado Sem comprovante 0');

-- 0033: pedido feito no meio do dia não apaga a batida feita depois do pedido.
RESET ROLE;
SET session_replication_role = replica;
INSERT INTO public.time_records (user_id, date, day_type, entry1, exit1, entry2, exit2, total_minutes) VALUES
  ('00000000-0000-0000-0000-00000000000f', '2026-07-10', 'work', '08:30', '12:00', '13:00', NULL, 210);
SET session_replication_role = DEFAULT;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000f', false);
INSERT INTO public.adjustment_requests (id, user_id, date, entry1, exit1, entry2, reason) VALUES ('44444444-4444-4444-4444-444444444444', auth.uid(), '2026-07-10', '08:00', '12:00', '13:00', 'Entrada foi às 08:00');
RESET ROLE;
-- Depois do pedido, a pessoa bate a saída.
SET session_replication_role = replica;
UPDATE public.time_records SET exit2 = '17:00', total_minutes = 450 WHERE date = '2026-07-10';
SET session_replication_role = DEFAULT;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
SELECT public.review_adjustment('44444444-4444-4444-4444-444444444444', true);
SELECT pg_temp.confere('Aprovar corrige a entrada e mantém a saída batida depois', (SELECT entry1 || ' ' || exit2 || ' ' || total_minutes FROM public.time_records WHERE date = '2026-07-10'), '08:00 17:00 480');
RESET ROLE;
