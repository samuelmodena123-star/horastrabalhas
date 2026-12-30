-- PONTO FISCAL: migração 0035 (abrangência da gestão), para colar no SQL editor do Lovable Cloud.
-- Pré-requisito: migrações até 0034 aplicadas. Pode rodar de novo sem estragar nada. Não apaga dados.

-- 0035: abrangência da gestão.
--
-- Na 0034, cada gestor(a) cuidava de uma função só (manages_sector). Agora pode ser:
--   quadro geral (as duas listas vazias), várias funções (manages_sectors) e/ou
--   pessoas avulsas (manages_users). Ex.: uma supervisora só dos analistas, outra de analistas
--   e assistentes, outra de três pessoas específicas.
-- Como na 0034, não muda permissão: todo gestor continua vendo todos; é a "Minha equipe" do app.
-- Copia a função escolhida na 0034 para a lista nova. A coluna antiga fica (não apaga dados).

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS manages_sectors text[] NOT NULL DEFAULT '{}';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS manages_users uuid[] NOT NULL DEFAULT '{}';

UPDATE public.profiles SET manages_sectors = ARRAY[manages_sector]
WHERE manages_sector IS NOT NULL AND manages_sectors = '{}';

-- Igual à 0034, e só a gestão muda as listas novas.
CREATE OR REPLACE FUNCTION public.protect_profile_admin_fields()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(), 'admin') THEN
    IF TG_OP = 'INSERT' THEN
      NEW.approval_status := 'pendente';
      NEW.saturday_compensation := false;
      NEW.work_schedule_id := NULL;
      NEW.tracking_start := (now() AT TIME ZONE 'America/Manaus')::date;
      NEW.bank_opening_minutes := 0;
      NEW.hour_tracking := true;
      NEW.manages_sector := NULL;
      NEW.manages_sectors := '{}';
      NEW.manages_users := '{}';
    ELSE
      NEW.approval_status := OLD.approval_status;
      NEW.active := OLD.active;
      NEW.saturday_compensation := OLD.saturday_compensation;
      NEW.sector := OLD.sector;
      NEW.work_schedule_id := OLD.work_schedule_id;
      NEW.tracking_start := OLD.tracking_start;
      NEW.bank_opening_minutes := OLD.bank_opening_minutes;
      NEW.hour_tracking := OLD.hour_tracking;
      NEW.manages_sector := OLD.manages_sector;
      NEW.manages_sectors := OLD.manages_sectors;
      NEW.manages_users := OLD.manages_users;
    END IF;
  ELSIF TG_OP = 'UPDATE' AND auth.uid() IS NOT NULL AND NEW.user_id = auth.uid()
        AND (NEW.active IS DISTINCT FROM OLD.active OR NEW.approval_status IS DISTINCT FROM OLD.approval_status) THEN
    RAISE EXCEPTION 'Você não pode desativar nem mudar a aprovação da sua própria conta.';
  END IF;
  RETURN NEW;
END $$;

-- Status do banco: igual à 0034, mais a 0035.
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
    '0025', exists(SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'app_settings' AND column_name = 'module_ranking'),
    '0026', to_regclass('public.schedule_requests') IS NOT NULL,
    '0027', exists(SELECT 1 FROM pg_proc WHERE proname = 'team_schedule' AND 'sector' = ANY (proargnames)),
    '0028', to_regclass('public.workweek_history') IS NOT NULL,
    '0029', to_regclass('public.vacations') IS NOT NULL,
    '0030', to_regclass('public.holidays') IS NOT NULL,
    '0031', to_regclass('public.birthdays') IS NOT NULL,
    '0032', exists(SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'hour_tracking'),
    '0033', exists(SELECT 1 FROM pg_proc WHERE proname = 'review_adjustment' AND prosrc LIKE '%cur_x2%'),
    '0034', to_regclass('public.sector_settings') IS NOT NULL,
    '0035', exists(SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'manages_users')
  );
END $$;
REVOKE EXECUTE ON FUNCTION public.db_status() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.db_status() TO authenticated;

NOTIFY pgrst, 'reload schema';

-- Conferência: deve vir "true".
SELECT exists(SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'manages_users') AS "0035";
