\pset tuples_only on
-- Comunicação de escala (0026): pedidos de folga e troca, leitura de avisos, escala da equipe, push.
CREATE OR REPLACE FUNCTION pg_temp.confere(descricao text, veio text, esperado text) RETURNS text LANGUAGE sql AS
$$ SELECT rpad(descricao, 58) || CASE WHEN veio IS NOT DISTINCT FROM esperado THEN 'OK' ELSE 'FALHOU (esperado ' || esperado || ', veio ' || coalesce(veio, 'nulo') || ')' END $$;
CREATE OR REPLACE FUNCTION pg_temp.tentar(cmd text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE n integer;
BEGIN EXECUTE cmd; GET DIAGNOSTICS n = ROW_COUNT; RETURN CASE WHEN n > 0 THEN 'PERMITIU' ELSE 'BLOQUEOU' END;
EXCEPTION WHEN others THEN RETURN 'BLOQUEOU'; END $$;

-- Gestão (a), Fábio (f), Gina (g) e Ivo (i, desativado). Nomes fictícios.
INSERT INTO auth.users (id) VALUES ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000f'),
  ('00000000-0000-0000-0000-000000000009'), ('00000000-0000-0000-0000-000000000001');
INSERT INTO public.user_roles (user_id, role) VALUES ('00000000-0000-0000-0000-00000000000a', 'admin') ON CONFLICT DO NOTHING;
UPDATE public.profiles SET approval_status = 'aprovado';
UPDATE public.profiles SET name = 'Gestão' WHERE user_id = '00000000-0000-0000-0000-00000000000a';
UPDATE public.profiles SET name = 'Fábio' WHERE user_id = '00000000-0000-0000-0000-00000000000f';
UPDATE public.profiles SET name = 'Gina' WHERE user_id = '00000000-0000-0000-0000-000000000009';
UPDATE public.profiles SET name = 'Ivo', active = false WHERE user_id = '00000000-0000-0000-0000-000000000001';
-- Fábio e Gina: segunda a sexta, 08:00–12:00 e 13:36–18:00.
INSERT INTO public.work_schedules (id, name) VALUES ('66666666-6666-6666-6666-666666666666', 'Semana');
INSERT INTO public.work_schedule_days (schedule_id, weekday, works, entry1, exit1, entry2, exit2)
SELECT '66666666-6666-6666-6666-666666666666', d, d BETWEEN 1 AND 5,
  CASE WHEN d BETWEEN 1 AND 5 THEN '08:00' END, CASE WHEN d BETWEEN 1 AND 5 THEN '12:00' END,
  CASE WHEN d BETWEEN 1 AND 5 THEN '13:36' END, CASE WHEN d BETWEEN 1 AND 5 THEN '18:00' END
FROM generate_series(0, 6) d;
UPDATE public.profiles SET work_schedule_id = '66666666-6666-6666-6666-666666666666'
 WHERE user_id IN ('00000000-0000-0000-0000-00000000000f', '00000000-0000-0000-0000-000000000009');
-- Gina trabalha no sábado 10/01/2099 (ajuste), para a troca de volta.
INSERT INTO public.schedule_overrides (user_id, date, works, entry1, exit1) VALUES ('00000000-0000-0000-0000-000000000009', '2099-01-10', true, '08:00', '12:00');

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000f', false);
SELECT pg_temp.confere('Colaborador pede folga num dia futuro', pg_temp.tentar($q$INSERT INTO public.schedule_requests (user_id, kind, date, reason) VALUES (auth.uid(), 'folga', '2099-01-06', 'consulta médica')$q$), 'PERMITIU');
SELECT pg_temp.confere('Não pede folga para dia passado', pg_temp.tentar($q$INSERT INTO public.schedule_requests (user_id, kind, date, reason) VALUES (auth.uid(), 'folga', '2020-01-06', 'atrasado')$q$), 'BLOQUEOU');
SELECT pg_temp.confere('Não pede em nome de outra pessoa', pg_temp.tentar($q$INSERT INTO public.schedule_requests (user_id, kind, date, reason) VALUES ('00000000-0000-0000-0000-000000000009', 'folga', '2099-01-06', 'pela Gina')$q$), 'BLOQUEOU');
SELECT pg_temp.confere('Não troca com colega desativado', pg_temp.tentar($q$INSERT INTO public.schedule_requests (user_id, kind, date, swap_with, reason) VALUES (auth.uid(), 'troca', '2099-01-07', '00000000-0000-0000-0000-000000000001', 'troca')$q$), 'BLOQUEOU');
SELECT pg_temp.confere('Pede troca com a Gina (e assume o sábado dela)', pg_temp.tentar($q$INSERT INTO public.schedule_requests (user_id, kind, date, swap_with, swap_date, reason) VALUES (auth.uid(), 'troca', '2099-01-07', '00000000-0000-0000-0000-000000000009', '2099-01-10', 'combinado com a Gina')$q$), 'PERMITIU');
SELECT pg_temp.confere('Não aprova o próprio pedido', pg_temp.tentar($q$SELECT public.review_schedule_request((SELECT id FROM public.schedule_requests WHERE kind = 'folga'), true)$q$), 'BLOQUEOU');
SELECT pg_temp.confere('Não muda a situação do pedido direto', pg_temp.tentar($q$UPDATE public.schedule_requests SET status = 'aprovado'$q$), 'BLOQUEOU');

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000009', false);
SELECT pg_temp.confere('A colega da troca vê o pedido', (SELECT count(*) FROM public.schedule_requests)::text, '1');

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
SELECT public.review_schedule_request((SELECT id FROM public.schedule_requests WHERE kind = 'folga'), true);
SELECT pg_temp.confere('Folga aprovada vira ajuste do dia', (SELECT works::text || ' ' || note FROM public.schedule_overrides WHERE user_id = '00000000-0000-0000-0000-00000000000f' AND date = '2099-01-06'), 'false Folga aprovada');
SELECT pg_temp.confere('E avisa o colaborador no mural', (SELECT message FROM public.announcements WHERE title = 'Escala: dia 06/01'), 'Folga no dia 06/01 (Folga aprovada).');
SELECT public.review_schedule_request((SELECT id FROM public.schedule_requests WHERE kind = 'troca'), true, 'ok');
SELECT pg_temp.confere('Troca: Fábio folga no dia dele', (SELECT works::text FROM public.schedule_overrides WHERE user_id = '00000000-0000-0000-0000-00000000000f' AND date = '2099-01-07'), 'false');
SELECT pg_temp.confere('Troca: Gina assume com o mesmo horário', (SELECT entry1 || '-' || exit2 || ' ' || note FROM public.schedule_overrides WHERE user_id = '00000000-0000-0000-0000-000000000009' AND date = '2099-01-07'), '08:00-18:00 Troca com Fábio');
SELECT pg_temp.confere('Troca: Fábio assume o sábado da Gina', (SELECT entry1 || '-' || exit1 FROM public.schedule_overrides WHERE user_id = '00000000-0000-0000-0000-00000000000f' AND date = '2099-01-10'), '08:00-12:00');
SELECT pg_temp.confere('Troca: Gina folga no sábado', (SELECT works::text FROM public.schedule_overrides WHERE user_id = '00000000-0000-0000-0000-000000000009' AND date = '2099-01-10'), 'false');
SELECT pg_temp.confere('Pedidos ficam aprovados', (SELECT string_agg(status, ',') FROM public.schedule_requests), 'aprovado,aprovado');
SELECT pg_temp.confere('Pedido respondido não é respondido de novo', pg_temp.tentar($q$SELECT public.review_schedule_request((SELECT id FROM public.schedule_requests WHERE kind = 'folga'), false)$q$), 'BLOQUEOU');
INSERT INTO public.announcements (id, title, message, type, audience, starts_at)
VALUES ('77777777-7777-7777-7777-777777777777', 'Reunião', 'Sexta às 9h', 'aviso', 'todos', '2020-01-01');
SELECT pg_temp.confere('Status do banco confere a 0026', (public.db_status() ->> '0026'), 'true');

-- Leitura dos avisos
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000f', false);
SELECT pg_temp.confere('Colaborador marca aviso como lido', pg_temp.tentar($q$INSERT INTO public.announcement_reads (announcement_id, user_id) VALUES ('77777777-7777-7777-7777-777777777777', auth.uid())$q$), 'PERMITIU');
SELECT pg_temp.confere('Não marca aviso pessoal de outra pessoa', pg_temp.tentar($q$INSERT INTO public.announcement_reads (announcement_id, user_id) SELECT id, auth.uid() FROM public.announcements WHERE target_user = '00000000-0000-0000-0000-000000000009' LIMIT 1$q$), 'BLOQUEOU');
SELECT pg_temp.confere('Não marca como lido em nome de outra pessoa', pg_temp.tentar($q$INSERT INTO public.announcement_reads (announcement_id, user_id) VALUES ('77777777-7777-7777-7777-777777777777', '00000000-0000-0000-0000-000000000009')$q$), 'BLOQUEOU');
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000009', false);
SELECT pg_temp.confere('Colega não vê a leitura dos outros', (SELECT count(*) FROM public.announcement_reads)::text, '0');
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
SELECT pg_temp.confere('Gestão vê quem leu', (SELECT count(*) FROM public.announcement_reads)::text, '1');

-- Escala da equipe
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000f', false);
SELECT pg_temp.confere('Colaborador vê quem trabalha no sábado (já trocado)', (SELECT string_agg(name || ':' || works, ',') FROM public.team_schedule('2099-01-10', '2099-01-10') WHERE name IN ('Fábio', 'Gina')), 'Fábio:true,Gina:false');
SELECT pg_temp.confere('Escala da equipe traz a função (0027)', (SELECT sector FROM public.team_schedule('2099-01-10', '2099-01-10') WHERE name = 'Fábio'), (SELECT sector::text FROM public.profiles WHERE name = 'Fábio'));
SELECT pg_temp.confere('Escala da equipe não inclui desativados', (SELECT count(*) FROM public.team_schedule('2099-01-10', '2099-01-10') WHERE name = 'Ivo')::text, '0');
SELECT pg_temp.confere('Período longo demais é recusado', pg_temp.tentar($q$SELECT * FROM public.team_schedule('2099-01-01', '2099-06-01')$q$), 'BLOQUEOU');
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
SELECT pg_temp.confere('Desativado não vê a escala da equipe', pg_temp.tentar($q$SELECT * FROM public.team_schedule('2099-01-10', '2099-01-10')$q$), 'BLOQUEOU');

-- Notificações
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000f', false);
SELECT pg_temp.confere('Colaborador inscreve o próprio aparelho', pg_temp.tentar($q$INSERT INTO public.push_subscriptions (user_id, endpoint, p256dh, auth) VALUES (auth.uid(), 'https://push.exemplo/1', 'k', 'a')$q$), 'PERMITIU');
SELECT pg_temp.confere('Não inscreve aparelho em nome de outro', pg_temp.tentar($q$INSERT INTO public.push_subscriptions (user_id, endpoint, p256dh, auth) VALUES ('00000000-0000-0000-0000-000000000009', 'https://push.exemplo/2', 'k', 'a')$q$), 'BLOQUEOU');
SELECT pg_temp.confere('Ninguém do app lê as chaves de envio', pg_temp.tentar($q$SELECT * FROM public.push_keys$q$), 'BLOQUEOU');
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000009', false);
SELECT pg_temp.confere('Colega não vê os aparelhos dos outros', (SELECT count(*) FROM public.push_subscriptions)::text, '0');
RESET ROLE;

-- Apagar colaborador limpa as tabelas novas.
DELETE FROM public.profiles WHERE user_id = '00000000-0000-0000-0000-00000000000f';
SELECT pg_temp.confere('Apagar o Fábio leva pedidos, leituras e aparelhos', (
  (SELECT count(*) FROM public.schedule_requests) + (SELECT count(*) FROM public.announcement_reads) + (SELECT count(*) FROM public.push_subscriptions))::text, '0');
