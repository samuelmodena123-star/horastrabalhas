\pset tuples_only on
-- Correções dos avisos de segurança do Lovable (migração 0016).
CREATE OR REPLACE FUNCTION pg_temp.ok(b boolean) RETURNS text LANGUAGE sql AS $$ SELECT CASE WHEN b THEN 'OK' ELSE 'FALHOU' END $$;
CREATE OR REPLACE FUNCTION pg_temp.tentar(cmd text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE n int;
BEGIN EXECUTE cmd; GET DIAGNOSTICS n = ROW_COUNT;
  RETURN CASE WHEN n = 0 THEN 'BLOQUEOU (nenhuma linha)' ELSE 'PERMITIU' END;
EXCEPTION WHEN others THEN RETURN 'BLOQUEOU: ' || SQLERRM; END $$;
GRANT EXECUTE ON FUNCTION pg_temp.tentar(text) TO authenticated;
GRANT SELECT, INSERT ON storage.objects TO authenticated;  -- no Supabase real isso já existe

-- Banco vazio: o primeiro cadastro NÃO vira admin.
INSERT INTO auth.users (id, raw_user_meta_data) VALUES ('00000000-0000-0000-0000-00000000000a', '{"name":"Primeiro"}');
SELECT '1. Primeiro cadastro não vira admin:           ' || pg_temp.ok(NOT public.has_role('00000000-0000-0000-0000-00000000000a', 'admin'));
INSERT INTO public.user_roles (user_id, role) VALUES ('00000000-0000-0000-0000-00000000000a', 'admin');
INSERT INTO auth.users (id, raw_user_meta_data) VALUES ('00000000-0000-0000-0000-00000000000f', '{"name":"Func"}');
INSERT INTO auth.users (id, raw_user_meta_data) VALUES ('00000000-0000-0000-0000-00000000000e', '{"name":"Estranho"}');
UPDATE public.profiles SET approval_status = 'aprovado' WHERE user_id <> '00000000-0000-0000-0000-00000000000e';
INSERT INTO public.announcements (title, message, audience, starts_at) VALUES
  ('Hoje', 'x', 'todos', (now() AT TIME ZONE 'America/Manaus')::date),
  ('Amanhã', 'x', 'todos', (now() AT TIME ZONE 'America/Manaus')::date + 1),
  ('Vencido', 'x', 'todos', (now() AT TIME ZONE 'America/Manaus')::date - 10);
UPDATE public.announcements SET expires_at = starts_at + 1 WHERE title = 'Vencido';

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000e', false);
SELECT '2. Cadastro pendente lê avisos:                ' || pg_temp.ok((SELECT count(*) FROM public.announcements) = 0) || ' (vê 0)';
SELECT '3. Pendente pergunta se o admin é admin:       ' || pg_temp.ok(NOT public.has_role('00000000-0000-0000-0000-00000000000a', 'admin'));

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000f', false);
SELECT '2. Aprovado vê só o aviso vigente:             ' || pg_temp.ok((SELECT array_agg(title) FROM public.announcements) = ARRAY['Hoje']);
SELECT '3. Funcionário pergunta papel de colega:       ' || pg_temp.ok(NOT public.has_role('00000000-0000-0000-0000-00000000000a', 'admin'));
SELECT '3. Funcionário pergunta aprovação de colega:   ' || pg_temp.ok(NOT public.is_approved('00000000-0000-0000-0000-00000000000a'));
SELECT '3. Funcionário pergunta sobre si mesmo:        ' || pg_temp.ok(public.is_approved(auth.uid()));
SELECT '3. Ranking ainda mostra os colegas:            ' || pg_temp.ok((SELECT count(DISTINCT user_id) FROM public.ranking_period((now() AT TIME ZONE 'America/Manaus')::date, (now() AT TIME ZONE 'America/Manaus')::date)) = 2);
SELECT '3. Funções internas fora do alcance do app:    ' || pg_temp.tentar($q$SELECT private.is_approved(auth.uid())$q$);

SELECT '4. Aprovado envia o próprio atestado:          ' || pg_temp.tentar($q$INSERT INTO storage.objects (bucket_id, name) VALUES ('atestados', auth.uid()::text || '/ok.pdf')$q$);

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
SELECT '3. Admin pergunta sobre um funcionário:        ' || pg_temp.ok(public.is_approved('00000000-0000-0000-0000-00000000000f'));
SELECT '2. Admin vê todos os avisos:                   ' || pg_temp.ok((SELECT count(*) FROM public.announcements) = 3);
SELECT '4. Admin desativa a si mesmo:                  ' || pg_temp.tentar($q$UPDATE public.profiles SET active = false WHERE user_id = auth.uid()$q$);
SELECT '4. Admin desativa o funcionário:               ' || pg_temp.tentar($q$UPDATE public.profiles SET active = false WHERE user_id = '00000000-0000-0000-0000-00000000000f'$q$);

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000f', false);
SELECT '4. Desativado envia arquivo de atestado:       ' || pg_temp.tentar($q$INSERT INTO storage.objects (bucket_id, name) VALUES ('atestados', auth.uid()::text || '/x.pdf')$q$);
SELECT '4. Desativado vê avisos:                       ' || pg_temp.ok((SELECT count(*) FROM public.announcements) = 0) || ' (vê 0)';
RESET ROLE;

-- Um admin desativado (por outro admin, direto no banco) deixa de ser admin.
SELECT set_config('request.jwt.claim.sub', '', false);
UPDATE public.profiles SET active = false WHERE user_id = '00000000-0000-0000-0000-00000000000a';
SELECT '4. Admin desativado perde o admin:             ' || pg_temp.ok(NOT public.has_role('00000000-0000-0000-0000-00000000000a', 'admin'));
SET ROLE anon;
SELECT '3. Visitante sem login chama has_role:         ' || pg_temp.tentar($q$SELECT public.has_role('00000000-0000-0000-0000-00000000000a', 'admin')$q$);
RESET ROLE;
