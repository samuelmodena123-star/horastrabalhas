\pset tuples_only on
-- Abrangência da gestão (0035). Nomes fictícios.
CREATE OR REPLACE FUNCTION pg_temp.confere(descricao text, veio text, esperado text) RETURNS text LANGUAGE sql AS
$$ SELECT rpad(descricao, 62) || CASE WHEN veio IS NOT DISTINCT FROM esperado THEN 'OK' ELSE 'FALHOU (esperado ' || esperado || ', veio ' || coalesce(veio, 'nulo') || ')' END $$;
CREATE OR REPLACE FUNCTION pg_temp.tentar(cmd text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE n integer;
BEGIN EXECUTE cmd; GET DIAGNOSTICS n = ROW_COUNT; RETURN CASE WHEN n > 0 THEN 'PERMITIU' ELSE 'BLOQUEOU' END;
EXCEPTION WHEN others THEN RETURN 'BLOQUEOU'; END $$;

-- Gestora geral (a), supervisora (s) e Bia (b), colaboradora.
INSERT INTO auth.users (id, raw_user_meta_data) VALUES
  ('00000000-0000-0000-0000-00000000000a', '{"name":"Gestora Teste"}'),
  ('00000000-0000-0000-0000-00000000000e', '{"name":"Sara Exemplo"}'),
  ('00000000-0000-0000-0000-00000000000b', '{"name":"Bia Exemplo","sector":"analista_fiscal"}');
INSERT INTO public.user_roles (user_id, role) VALUES ('00000000-0000-0000-0000-00000000000a', 'admin') ON CONFLICT DO NOTHING;
UPDATE public.profiles SET approval_status = 'aprovado';

SELECT pg_temp.confere('Todos começam no quadro geral', (SELECT count(*)::text FROM public.profiles WHERE manages_sectors <> '{}' OR manages_users <> '{}'), '0');

-- Colaboradora não mexe na própria abrangência.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
UPDATE public.profiles SET manages_sectors = '{analista_fiscal}', manages_users = '{00000000-0000-0000-0000-00000000000a}'
WHERE user_id = '00000000-0000-0000-0000-00000000000b';
RESET ROLE;
SELECT pg_temp.confere('Bia não se dá equipe', (SELECT (manages_sectors = '{}' AND manages_users = '{}')::text FROM public.profiles WHERE user_id = '00000000-0000-0000-0000-00000000000b'), 'true');

-- A gestão define a supervisora: analistas e assistentes, mais a Bia avulsa.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
SELECT pg_temp.confere('Gestão define equipes e pessoas da supervisora', pg_temp.tentar($q$UPDATE public.profiles SET sector = 'gestor',
  manages_sectors = '{analista_fiscal,assistente_administrativo}', manages_users = '{00000000-0000-0000-0000-00000000000b}'
  WHERE user_id = '00000000-0000-0000-0000-00000000000e'$q$), 'PERMITIU');
RESET ROLE;
SELECT pg_temp.confere('Equipes gravadas', (SELECT array_to_string(manages_sectors, ',') FROM public.profiles WHERE user_id = '00000000-0000-0000-0000-00000000000e'), 'analista_fiscal,assistente_administrativo');
SELECT pg_temp.confere('Pessoa avulsa gravada', (SELECT array_length(manages_users, 1)::text FROM public.profiles WHERE user_id = '00000000-0000-0000-0000-00000000000e'), '1');
SELECT pg_temp.confere('Supervisora virou admin pela função de gestão', (SELECT count(*)::text FROM public.user_roles WHERE user_id = '00000000-0000-0000-0000-00000000000e' AND role = 'admin'), '1');

-- Supervisora (agora admin) não perde nada ao editar o próprio nome.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000e', false);
UPDATE public.profiles SET name = 'Sara E.' WHERE user_id = '00000000-0000-0000-0000-00000000000e';
RESET ROLE;
SELECT pg_temp.confere('Editar o nome mantém a abrangência', (SELECT array_length(manages_sectors, 1)::text FROM public.profiles WHERE user_id = '00000000-0000-0000-0000-00000000000e'), '2');
SELECT pg_temp.confere('db_status tem a 0035', (SELECT (public.db_status() ? '0035')::text FROM (SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false)) s), 'true');
