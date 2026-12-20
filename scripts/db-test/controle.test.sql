\pset tuples_only on
-- Controle interno (0025): punições fora, atestado sem arquivo, módulos, aviso de escala, status do banco.
CREATE OR REPLACE FUNCTION pg_temp.confere(descricao text, veio text, esperado text) RETURNS text LANGUAGE sql AS
$$ SELECT rpad(descricao, 55) || CASE WHEN veio IS NOT DISTINCT FROM esperado THEN 'OK' ELSE 'FALHOU (esperado ' || esperado || ', veio ' || coalesce(veio, 'nulo') || ')' END $$;
CREATE OR REPLACE FUNCTION pg_temp.tentar(cmd text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE n integer;
BEGIN EXECUTE cmd; GET DIAGNOSTICS n = ROW_COUNT; RETURN CASE WHEN n > 0 THEN 'PERMITIU' ELSE 'BLOQUEOU' END;
EXCEPTION WHEN others THEN RETURN 'BLOQUEOU'; END $$;

INSERT INTO auth.users (id) VALUES ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000f'), ('00000000-0000-0000-0000-000000000009');
INSERT INTO public.user_roles (user_id, role) VALUES ('00000000-0000-0000-0000-00000000000a', 'admin') ON CONFLICT DO NOTHING;
UPDATE public.profiles SET approval_status = 'aprovado';
INSERT INTO public.work_schedules (id, name) VALUES ('55555555-5555-5555-5555-555555555555', 'Opção 2');

SELECT pg_temp.confere('Tabela de punições não existe mais', (to_regclass('public.penalties') IS NULL)::text, 'true');

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000f', false);
SELECT pg_temp.confere('Colaborador avisa atestado sem arquivo', pg_temp.tentar($q$INSERT INTO public.medical_certificates (user_id, start_date, end_date, status) VALUES (auth.uid(), '2026-07-06', '2026-07-07', 'pendente')$q$), 'PERMITIU');
SELECT pg_temp.confere('Colaborador não envia arquivo de atestado', pg_temp.tentar($q$INSERT INTO storage.objects (bucket_id, name) VALUES ('atestados', auth.uid()::text || '/a.pdf')$q$), 'BLOQUEOU');
SELECT pg_temp.confere('Colaborador não vê o status do banco', pg_temp.tentar($q$SELECT public.db_status()$q$), 'BLOQUEOU');
SELECT pg_temp.confere('Colaborador não desliga módulos', pg_temp.tentar($q$UPDATE public.app_settings SET module_ranking = false WHERE id = 1$q$), 'BLOQUEOU');

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
SELECT pg_temp.confere('Gestão desliga o ranking', pg_temp.tentar($q$UPDATE public.app_settings SET module_ranking = false WHERE id = 1$q$), 'PERMITIU');
SELECT pg_temp.confere('Status do banco: tudo aplicado', (SELECT bool_and(v::boolean)::text FROM jsonb_each_text(public.db_status()) AS t(k, v) WHERE k >= '0011'), 'true');

-- Aviso de escala: plantão numa semana futura e folga num dia futuro.
SELECT pg_temp.confere('Gestão marca plantão para o colaborador', pg_temp.tentar($q$INSERT INTO public.schedule_weeks (user_id, week_start, schedule_id) VALUES ('00000000-0000-0000-0000-00000000000f', '2099-01-05', '55555555-5555-5555-5555-555555555555')$q$), 'PERMITIU');
SELECT pg_temp.confere('Plantão vira aviso só para ele', (SELECT title || ' | ' || message FROM public.announcements WHERE target_user = '00000000-0000-0000-0000-00000000000f'), 'Escala: semana de 05/01 | Na semana de 05/01 a 11/01 você segue a escala "Opção 2". Confira os dias em Minha escala.');
DELETE FROM public.schedule_weeks WHERE user_id = '00000000-0000-0000-0000-00000000000f';
SELECT pg_temp.confere('Desfazer substitui o aviso (sem duplicar)', (SELECT count(*) || ' ' || min(message) FROM public.announcements WHERE target_user = '00000000-0000-0000-0000-00000000000f'), '1 A semana de 05/01 a 11/01 voltou para a sua escala padrão.');
INSERT INTO public.schedule_overrides (user_id, date, works, note) VALUES ('00000000-0000-0000-0000-00000000000f', '2099-01-07', false, 'troca de plantão');
SELECT pg_temp.confere('Folga de um dia vira aviso', (SELECT message FROM public.announcements WHERE title = 'Escala: dia 07/01'), 'Folga no dia 07/01 (troca de plantão).');
INSERT INTO public.schedule_overrides (user_id, date, works) VALUES ('00000000-0000-0000-0000-00000000000f', '2020-01-07', false);
SELECT pg_temp.confere('Ajuste em dia passado não gera aviso', (SELECT count(*) FROM public.announcements WHERE title = 'Escala: dia 07/01' )::text, '1');

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000009', false);
SELECT pg_temp.confere('Colega não vê o aviso de escala alheio', (SELECT count(*) FROM public.announcements WHERE target_user = '00000000-0000-0000-0000-00000000000f')::text, '0');
RESET ROLE;
