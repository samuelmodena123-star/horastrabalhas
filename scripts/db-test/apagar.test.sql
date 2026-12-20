\pset tuples_only on
-- Apagar colaborador: só admin, nunca a si mesmo, e leva todos os dados da pessoa.
INSERT INTO auth.users (id, raw_user_meta_data) VALUES ('00000000-0000-0000-0000-00000000000a', '{"name":"Admin"}');
INSERT INTO auth.users (id, raw_user_meta_data) VALUES ('00000000-0000-0000-0000-00000000000b', '{"name":"Bia"}');
INSERT INTO auth.users (id, raw_user_meta_data) VALUES ('00000000-0000-0000-0000-00000000000c', '{"name":"Caio"}');
-- O admin é definido explicitamente (cadastro novo é sempre usuário comum).
INSERT INTO public.user_roles (user_id, role) VALUES ('00000000-0000-0000-0000-00000000000a', 'admin') ON CONFLICT DO NOTHING;
UPDATE public.profiles SET approval_status = 'aprovado';
SET session_replication_role = replica;  -- semeia dados sem passar pelos gatilhos de regra
INSERT INTO public.time_records (user_id, date, entry1) VALUES ('00000000-0000-0000-0000-00000000000b', '2026-07-06', '08:00'), ('00000000-0000-0000-0000-00000000000c', '2026-07-06', '08:00');
INSERT INTO public.medical_certificates (user_id, start_date, end_date, file_path, status) VALUES ('00000000-0000-0000-0000-00000000000b', '2026-07-01', '2026-07-01', '0000000b/atestado.pdf', 'pendente');
-- Escala da Bia: ao apagar, sai junto (cascata) sem tentar avisar quem já não existe.
INSERT INTO public.work_schedules (id, name) VALUES ('55555555-5555-5555-5555-555555555555', 'Plantão');
INSERT INTO public.schedule_weeks (user_id, week_start, schedule_id) VALUES ('00000000-0000-0000-0000-00000000000b', '2099-01-05', '55555555-5555-5555-5555-555555555555');
INSERT INTO public.schedule_overrides (user_id, date, works) VALUES ('00000000-0000-0000-0000-00000000000b', '2099-01-07', false);
INSERT INTO public.rewards (user_id, title, points) VALUES ('00000000-0000-0000-0000-00000000000b', 'Prêmio', 5);
INSERT INTO public.tasks (title, points, assigned_to) VALUES ('Tarefa', 1, '00000000-0000-0000-0000-00000000000b');
SET session_replication_role = DEFAULT;

CREATE OR REPLACE FUNCTION pg_temp.tentar(cmd text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN EXECUTE cmd; RETURN 'PERMITIU'; EXCEPTION WHEN others THEN RETURN 'BLOQUEOU: ' || SQLERRM; END $$;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
SELECT 'Funcionário apaga colega:            ' || pg_temp.tentar($q$SELECT public.admin_delete_employee('00000000-0000-0000-0000-00000000000b')$q$);
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
SELECT 'Admin apaga a si mesmo:              ' || pg_temp.tentar($q$SELECT public.admin_delete_employee(auth.uid())$q$);
SELECT 'Admin apaga a Bia:                   ' || pg_temp.tentar($q$SELECT public.admin_delete_employee('00000000-0000-0000-0000-00000000000b')$q$);
RESET ROLE;

SELECT 'Nada da Bia sobrou:                  ' || CASE WHEN
  NOT EXISTS (SELECT 1 FROM auth.users WHERE id = '00000000-0000-0000-0000-00000000000b')
  AND NOT EXISTS (SELECT 1 FROM public.profiles WHERE user_id = '00000000-0000-0000-0000-00000000000b')
  AND NOT EXISTS (SELECT 1 FROM public.time_records WHERE user_id = '00000000-0000-0000-0000-00000000000b')
  AND NOT EXISTS (SELECT 1 FROM public.medical_certificates WHERE user_id = '00000000-0000-0000-0000-00000000000b')
  AND NOT EXISTS (SELECT 1 FROM public.schedule_weeks WHERE user_id = '00000000-0000-0000-0000-00000000000b')
  AND NOT EXISTS (SELECT 1 FROM public.announcements WHERE target_user = '00000000-0000-0000-0000-00000000000b')
  AND NOT EXISTS (SELECT 1 FROM public.rewards WHERE user_id = '00000000-0000-0000-0000-00000000000b')
  AND NOT EXISTS (SELECT 1 FROM public.tasks WHERE assigned_to = '00000000-0000-0000-0000-00000000000b')
  AND NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = '00000000-0000-0000-0000-00000000000b')
  THEN 'OK' ELSE 'FALHOU' END;
SELECT 'Dados do Caio intactos:              ' || CASE WHEN EXISTS (SELECT 1 FROM public.time_records WHERE user_id = '00000000-0000-0000-0000-00000000000c') THEN 'OK' ELSE 'FALHOU' END;
