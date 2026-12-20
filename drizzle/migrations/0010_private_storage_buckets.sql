-- Os buckets de atestados e de anexos do mural eram criados fora das migrations.
-- Garante que os dois existam e sejam PRIVADOS: um bucket público serve qualquer
-- arquivo pelo link direto, ignorando as políticas de acesso de storage.objects.
INSERT INTO storage.buckets (id, name, public)
VALUES ('atestados', 'atestados', false), ('avisos', 'avisos', false)
ON CONFLICT (id) DO UPDATE SET public = false;
