-- PONTO FISCAL: migração 0027 (escala da equipe com a função), para colar no SQL editor do Lovable Cloud.
-- Pré-requisito: migrações até 0026 aplicadas. Pode rodar de novo sem estragar nada.
-- Não apaga nenhum dado: só recria duas funções de consulta.

-- 0027: escala da equipe com a função de cada pessoa.
-- O quadro do Início ganha o filtro Todos / Analistas / Assistentes / Gestão. Para isso a
-- função team_schedule passa a devolver também a função (sector). Como o formato do resultado
-- muda, o Postgres exige apagar e criar de novo (CREATE OR REPLACE não troca colunas).
-- Continua sem horários de batida nem saldo: só nome, função e se a pessoa trabalha.
DROP FUNCTION IF EXISTS public.team_schedule(date, date);
CREATE FUNCTION public.team_schedule(p_from date, p_to date)
RETURNS TABLE (user_id uuid, name text, sector text, date date, works boolean, source text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  caller uuid := auth.uid();
  users uuid[];
BEGIN
  IF caller IS NULL OR NOT private.is_approved(caller) THEN RAISE EXCEPTION 'Acesso não autorizado.'; END IF;
  IF p_from IS NULL OR p_to IS NULL OR p_to < p_from OR p_to - p_from > 62 THEN
    RAISE EXCEPTION 'Período inválido (máximo de 62 dias).';
  END IF;
  users := ARRAY(SELECT p.user_id FROM public.profiles p WHERE p.approval_status = 'aprovado' AND p.active);
  RETURN QUERY
  SELECT s.user_id, p.name::text, p.sector::text, s.date, coalesce(s.works, false), s.source
  FROM public.resolve_schedule_days(users, p_from, p_to) s
  JOIN public.profiles p ON p.user_id = s.user_id
  ORDER BY s.date, p.name;
END $$;
REVOKE EXECUTE ON FUNCTION public.team_schedule(date, date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.team_schedule(date, date) TO authenticated;

-- Status do banco passa a conferir a 0027.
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
    '0027', exists(SELECT 1 FROM pg_proc WHERE proname = 'team_schedule' AND 'sector' = ANY (proargnames))
  );
END $$;
REVOKE EXECUTE ON FUNCTION public.db_status() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.db_status() TO authenticated;

NOTIFY pgrst, 'reload schema';

-- Conferência: deve vir "true".
SELECT exists(SELECT 1 FROM pg_proc WHERE proname = 'team_schedule' AND 'sector' = ANY (proargnames)) AS "0027";
