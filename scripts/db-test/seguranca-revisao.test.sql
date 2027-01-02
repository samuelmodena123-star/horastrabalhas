\pset tuples_only on
-- Correções da verificação de segurança (0036). Nomes fictícios.
CREATE OR REPLACE FUNCTION pg_temp.confere(descricao text, veio text, esperado text) RETURNS text LANGUAGE sql AS
$$ SELECT rpad(descricao, 62) || CASE WHEN veio IS NOT DISTINCT FROM esperado THEN 'OK' ELSE 'FALHOU (esperado ' || esperado || ', veio ' || coalesce(veio, 'nulo') || ')' END $$;
CREATE OR REPLACE FUNCTION pg_temp.tentar(cmd text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE n integer;
BEGIN EXECUTE cmd; GET DIAGNOSTICS n = ROW_COUNT; RETURN CASE WHEN n > 0 THEN 'PERMITIU' ELSE 'BLOQUEOU' END;
EXCEPTION WHEN others THEN RETURN 'BLOQUEOU'; END $$;
-- Horário no fuso do ponto, deslocado em minutos (as batidas precisam ser "de agora").
CREATE OR REPLACE FUNCTION pg_temp.hora(desloc integer DEFAULT 0) RETURNS text LANGUAGE sql AS
$$ SELECT to_char((now() + make_interval(mins => desloc)) AT TIME ZONE 'America/Manaus', 'HH24:MI') $$;
GRANT EXECUTE ON FUNCTION pg_temp.hora(integer) TO authenticated;

-- Gestora (a), Bia (b) e Caio (c), colaboradores.
-- Um INSERT por usuário: o trigger que torna admin o primeiro cadastro conta os usuários existentes.
INSERT INTO auth.users (id, raw_user_meta_data) VALUES ('00000000-0000-0000-0000-00000000000a', '{"name":"Gestora Teste"}');
INSERT INTO auth.users (id, raw_user_meta_data) VALUES ('00000000-0000-0000-0000-00000000000b', '{"name":"Bia Exemplo","sector":"analista_fiscal"}');
INSERT INTO auth.users (id, raw_user_meta_data) VALUES ('00000000-0000-0000-0000-00000000000c', '{"name":"Caio Exemplo","sector":"analista_fiscal"}');
INSERT INTO public.user_roles (user_id, role) VALUES ('00000000-0000-0000-0000-00000000000a', 'admin') ON CONFLICT DO NOTHING;
UPDATE public.profiles SET approval_status = 'aprovado';
-- Hoje é dia de trabalho com 4 batidas para a Bia, qualquer que seja o dia da semana do teste.
INSERT INTO public.schedule_overrides (user_id, date, works, entry1, exit1, entry2, exit2)
VALUES ('00000000-0000-0000-0000-00000000000b', (now() AT TIME ZONE 'America/Manaus')::date, true, '08:00', '12:00', '13:00', '17:00');

\echo '--- Batida com a hora de agora ---'
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false) \g /dev/null
SELECT pg_temp.confere('Bia bate a entrada agora', pg_temp.tentar(format($q$INSERT INTO public.time_records (user_id, date, day_type, entry1)
  VALUES (auth.uid(), (now() AT TIME ZONE 'America/Manaus')::date, %L, pg_temp.hora())$q$,
  CASE WHEN extract(isodow FROM (now() AT TIME ZONE 'America/Manaus')::date) = 6 THEN 'saturday' ELSE 'work' END)), 'PERMITIU');
SELECT pg_temp.confere('Bia não bate saída com horário de 1h atrás', pg_temp.tentar($q$
  UPDATE public.time_records SET exit1 = pg_temp.hora(-60) WHERE user_id = auth.uid()$q$), 'BLOQUEOU');
SELECT pg_temp.confere('Bia não bate saída com horário de daqui a 1h', pg_temp.tentar($q$
  UPDATE public.time_records SET exit1 = pg_temp.hora(60) WHERE user_id = auth.uid()$q$), 'BLOQUEOU');
SELECT pg_temp.confere('Bia não corrige a entrada para 1h antes', pg_temp.tentar($q$
  UPDATE public.time_records SET entry1 = pg_temp.hora(-60) WHERE user_id = auth.uid()$q$), 'BLOQUEOU');
SELECT pg_temp.confere('Bia corrige a entrada em 2 minutos (dentro do prazo)', pg_temp.tentar($q$
  UPDATE public.time_records SET entry1 = pg_temp.hora(2) WHERE user_id = auth.uid()$q$), 'PERMITIU');
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false) \g /dev/null
SELECT pg_temp.confere('Gestão lança qualquer horário', pg_temp.tentar($q$
  UPDATE public.time_records SET entry1 = '07:00', exit1 = '11:00' WHERE user_id = '00000000-0000-0000-0000-00000000000b'$q$), 'PERMITIU');

\echo '--- Ninguém se dá cargo de gestão ---'
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false) \g /dev/null
SELECT pg_temp.confere('Bia não se torna admin', pg_temp.tentar($q$
  INSERT INTO public.user_roles (user_id, role) VALUES (auth.uid(), 'admin')$q$), 'BLOQUEOU');
SELECT pg_temp.tentar($q$UPDATE public.profiles SET sector = 'gestor' WHERE user_id = auth.uid()$q$) \g /dev/null
RESET ROLE;
SELECT pg_temp.confere('Bia não vira gestora pelo perfil', (SELECT sector::text FROM public.profiles WHERE user_id = '00000000-0000-0000-0000-00000000000b'), 'analista_fiscal');
SELECT pg_temp.confere('Bia continua sem papel de admin', (SELECT count(*)::text FROM public.user_roles WHERE user_id = '00000000-0000-0000-0000-00000000000b' AND role = 'admin'), '0');

\echo '--- Atestado ---'
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false) \g /dev/null
SELECT pg_temp.confere('Bia não envia atestado já "revisado"', pg_temp.tentar($q$
  INSERT INTO public.medical_certificates (user_id, start_date, end_date, reviewed_by, reviewed_at)
  VALUES (auth.uid(), current_date, current_date, '00000000-0000-0000-0000-00000000000a', now())$q$), 'BLOQUEOU');
SELECT pg_temp.confere('Bia envia atestado normal', pg_temp.tentar($q$
  INSERT INTO public.medical_certificates (user_id, start_date, end_date) VALUES (auth.uid(), current_date, current_date)$q$), 'PERMITIU');

\echo '--- Quem foi desativado ---'
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false) \g /dev/null
INSERT INTO public.time_records (user_id, date, day_type) VALUES ('00000000-0000-0000-0000-00000000000c', '2026-12-01', 'medical');
RESET ROLE;
INSERT INTO public.tasks (title, assigned_to) VALUES ('Tarefa do Caio', '00000000-0000-0000-0000-00000000000c');
INSERT INTO public.adjustment_requests (user_id, date, reason) VALUES ('00000000-0000-0000-0000-00000000000c', '2026-12-01', 'esqueci');
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false) \g /dev/null
SELECT pg_temp.confere('Ativo: Caio vê o próprio ponto', (SELECT count(*)::text FROM public.time_records), '1');
-- A gestão desativa o Caio.
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false) \g /dev/null
SELECT pg_temp.confere('Gestão desativa o Caio', pg_temp.tentar($q$
  UPDATE public.profiles SET active = false WHERE user_id = '00000000-0000-0000-0000-00000000000c'$q$), 'PERMITIU');
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false) \g /dev/null
SELECT pg_temp.confere('Desativado: não vê o próprio ponto', (SELECT count(*)::text FROM public.time_records), '0');
SELECT pg_temp.confere('Desativado: não vê os próprios pedidos', (SELECT count(*)::text FROM public.adjustment_requests), '0');
SELECT pg_temp.confere('Desativado: não vê as próprias tarefas', (SELECT count(*)::text FROM public.tasks), '0');
SELECT pg_temp.confere('Desativado: não mexe na tarefa', pg_temp.tentar($q$
  UPDATE public.tasks SET status = 'concluida' WHERE assigned_to = auth.uid()$q$), 'BLOQUEOU');
SELECT pg_temp.confere('Desativado: não cancela pedido de ajuste', pg_temp.tentar($q$
  DELETE FROM public.adjustment_requests WHERE user_id = auth.uid()$q$), 'BLOQUEOU');
SELECT pg_temp.confere('Desativado: não muda o próprio nome', pg_temp.tentar($q$
  UPDATE public.profiles SET name = 'Outro' WHERE user_id = auth.uid()$q$), 'BLOQUEOU');
SELECT pg_temp.confere('Desativado: ainda lê o próprio perfil (tela de acesso)', (SELECT count(*)::text FROM public.profiles WHERE user_id = auth.uid()), '1');
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false) \g /dev/null
SELECT pg_temp.confere('Gestão continua vendo o ponto do Caio', (SELECT count(*)::text FROM public.time_records WHERE user_id = '00000000-0000-0000-0000-00000000000c'), '1');
RESET ROLE;
