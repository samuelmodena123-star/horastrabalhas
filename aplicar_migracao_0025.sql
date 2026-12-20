-- PONTO FISCAL: migração 0025 (controle interno), para colar no SQL editor do Lovable Cloud.
-- Pré-requisito: migrações até 0024 aplicadas. Pode rodar de novo sem estragar nada.
--
-- ATENÇÃO: esta migração APAGA a tabela de punições (o recurso saiu do app).
-- Se quiser guardar alguma punição registrada, exporte antes de rodar.
-- Os arquivos de atestado antigos NÃO são apagados aqui: a gestão apaga pelo botão
-- "Apagar arquivos antigos" na aba Atestados (assim o arquivo some do armazenamento também).

-- 0025: o app como controle interno do setor.
--   1. Punições saem do app (registro disciplinar fica com o RH).
--   2. Atestado sem arquivo: o colaborador só avisa as datas e a gestão aprova.
--      Dados de saúde (o documento) ficam só com o RH.
--   3. Liga/desliga de módulos: ranking e tarefas/premiações.
--   4. Aviso automático no mural quando a gestão muda a escala, o plantão ou a folga de alguém.
--   5. db_status(): a tela "Status do banco" mostra quais migrações estão aplicadas.

-- 1. Punições -----------------------------------------------------------------------------
-- Apagar colaborador deixa de mexer na tabela de punições (recria a função da 0015).
CREATE OR REPLACE FUNCTION public.admin_delete_employee(p_user_id uuid)
RETURNS TABLE (arquivos text[], login_removido boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  files text[];
  removed boolean := true;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Apenas o administrador apaga colaboradores.';
  END IF;
  IF p_user_id = auth.uid() THEN
    RAISE EXCEPTION 'Você não pode apagar a sua própria conta.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE user_id = p_user_id) THEN
    RAISE EXCEPTION 'Colaborador não encontrado.';
  END IF;

  -- Arquivos antigos de atestado (de antes desta migração), para o app apagar do armazenamento.
  SELECT coalesce(array_agg(file_path) FILTER (WHERE file_path IS NOT NULL), '{}')
    INTO files FROM public.medical_certificates WHERE user_id = p_user_id;

  DELETE FROM public.medical_certificates WHERE user_id = p_user_id;
  DELETE FROM public.rewards WHERE user_id = p_user_id;
  DELETE FROM public.tasks WHERE assigned_to = p_user_id;
  DELETE FROM public.time_records WHERE user_id = p_user_id;
  DELETE FROM public.user_roles WHERE user_id = p_user_id;
  DELETE FROM public.profiles WHERE user_id = p_user_id;

  BEGIN
    DELETE FROM auth.users WHERE id = p_user_id;
  EXCEPTION WHEN insufficient_privilege THEN
    removed := false;
  END;

  RETURN QUERY SELECT files, removed;
END $$;
REVOKE EXECUTE ON FUNCTION public.admin_delete_employee(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_delete_employee(uuid) TO authenticated;

-- ATENÇÃO: apaga as punições registradas. Se quiser guardar alguma, exporte antes.
DROP TABLE IF EXISTS public.penalties;

-- 2. Atestado sem arquivo --------------------------------------------------------------------
ALTER TABLE public.medical_certificates ALTER COLUMN file_path DROP NOT NULL;
-- Ninguém envia arquivo novo. Os antigos continuam legíveis pela gestão até serem apagados
-- pelo botão "Apagar arquivos antigos" (o armazenamento só apaga arquivos pelo app).
DROP POLICY IF EXISTS "Atestados: enviar na propria pasta" ON storage.objects;
DROP POLICY IF EXISTS "Atestados: ver propria pasta" ON storage.objects;
DROP POLICY IF EXISTS "Atestados: gestão vê arquivos antigos" ON storage.objects;
CREATE POLICY "Atestados: gestão vê arquivos antigos" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'atestados' AND public.has_role(auth.uid(), 'admin'));

-- 3. Módulos --------------------------------------------------------------------------------
ALTER TABLE public.app_settings ADD COLUMN IF NOT EXISTS module_ranking boolean NOT NULL DEFAULT true;
ALTER TABLE public.app_settings ADD COLUMN IF NOT EXISTS module_tasks boolean NOT NULL DEFAULT true;

-- 4. Aviso automático de escala -------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.notify_schedule_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  today date := (now() AT TIME ZONE 'America/Manaus')::date;
  row_data record;
  target uuid;
  first_day date;
  last_day date;
  v_title text;
  v_body text;
  template text;
BEGIN
  -- Mudança feita fora do app (SQL editor, scripts): não avisa ninguém.
  IF auth.uid() IS NULL THEN RETURN NULL; END IF;
  IF TG_OP = 'DELETE' THEN row_data := OLD; ELSE row_data := NEW; END IF;
  target := row_data.user_id;
  -- Colaborador sendo apagado (as escalas dele saem junto): não há para quem avisar.
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE user_id = target) THEN RETURN NULL; END IF;

  IF TG_TABLE_NAME = 'schedule_weeks' THEN
    first_day := row_data.week_start;
    last_day := row_data.week_start + 6;
    v_title := 'Escala: semana de ' || to_char(first_day, 'DD/MM');
    IF TG_OP = 'DELETE' THEN
      v_body := 'A semana de ' || to_char(first_day, 'DD/MM') || ' a ' || to_char(last_day, 'DD/MM') || ' voltou para a sua escala padrão.';
    ELSE
      SELECT name INTO template FROM public.work_schedules WHERE id = NEW.schedule_id;
      v_body := 'Na semana de ' || to_char(first_day, 'DD/MM') || ' a ' || to_char(last_day, 'DD/MM')
           || ' você segue a escala "' || coalesce(template, 'definida pela gestão') || '". Confira os dias em Minha escala.';
    END IF;
  ELSE
    first_day := row_data.date;
    last_day := row_data.date;
    v_title := 'Escala: dia ' || to_char(first_day, 'DD/MM');
    IF TG_OP = 'DELETE' THEN
      v_body := 'O ajuste do dia ' || to_char(first_day, 'DD/MM') || ' foi removido: vale a sua escala normal.';
    ELSIF NOT NEW.works THEN
      v_body := 'Folga no dia ' || to_char(first_day, 'DD/MM') || coalesce(' (' || nullif(btrim(NEW.note), '') || ')', '') || '.';
    ELSE
      v_body := 'No dia ' || to_char(first_day, 'DD/MM') || ' seu horário é ' || NEW.entry1 || '–' || NEW.exit1
           || coalesce(' e ' || NEW.entry2 || '–' || NEW.exit2, '')
           || coalesce(' (' || nullif(btrim(NEW.note), '') || ')', '') || '.';
    END IF;
  END IF;

  -- Mudança em dia que já passou não precisa de aviso.
  IF last_day < today THEN RETURN NULL; END IF;

  -- Um aviso por semana/dia: a mudança mais recente substitui a anterior.
  DELETE FROM public.announcements
   WHERE audience = 'pessoa' AND target_user = target AND announcements.title = v_title;
  INSERT INTO public.announcements (title, message, type, audience, target_user, starts_at, expires_at, created_by)
  VALUES (v_title, v_body, 'folga', 'pessoa', target, today, last_day, auth.uid());
  RETURN NULL;
END $$;
REVOKE EXECUTE ON FUNCTION public.notify_schedule_change() FROM public, anon, authenticated;

DROP TRIGGER IF EXISTS notify_schedule_change ON public.schedule_weeks;
CREATE TRIGGER notify_schedule_change AFTER INSERT OR UPDATE OR DELETE ON public.schedule_weeks
FOR EACH ROW EXECUTE FUNCTION public.notify_schedule_change();
DROP TRIGGER IF EXISTS notify_schedule_change ON public.schedule_overrides;
CREATE TRIGGER notify_schedule_change AFTER INSERT OR UPDATE OR DELETE ON public.schedule_overrides
FOR EACH ROW EXECUTE FUNCTION public.notify_schedule_change();

-- 5. Status do banco -----------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.db_status()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT private.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Apenas a gestão vê o status do banco.';
  END IF;
  RETURN jsonb_build_object(
    '0006', exists(SELECT 1 FROM pg_proc WHERE proname = 'guard_progressive_punches'),
    '0007', exists(SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'announcements' AND column_name = 'attachment_path'),
    '0009', exists(SELECT 1 FROM pg_trigger WHERE tgname = 'guard_employee_day_type'),
    '0010', coalesce((SELECT NOT public FROM storage.buckets WHERE id = 'atestados'), false),
    '0011', to_regclass('public.work_schedules') IS NOT NULL,
    '0012', exists(SELECT 1 FROM pg_proc WHERE proname = 'ranking_period'),
    '0013', exists(SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid WHERE t.typname = 'app_sector' AND e.enumlabel = 'gestor'),
    '0014', exists(SELECT 1 FROM pg_proc WHERE proname = 'sync_gestor_admin_role'),
    '0015', exists(SELECT 1 FROM pg_proc WHERE proname = 'admin_delete_employee'),
    '0016', exists(SELECT 1 FROM pg_namespace WHERE nspname = 'private'),
    '0017', exists(SELECT 1 FROM pg_proc WHERE proname = 'resolve_schedule_days' AND prosrc LIKE '%antes: 2 no sábado%'),
    '0018', exists(SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'tracking_start'),
    '0019', exists(SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'bank_opening_minutes'),
    '0020', to_regclass('public.rh_mirrors') IS NOT NULL,
    '0021', exists(SELECT 1 FROM pg_trigger WHERE tgname = 'log_time_record_change'),
    '0022', to_regclass('public.adjustment_requests') IS NOT NULL,
    '0023', to_regclass('public.payroll_closings') IS NOT NULL,
    '0024', to_regclass('public.hour_bank_adjustments') IS NOT NULL,
    '0025', exists(SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'app_settings' AND column_name = 'module_ranking')
  );
END $$;
REVOKE EXECUTE ON FUNCTION public.db_status() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.db_status() TO authenticated;

NOTIFY pgrst, 'reload schema';

-- Conferência: deve vir "true".
SELECT to_regclass('public.penalties') IS NULL
   AND exists(SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'app_settings' AND column_name = 'module_ranking')
   AND exists(SELECT 1 FROM pg_proc WHERE proname = 'db_status')
   AND exists(SELECT 1 FROM pg_trigger WHERE tgname = 'notify_schedule_change') AS "0025";
