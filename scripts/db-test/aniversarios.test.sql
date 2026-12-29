\pset tuples_only on
-- Aniversários (0031). Nomes fictícios. As datas são calculadas a partir de "hoje" (horário de Manaus).
CREATE OR REPLACE FUNCTION pg_temp.confere(descricao text, veio text, esperado text) RETURNS text LANGUAGE sql AS
$$ SELECT rpad(descricao, 62) || CASE WHEN veio IS NOT DISTINCT FROM esperado THEN 'OK' ELSE 'FALHOU (esperado ' || esperado || ', veio ' || coalesce(veio, 'nulo') || ')' END $$;
CREATE OR REPLACE FUNCTION pg_temp.tentar(cmd text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE n integer;
BEGIN EXECUTE cmd; GET DIAGNOSTICS n = ROW_COUNT; RETURN CASE WHEN n > 0 THEN 'PERMITIU' ELSE 'BLOQUEOU' END;
EXCEPTION WHEN others THEN RETURN 'BLOQUEOU'; END $$;
CREATE OR REPLACE FUNCTION pg_temp.hoje() RETURNS date LANGUAGE sql AS $$ SELECT (now() AT TIME ZONE 'America/Manaus')::date $$;

-- Gestão (a); Bia (b) faz aniversário hoje; Caio (c) faz aniversário hoje mas não mostra à equipe;
-- Davi (d) faz aniversário daqui a 3 dias; Eva (e) se cadastra com a data; Fábio (f) manda data inválida.
INSERT INTO auth.users (id, raw_user_meta_data) VALUES
  ('00000000-0000-0000-0000-00000000000a', '{"name":"Gestora Teste"}'),
  ('00000000-0000-0000-0000-00000000000b', '{"name":"Bia Exemplo"}'),
  ('00000000-0000-0000-0000-00000000000c', '{"name":"Caio Exemplo"}'),
  ('00000000-0000-0000-0000-00000000000d', '{"name":"Davi Exemplo"}');
INSERT INTO auth.users (id, raw_user_meta_data) VALUES
  ('00000000-0000-0000-0000-00000000000e', jsonb_build_object('name', 'Eva Exemplo', 'birth_date', '1990-05-17')),
  ('00000000-0000-0000-0000-00000000000f', '{"name":"Fábio Exemplo","birth_date":"31/02/1990"}');
INSERT INTO public.user_roles (user_id, role) VALUES ('00000000-0000-0000-0000-00000000000a', 'admin') ON CONFLICT DO NOTHING;
UPDATE public.profiles SET approval_status = 'aprovado';

-- Cadastro.
SELECT pg_temp.confere('Cadastro com data grava o aniversário', (SELECT birth_date::text FROM public.birthdays WHERE user_id = '00000000-0000-0000-0000-00000000000e'), '1990-05-17');
SELECT pg_temp.confere('Data inválida não impede o cadastro', (SELECT count(*)::text FROM public.profiles WHERE user_id = '00000000-0000-0000-0000-00000000000f'), '1');
SELECT pg_temp.confere('Data inválida fica sem aniversário (o app pede depois)', (SELECT count(*)::text FROM public.birthdays WHERE user_id = '00000000-0000-0000-0000-00000000000f'), '0');

-- Quem já tem conta informa a própria data.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
SELECT pg_temp.confere('Bia grava a própria data', pg_temp.tentar(format($q$INSERT INTO public.birthdays (user_id, birth_date) VALUES ('00000000-0000-0000-0000-00000000000b', %L)$q$, (pg_temp.hoje() - interval '30 years')::date)), 'PERMITIU');
SELECT pg_temp.confere('Bia não grava a data de outra pessoa', pg_temp.tentar($q$INSERT INTO public.birthdays (user_id, birth_date) VALUES ('00000000-0000-0000-0000-00000000000f', '1991-01-01')$q$), 'BLOQUEOU');
SELECT pg_temp.confere('Data no futuro é recusada', pg_temp.tentar($q$UPDATE public.birthdays SET birth_date = '2999-01-01' WHERE user_id = '00000000-0000-0000-0000-00000000000b'$q$), 'BLOQUEOU');
SELECT pg_temp.confere('Bia não lê a data (com ano) de colegas', (SELECT count(*)::text FROM public.birthdays WHERE user_id <> '00000000-0000-0000-0000-00000000000b'), '0');
SELECT pg_temp.confere('Bia não apaga a própria data', pg_temp.tentar($q$DELETE FROM public.birthdays WHERE user_id = '00000000-0000-0000-0000-00000000000b'$q$), 'BLOQUEOU');
SELECT pg_temp.confere('Bia não mexe na tabela de controle dos avisos', pg_temp.tentar($q$INSERT INTO public.birthday_notices (kind, user_id, ref_date) VALUES ('equipe', '00000000-0000-0000-0000-00000000000b', '2000-01-01')$q$), 'BLOQUEOU');

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
SELECT pg_temp.confere('Caio grava a data e esconde da equipe', pg_temp.tentar(format($q$INSERT INTO public.birthdays (user_id, birth_date, share_with_team) VALUES ('00000000-0000-0000-0000-00000000000c', %L, false)$q$, (pg_temp.hoje() - interval '41 years')::date)), 'PERMITIU');

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
SELECT pg_temp.confere('Gestão preenche a data do Davi', pg_temp.tentar(format($q$INSERT INTO public.birthdays (user_id, birth_date) VALUES ('00000000-0000-0000-0000-00000000000d', %L)$q$, (pg_temp.hoje() + 3 - interval '25 years')::date)), 'PERMITIU');
SELECT pg_temp.confere('Gestão lê todas as datas', (SELECT count(*)::text FROM public.birthdays), '4');

-- Lista de aniversários: colegas veem dia e mês de quem mostra; a gestão vê todos.
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000d', false);
SELECT pg_temp.confere('Davi vê a Bia hoje, sem o Caio (escondido)', (SELECT string_agg(name, ',' ORDER BY name) FROM public.upcoming_birthdays(pg_temp.hoje(), pg_temp.hoje())), 'Bia Exemplo');
SELECT pg_temp.confere('A lista mostra a data deste ano, não a de nascimento', (SELECT (birthday = pg_temp.hoje())::text FROM public.upcoming_birthdays(pg_temp.hoje(), pg_temp.hoje()) LIMIT 1), 'true');
SELECT pg_temp.confere('Intervalo grande demais é recusado', pg_temp.tentar($q$SELECT * FROM public.upcoming_birthdays('2026-01-01', '2028-01-01')$q$), 'BLOQUEOU');
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
SELECT pg_temp.confere('Caio vê o próprio aniversário', (SELECT string_agg(name, ',' ORDER BY name) FROM public.upcoming_birthdays(pg_temp.hoje(), pg_temp.hoje())), 'Bia Exemplo,Caio Exemplo');
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
SELECT pg_temp.confere('Gestão vê todos de hoje', (SELECT count(*)::text FROM public.upcoming_birthdays(pg_temp.hoje(), pg_temp.hoje())), '2');

-- Avisos automáticos (o app chama ao abrir).
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000d', false);
SELECT pg_temp.confere('Primeira chamada cria avisos', (public.publish_birthday_notices() > 0)::text, 'true');
SELECT pg_temp.confere('Chamar de novo não repete nada', public.publish_birthday_notices()::text, '0');
SELECT pg_temp.confere('Davi vê o aviso da equipe sobre a Bia', (SELECT count(*)::text FROM public.announcements WHERE type = 'aniversario' AND title = 'Aniversário de Bia Exemplo'), '1');
SELECT pg_temp.confere('Davi não vê aviso do Caio (escondido)', (SELECT count(*)::text FROM public.announcements WHERE title LIKE '%Caio%'), '0');
SELECT pg_temp.confere('Davi não vê felicitação de outra pessoa', (SELECT count(*)::text FROM public.announcements WHERE title = 'Feliz aniversário!'), '0');

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
SELECT pg_temp.confere('Bia recebe a felicitação com o primeiro nome', (SELECT (message LIKE '%Bia%')::text FROM public.announcements WHERE title = 'Feliz aniversário!'), 'true');
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
SELECT pg_temp.confere('Caio também recebe a felicitação dele', (SELECT count(*)::text FROM public.announcements WHERE title = 'Feliz aniversário!'), '1');

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
SELECT pg_temp.confere('Gestão recebe o lembrete de 3 dias antes', (SELECT (message LIKE '%Davi Exemplo%')::text FROM public.announcements WHERE title = 'Aniversário em 3 dias' AND target_user = '00000000-0000-0000-0000-00000000000a'), 'true');
SELECT pg_temp.confere('Gestão recebe os aniversariantes do mês', ((SELECT count(*) FROM public.announcements WHERE title LIKE 'Aniversariantes de %' AND target_user = '00000000-0000-0000-0000-00000000000a' AND starts_at = pg_temp.hoje()) >= 1)::text, 'true');
SELECT pg_temp.confere('A lista do mês inclui quem esconde da equipe', (SELECT bool_or(message LIKE '%Caio Exemplo%')::text FROM public.announcements WHERE title LIKE 'Aniversariantes de %' AND target_user = '00000000-0000-0000-0000-00000000000a' AND extract(month FROM expires_at) = extract(month FROM pg_temp.hoje())), 'true');
RESET ROLE;

-- 29/02 vira 28/02 nos anos sem 29.
SELECT pg_temp.confere('29/02 em 2027 vira 28/02', private.birthday_in_year('2000-02-29', 2027)::text, '2027-02-28');
SELECT pg_temp.confere('29/02 em 2028 fica 29/02', private.birthday_in_year('2000-02-29', 2028)::text, '2028-02-29');

-- Status do banco.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
SELECT pg_temp.confere('db_status mostra a 0031', (public.db_status()->>'0031'), 'true');
RESET ROLE;
