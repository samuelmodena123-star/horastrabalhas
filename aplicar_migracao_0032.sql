-- PONTO FISCAL: migração 0032 (ponto livre), para colar no SQL editor do Lovable Cloud.
-- Pré-requisito: migrações até 0031 aplicadas. Pode rodar de novo sem estragar nada.
-- Não apaga dados e não muda ninguém: todos continuam com o controle de jornada ligado até a gestão desligar.

-- 0032: ponto livre (sem controle de jornada).
--
-- Para a gestão e os cargos de confiança que não batem ponto. Com hour_tracking = false:
--   - a pessoa não precisa bater ponto: o app tira a batida, o saldo e os atrasos do Início
--     e as abas Registrar e Espelho;
--   - não tem banco de horas: hour_bank devolve 0 (nunca fica negativo);
--   - não entra no ranking, no painel Hoje (atrasado / sem registro) nem nos relatórios de horas;
--   - continua com o resto: mural, escala da equipe, aniversários e, se for da gestão, a Administração.
-- Só a gestão liga e desliga (o próprio colaborador não consegue mudar). Os registros antigos ficam
-- guardados: religando, a contagem volta como era.
-- Ninguém muda ao aplicar: todos começam com o controle ligado.

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS hour_tracking boolean NOT NULL DEFAULT true;

-- O colaborador não muda o próprio controle de jornada (igual a setor, escala e início da contagem).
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
    ELSE
      NEW.approval_status := OLD.approval_status;
      NEW.active := OLD.active;
      NEW.saturday_compensation := OLD.saturday_compensation;
      NEW.sector := OLD.sector;
      NEW.work_schedule_id := OLD.work_schedule_id;
      NEW.tracking_start := OLD.tracking_start;
      NEW.bank_opening_minutes := OLD.bank_opening_minutes;
      NEW.hour_tracking := OLD.hour_tracking;
    END IF;
  ELSIF TG_OP = 'UPDATE' AND auth.uid() IS NOT NULL AND NEW.user_id = auth.uid()
        AND (NEW.active IS DISTINCT FROM OLD.active OR NEW.approval_status IS DISTINCT FROM OLD.approval_status) THEN
    RAISE EXCEPTION 'Você não pode desativar nem mudar a aprovação da sua própria conta.';
  END IF;
  RETURN NEW;
END $$;

-- Banco de horas: ponto livre devolve 0.
CREATE OR REPLACE FUNCTION public.hour_bank(p_user_id uuid, p_until date)
RETURNS integer LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  caller uuid := auth.uid();
  base integer;
  first_day date;
  last_day date;
  set_day date;
  set_value integer;
  days_total integer := 0;
  launches integer;
  tracked boolean;
BEGIN
  IF caller IS NULL OR NOT private.is_approved(caller) THEN RAISE EXCEPTION 'Acesso não autorizado.'; END IF;
  IF p_user_id <> caller AND NOT private.has_role(caller, 'admin') THEN
    RAISE EXCEPTION 'Você só pode ver o próprio banco de horas.';
  END IF;
  SELECT bank_opening_minutes, tracking_start, hour_tracking INTO base, first_day, tracked FROM public.profiles WHERE user_id = p_user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Colaborador não encontrado.'; END IF;
  -- 0032: ponto livre não tem banco de horas (nem positivo, nem negativo).
  IF NOT tracked THEN RETURN 0; END IF;
  -- Dias futuros ainda não contam (igual ao espelho).
  last_day := least(p_until, (now() AT TIME ZONE 'America/Manaus')::date);

  -- O "definir" mais recente até a data substitui tudo o que veio antes dele.
  SELECT date, minutes INTO set_day, set_value FROM public.hour_bank_adjustments
   WHERE user_id = p_user_id AND kind = 'definir' AND date <= last_day
   ORDER BY date DESC LIMIT 1;
  IF FOUND THEN
    base := set_value;
    first_day := greatest(first_day, set_day + 1);
  END IF;

  IF last_day >= first_day THEN
    SELECT coalesce(sum(
             coalesce(r.total_minutes, 0)
             - CASE WHEN r.id IS NULL OR r.day_type IN ('work', 'saturday', 'compensation') THEN s.expected_minutes ELSE 0 END
           ), 0)::integer
      INTO days_total
      FROM public.resolve_schedule_days(ARRAY[p_user_id], first_day, last_day) s
      LEFT JOIN public.time_records r ON r.user_id = s.user_id AND r.date = s.date
     WHERE s.source <> 'antes_do_inicio';
  END IF;

  SELECT coalesce(sum(minutes), 0)::integer INTO launches FROM public.hour_bank_adjustments
   WHERE user_id = p_user_id AND kind = 'lancamento' AND date <= last_day
     AND (set_day IS NULL OR date > set_day);

  RETURN base + days_total + launches;
END $$;
REVOKE EXECUTE ON FUNCTION public.hour_bank(uuid, date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.hour_bank(uuid, date) TO authenticated;

-- Ranking: só quem tem a jornada controlada.
CREATE OR REPLACE FUNCTION public.ranking_period(p_from date, p_to date)
RETURNS TABLE (
  user_id uuid, name text, sector text, saturday_compensation boolean,
  date date, expected_minutes integer,
  day_type text, total_minutes integer, late boolean, justified boolean,
  reward_points integer
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  caller uuid := auth.uid();
  users uuid[];
BEGIN
  IF caller IS NULL OR NOT public.is_approved(caller) THEN RAISE EXCEPTION 'Acesso não autorizado.'; END IF;
  IF p_from IS NULL OR p_to IS NULL OR p_to < p_from OR p_to - p_from > 62 THEN
    RAISE EXCEPTION 'Período inválido (máximo de 62 dias).';
  END IF;

  users := ARRAY(
    SELECT p.user_id FROM public.profiles p
    WHERE private.is_approved(p.user_id)
      AND p.hour_tracking  -- 0032: quem tem ponto livre não entra no ranking
  );

  RETURN QUERY
  SELECT p.user_id, p.name::text, p.sector::text, coalesce(p.saturday_compensation, false),
         s.date, s.expected_minutes,
         r.day_type::text, coalesce(r.total_minutes, 0),
         -- Atraso: entrada depois da prevista + 10 min de tolerância (08:00 sem escala).
         coalesce(public.hhmm_to_minutes(r.entry1) > public.hhmm_to_minutes(coalesce(s.entry1, '08:00')) + 10, false),
         coalesce(nullif(btrim(r.justification), '') IS NOT NULL, false),
         coalesce(rw.points, 0)::integer
  FROM public.resolve_schedule_days(users, p_from, p_to) s
  JOIN public.profiles p ON p.user_id = s.user_id AND s.source <> 'antes_do_inicio'
  LEFT JOIN public.time_records r ON r.user_id = s.user_id AND r.date = s.date
  LEFT JOIN (
    SELECT x.user_id, sum(x.points) AS points FROM public.rewards x GROUP BY x.user_id
  ) rw ON rw.user_id = s.user_id
  ORDER BY p.name, s.date;
END $$;

REVOKE EXECUTE ON FUNCTION public.ranking_period(date, date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.ranking_period(date, date) TO authenticated;

-- Status do banco (tela da gestão).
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
    '0032', exists(SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'hour_tracking')
  );
END $$;
REVOKE EXECUTE ON FUNCTION public.db_status() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.db_status() TO authenticated;

NOTIFY pgrst, 'reload schema';

-- Conferência: deve vir "true".
SELECT exists(SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'hour_tracking')
   AND exists(SELECT 1 FROM pg_proc WHERE proname = 'hour_bank' AND prosrc LIKE '%hour_tracking%')
   AND exists(SELECT 1 FROM pg_proc WHERE proname = 'ranking_period' AND prosrc LIKE '%hour_tracking%')
   AND exists(SELECT 1 FROM pg_proc WHERE proname = 'protect_profile_admin_fields' AND prosrc LIKE '%hour_tracking%') AS "0032";
