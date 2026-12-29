\pset tuples_only on
-- Ponto livre (0032). Nomes fictícios.
CREATE OR REPLACE FUNCTION pg_temp.confere(descricao text, veio text, esperado text) RETURNS text LANGUAGE sql AS
$$ SELECT rpad(descricao, 62) || CASE WHEN veio IS NOT DISTINCT FROM esperado THEN 'OK' ELSE 'FALHOU (esperado ' || esperado || ', veio ' || coalesce(veio, 'nulo') || ')' END $$;
CREATE OR REPLACE FUNCTION pg_temp.tentar(cmd text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE n integer;
BEGIN EXECUTE cmd; GET DIAGNOSTICS n = ROW_COUNT; RETURN CASE WHEN n > 0 THEN 'PERMITIU' ELSE 'BLOQUEOU' END;
EXCEPTION WHEN others THEN RETURN 'BLOQUEOU'; END $$;

-- Gestora (a), com ponto livre; Bia (b) bate ponto normal; Caio (c) supervisor de confiança.
INSERT INTO auth.users (id, raw_user_meta_data) VALUES
  ('00000000-0000-0000-0000-00000000000a', '{"name":"Gestora Teste"}'),
  ('00000000-0000-0000-0000-00000000000b', '{"name":"Bia Exemplo"}'),
  ('00000000-0000-0000-0000-00000000000c', '{"name":"Caio Exemplo"}');
INSERT INTO public.user_roles (user_id, role) VALUES ('00000000-0000-0000-0000-00000000000a', 'admin') ON CONFLICT DO NOTHING;
-- Contagem começando 10 dias atrás e nenhum registro: quem é controlado fica negativo.
UPDATE public.profiles SET approval_status = 'aprovado', tracking_start = (now() AT TIME ZONE 'America/Manaus')::date - 10;

SELECT pg_temp.confere('Todos começam com o controle ligado', (SELECT count(*)::text FROM public.profiles WHERE NOT hour_tracking), '0');

-- Colaborador não se dispensa sozinho.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
UPDATE public.profiles SET hour_tracking = false WHERE user_id = '00000000-0000-0000-0000-00000000000b';
RESET ROLE;
SELECT pg_temp.confere('Bia não desliga o próprio controle', (SELECT hour_tracking::text FROM public.profiles WHERE user_id = '00000000-0000-0000-0000-00000000000b'), 'true');

-- A gestão desliga para si e para o Caio.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
SELECT pg_temp.confere('Gestão desliga o controle do Caio', pg_temp.tentar($q$UPDATE public.profiles SET hour_tracking = false WHERE user_id = '00000000-0000-0000-0000-00000000000c'$q$), 'PERMITIU');
SELECT pg_temp.confere('Gestão desliga o próprio controle', pg_temp.tentar($q$UPDATE public.profiles SET hour_tracking = false WHERE user_id = '00000000-0000-0000-0000-00000000000a'$q$), 'PERMITIU');

-- Banco de horas.
SELECT pg_temp.confere('Bia (controlada, sem registros) fica negativa', ((public.hour_bank('00000000-0000-0000-0000-00000000000b', (now() AT TIME ZONE 'America/Manaus')::date)) < 0)::text, 'true');
SELECT pg_temp.confere('Caio (ponto livre) tem banco zerado', public.hour_bank('00000000-0000-0000-0000-00000000000c', (now() AT TIME ZONE 'America/Manaus')::date)::text, '0');
SELECT pg_temp.confere('Gestora (ponto livre) tem banco zerado', public.hour_bank('00000000-0000-0000-0000-00000000000a', (now() AT TIME ZONE 'America/Manaus')::date)::text, '0');

-- Ranking.
SELECT pg_temp.confere('Ranking só traz quem é controlado',
  (SELECT string_agg(DISTINCT name, ',') FROM public.ranking_period((now() AT TIME ZONE 'America/Manaus')::date - 5, (now() AT TIME ZONE 'America/Manaus')::date)), 'Bia Exemplo');

-- Religando, volta a contar.
SELECT pg_temp.confere('Gestão religa o controle do Caio', pg_temp.tentar($q$UPDATE public.profiles SET hour_tracking = true WHERE user_id = '00000000-0000-0000-0000-00000000000c'$q$), 'PERMITIU');
SELECT pg_temp.confere('Religado, o banco do Caio volta a contar', ((public.hour_bank('00000000-0000-0000-0000-00000000000c', (now() AT TIME ZONE 'America/Manaus')::date)) < 0)::text, 'true');
SELECT pg_temp.confere('db_status mostra a 0032', (public.db_status()->>'0032'), 'true');
RESET ROLE;
