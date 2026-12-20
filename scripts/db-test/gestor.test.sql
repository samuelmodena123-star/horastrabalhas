\pset tuples_only on
-- Função Gestor(a)/Supervisor(a): recebe e perde o papel admin junto com a função.
CREATE OR REPLACE FUNCTION pg_temp.admin(u text) RETURNS boolean LANGUAGE sql AS
$$ SELECT public.has_role(u::uuid, 'admin') $$;

INSERT INTO auth.users (id, raw_user_meta_data) VALUES ('00000000-0000-0000-0000-00000000000a', '{"name":"Admin"}');
INSERT INTO auth.users (id, raw_user_meta_data) VALUES ('00000000-0000-0000-0000-00000000000b', '{"name":"Gestora","sector":"analista_fiscal"}');
INSERT INTO auth.users (id, raw_user_meta_data) VALUES ('00000000-0000-0000-0000-00000000000c', '{"name":"Esperto","sector":"gestor"}');
-- O admin é definido explicitamente (cadastro novo é sempre usuário comum).
INSERT INTO public.user_roles (user_id, role) VALUES ('00000000-0000-0000-0000-00000000000a', 'admin') ON CONFLICT DO NOTHING;

SELECT 'Cadastro pedindo gestor vira assistente:   ' || CASE WHEN sector::text = 'assistente_administrativo' THEN 'OK' ELSE 'FALHOU' END
FROM public.profiles WHERE user_id = '00000000-0000-0000-0000-00000000000c';

UPDATE public.profiles SET approval_status = 'aprovado';
SELECT 'Assistente/analista aprovado não é admin: ' || CASE WHEN NOT pg_temp.admin('00000000-0000-0000-0000-00000000000b') THEN 'OK' ELSE 'FALHOU' END;

-- O funcionário tenta se colocar como gestor: o trigger de proteção mantém o setor.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
UPDATE public.profiles SET sector = 'gestor' WHERE user_id = auth.uid();
RESET ROLE;
SELECT 'Funcionário se promover a gestor:         ' || CASE WHEN NOT pg_temp.admin('00000000-0000-0000-0000-00000000000c') THEN 'OK (bloqueado)' ELSE 'FALHOU' END;

-- O admin muda a função dela para gestor.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
UPDATE public.profiles SET sector = 'gestor' WHERE user_id = '00000000-0000-0000-0000-00000000000b';
RESET ROLE;
SELECT 'Admin define gestor → vira admin:         ' || CASE WHEN pg_temp.admin('00000000-0000-0000-0000-00000000000b') THEN 'OK' ELSE 'FALHOU' END;

-- Como gestora, ela já usa poderes de admin (ex.: aprovar outro cadastro).
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
UPDATE public.profiles SET approval_status = 'rejeitado' WHERE user_id = '00000000-0000-0000-0000-00000000000c';
RESET ROLE;
SELECT 'Gestora consegue recusar um cadastro:     ' || CASE WHEN approval_status = 'rejeitado' THEN 'OK' ELSE 'FALHOU' END
FROM public.profiles WHERE user_id = '00000000-0000-0000-0000-00000000000c';

-- Daqui em diante quem altera é o admin original.
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);

UPDATE public.profiles SET active = false WHERE user_id = '00000000-0000-0000-0000-00000000000b';
SELECT 'Gestora desativada perde o admin:         ' || CASE WHEN NOT pg_temp.admin('00000000-0000-0000-0000-00000000000b') THEN 'OK' ELSE 'FALHOU' END;
UPDATE public.profiles SET active = true WHERE user_id = '00000000-0000-0000-0000-00000000000b';
SELECT 'Reativada recupera o admin:               ' || CASE WHEN pg_temp.admin('00000000-0000-0000-0000-00000000000b') THEN 'OK' ELSE 'FALHOU' END;
UPDATE public.profiles SET sector = 'analista_fiscal' WHERE user_id = '00000000-0000-0000-0000-00000000000b';
SELECT 'Trocou de função → perde o admin:         ' || CASE WHEN NOT pg_temp.admin('00000000-0000-0000-0000-00000000000b') THEN 'OK' ELSE 'FALHOU' END;
SELECT 'Admin original continua admin:            ' || CASE WHEN pg_temp.admin('00000000-0000-0000-0000-00000000000a') THEN 'OK' ELSE 'FALHOU' END;
