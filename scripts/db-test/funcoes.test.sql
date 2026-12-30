\pset tuples_only on
-- Funções criáveis, gestor de uma função e e-mails (0034). Nomes fictícios.
CREATE OR REPLACE FUNCTION pg_temp.confere(descricao text, veio text, esperado text) RETURNS text LANGUAGE sql AS
$$ SELECT rpad(descricao, 62) || CASE WHEN veio IS NOT DISTINCT FROM esperado THEN 'OK' ELSE 'FALHOU (esperado ' || esperado || ', veio ' || coalesce(veio, 'nulo') || ')' END $$;
CREATE OR REPLACE FUNCTION pg_temp.tentar(cmd text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE n integer;
BEGIN EXECUTE cmd; GET DIAGNOSTICS n = ROW_COUNT; RETURN CASE WHEN n > 0 THEN 'PERMITIU' ELSE 'BLOQUEOU' END;
EXCEPTION WHEN others THEN RETURN 'BLOQUEOU'; END $$;

-- Gestora (a) e Bia (b), colaboradora.
INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
  ('00000000-0000-0000-0000-00000000000a', 'gestora@exemplo.test', '{"name":"Gestora Teste"}'),
  ('00000000-0000-0000-0000-00000000000b', 'bia@exemplo.test', '{"name":"Bia Exemplo","sector":"analista_fiscal"}');
INSERT INTO public.user_roles (user_id, role) VALUES ('00000000-0000-0000-0000-00000000000a', 'admin') ON CONFLICT DO NOTHING;
UPDATE public.profiles SET approval_status = 'aprovado';

SELECT pg_temp.confere('Funções de hoje já vêm com nome', (SELECT string_agg(label, ', ' ORDER BY sort) FROM public.sector_settings), 'Assistente Administrativo, Analista Fiscal, Gestor(a) / Supervisor(a)');
SELECT pg_temp.confere('Cadastro com função válida mantém a função', (SELECT sector::text FROM public.profiles WHERE user_id = '00000000-0000-0000-0000-00000000000b'), 'analista_fiscal');

-- Visitante (sem login) vê só as funções do cadastro.
SET ROLE anon;
SELECT pg_temp.confere('Sem login: vê só as funções do cadastro', (SELECT string_agg(sector, ',' ORDER BY sort) FROM public.sector_settings), 'assistente_administrativo,analista_fiscal');
RESET ROLE;

-- Colaboradora não cria função, não vê e-mails e não se faz gestora.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
SELECT pg_temp.confere('Colaboradora não cria função', pg_temp.tentar($q$SELECT public.create_sector('Hackers')$q$), 'BLOQUEOU');
SELECT pg_temp.confere('Colaboradora não vê os e-mails', pg_temp.tentar($q$SELECT * FROM public.admin_user_emails()$q$), 'BLOQUEOU');
SELECT pg_temp.confere('Colaboradora não renomeia função', pg_temp.tentar($q$UPDATE public.sector_settings SET label = 'X' WHERE sector = 'analista_fiscal'$q$), 'BLOQUEOU');
UPDATE public.profiles SET manages_sector = 'analista_fiscal' WHERE user_id = '00000000-0000-0000-0000-00000000000b';
RESET ROLE;
SELECT pg_temp.confere('Colaboradora não se faz gestora de função', (SELECT manages_sector FROM public.profiles WHERE user_id = '00000000-0000-0000-0000-00000000000b'), NULL);

-- Gestora cria função (cada chamada é uma transação, como no app).
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
SELECT pg_temp.confere('Gestora cria "Estagiário" (código sem acento)', public.create_sector('  Estagiário  '), 'estagiario');
SELECT pg_temp.confere('Nome repetido é recusado', pg_temp.tentar($q$SELECT public.create_sector('estagiário')$q$), 'BLOQUEOU');
SELECT pg_temp.confere('Nome curto demais é recusado', pg_temp.tentar($q$SELECT public.create_sector('A')$q$), 'BLOQUEOU');
SELECT pg_temp.confere('Código repetido ganha sufixo', public.create_sector('Estagiario!'), 'estagiario_2');
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
SELECT pg_temp.confere('Gestora põe a Bia na função nova', pg_temp.tentar($q$UPDATE public.profiles SET sector = 'estagiario' WHERE user_id = '00000000-0000-0000-0000-00000000000b'$q$), 'PERMITIU');
SELECT pg_temp.confere('Gestora se faz gestora dos analistas', pg_temp.tentar($q$UPDATE public.profiles SET manages_sector = 'analista_fiscal' WHERE user_id = '00000000-0000-0000-0000-00000000000a'$q$), 'PERMITIU');
SELECT pg_temp.confere('Gestora renomeia a função', pg_temp.tentar($q$UPDATE public.sector_settings SET label = 'Estagiário(a)' WHERE sector = 'estagiario'$q$), 'PERMITIU');
SELECT pg_temp.confere('Gestora tira a 2ª do cadastro', pg_temp.tentar($q$UPDATE public.sector_settings SET signup = false WHERE sector = 'estagiario_2'$q$), 'PERMITIU');
UPDATE public.sector_settings SET signup = true, active = false WHERE sector = 'gestor';
UPDATE public.sector_settings SET sector = 'outro' WHERE sector = 'estagiario';
SELECT pg_temp.confere('Gestora vê os e-mails', (SELECT email FROM public.admin_user_emails() WHERE user_id = '00000000-0000-0000-0000-00000000000b'), 'bia@exemplo.test');
RESET ROLE;
SELECT pg_temp.confere('Gestão nunca aparece no cadastro nem é desativada', (SELECT (signup OR NOT active)::text FROM public.sector_settings WHERE sector = 'gestor'), 'false');
SELECT pg_temp.confere('Código da função não muda', (SELECT count(*)::text FROM public.sector_settings WHERE sector = 'estagiario'), '1');
SELECT pg_temp.confere('Bia está na função nova', (SELECT sector::text FROM public.profiles WHERE user_id = '00000000-0000-0000-0000-00000000000b'), 'estagiario');

-- Cadastro escolhe a função nova; função fora do cadastro ou gestão viram assistente.
INSERT INTO auth.users (id, raw_user_meta_data) VALUES
  ('00000000-0000-0000-0000-0000000000c1', '{"name":"Caio Exemplo","sector":"estagiario"}'),
  ('00000000-0000-0000-0000-0000000000c2', '{"name":"Duda Exemplo","sector":"estagiario_2"}'),
  ('00000000-0000-0000-0000-0000000000c3', '{"name":"Eva Exemplo","sector":"gestor"}'),
  ('00000000-0000-0000-0000-0000000000c4', '{"name":"Fabio Exemplo","sector":"nao_existe"}');
SELECT pg_temp.confere('Cadastro com a função nova', (SELECT sector::text FROM public.profiles WHERE user_id = '00000000-0000-0000-0000-0000000000c1'), 'estagiario');
SELECT pg_temp.confere('Função fora do cadastro vira assistente', (SELECT sector::text FROM public.profiles WHERE user_id = '00000000-0000-0000-0000-0000000000c2'), 'assistente_administrativo');
SELECT pg_temp.confere('Pedir gestão no cadastro vira assistente', (SELECT sector::text FROM public.profiles WHERE user_id = '00000000-0000-0000-0000-0000000000c3'), 'assistente_administrativo');
SELECT pg_temp.confere('Função inexistente vira assistente', (SELECT sector::text FROM public.profiles WHERE user_id = '00000000-0000-0000-0000-0000000000c4'), 'assistente_administrativo');
SELECT pg_temp.confere('db_status tem a 0034', (SELECT (public.db_status() ? '0034')::text FROM (SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false)) s), 'true');
