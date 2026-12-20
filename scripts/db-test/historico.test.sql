\pset tuples_only on
-- Histórico de alterações do ponto (0021).
CREATE OR REPLACE FUNCTION pg_temp.confere(descricao text, veio text, esperado text) RETURNS text LANGUAGE sql AS
$$ SELECT rpad(descricao, 55) || CASE WHEN veio IS NOT DISTINCT FROM esperado THEN 'OK' ELSE 'FALHOU (esperado ' || esperado || ', veio ' || coalesce(veio, 'nulo') || ')' END $$;
CREATE OR REPLACE FUNCTION pg_temp.tentar(cmd text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE n integer;
BEGIN EXECUTE cmd; GET DIAGNOSTICS n = ROW_COUNT; RETURN CASE WHEN n > 0 THEN 'PERMITIU' ELSE 'BLOQUEOU' END;
EXCEPTION WHEN others THEN RETURN 'BLOQUEOU'; END $$;

INSERT INTO auth.users (id) VALUES ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000f'), ('00000000-0000-0000-0000-000000000009');
INSERT INTO public.user_roles (user_id, role) VALUES ('00000000-0000-0000-0000-00000000000a', 'admin') ON CONFLICT DO NOTHING;
UPDATE public.profiles SET approval_status = 'aprovado', tracking_start = '2026-01-01';

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
SELECT pg_temp.confere('Admin lança um dia para o colaborador', pg_temp.tentar($q$INSERT INTO public.time_records (id, user_id, date, day_type, entry1, exit1, total_minutes) VALUES ('11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-00000000000f', '2026-07-06', 'work', '08:00', '12:00', 240)$q$), 'PERMITIU');
SELECT pg_temp.confere('Admin corrige a saída', pg_temp.tentar($q$UPDATE public.time_records SET exit1 = '12:30', total_minutes = 270 WHERE id = '11111111-1111-1111-1111-111111111111'$q$), 'PERMITIU');
SELECT pg_temp.confere('Alteração guarda só o que mudou', (SELECT old_values::text || ' -> ' || new_values::text FROM public.time_record_history WHERE action = 'alterado'), '{"exit1": "12:00", "total_minutes": 240} -> {"exit1": "12:30", "total_minutes": 270}');
SELECT pg_temp.confere('Alteração sem mudança visível não vira histórico', pg_temp.tentar($q$UPDATE public.time_records SET updated_at = now() WHERE id = '11111111-1111-1111-1111-111111111111'$q$) || (SELECT count(*) FROM public.time_record_history)::text, 'PERMITIU2');
SELECT pg_temp.confere('Admin apaga o dia', pg_temp.tentar($q$DELETE FROM public.time_records WHERE id = '11111111-1111-1111-1111-111111111111'$q$), 'PERMITIU');
SELECT pg_temp.confere('Registra quem fez cada passo', (SELECT string_agg(action || ':' || right(changed_by::text, 1), ',' ORDER BY id) FROM public.time_record_history), 'criado:a,alterado:a,apagado:a');

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000f', false);
SELECT pg_temp.confere('Colaborador vê o histórico do próprio ponto', (SELECT count(*) FROM public.time_record_history)::text, '3');
SELECT pg_temp.confere('Colaborador não apaga o histórico', pg_temp.tentar($q$DELETE FROM public.time_record_history$q$), 'BLOQUEOU');
SELECT pg_temp.confere('Colaborador não altera o histórico', pg_temp.tentar($q$UPDATE public.time_record_history SET action = 'criado'$q$), 'BLOQUEOU');
SELECT pg_temp.confere('Colaborador não forja histórico', pg_temp.tentar($q$INSERT INTO public.time_record_history (record_id, user_id, date, action) VALUES (gen_random_uuid(), auth.uid(), '2026-07-06', 'criado')$q$), 'BLOQUEOU');

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000009', false);
SELECT pg_temp.confere('Colega não vê o histórico alheio', (SELECT count(*) FROM public.time_record_history)::text, '0');

RESET ROLE;
INSERT INTO public.rh_mirrors (user_id, period_start, period_end) VALUES ('00000000-0000-0000-0000-00000000000f', '2026-06-26', '2026-07-25');
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
SELECT pg_temp.confere('Admin exclui o colaborador', pg_temp.tentar($q$SELECT public.admin_delete_employee('00000000-0000-0000-0000-00000000000f')$q$), 'PERMITIU');
RESET ROLE;
SELECT pg_temp.confere('Excluir colaborador apaga o histórico dele', (SELECT count(*) FROM public.time_record_history)::text, '0');
SELECT pg_temp.confere('Excluir colaborador apaga os espelhos do RH dele', (SELECT count(*) FROM public.rh_mirrors)::text, '0');
