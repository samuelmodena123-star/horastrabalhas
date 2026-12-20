-- PONTO FISCAL: migração 0028 (jornada de 42h a partir de 16/12/2026), para colar no SQL editor do Lovable Cloud.
-- Pré-requisito: migrações até 0027 aplicadas. Pode rodar de novo sem estragar nada.
-- Não apaga dados. Guarda a jornada de hoje como válida até 15/12/2026 e passa a regra geral
-- para 42h (segunda a sexta, 8h24), sem sábado. Os dias até 15/12/2026 continuam como estavam.

-- 0028: jornada de 42 horas (fim da escala 6x1) a partir de 16/12/2026, sem mexer no passado.
-- A regra geral (quem não tem escala cadastrada) usava uma jornada só, a de app_settings, para
-- todas as datas. Trocar 44h por 42h ali refaria as contas dos meses antigos e mudaria o banco de
-- horas de quem já fechou. Por isso a jornada passa a ter histórico:
--   * workweek_history guarda as jornadas antigas, cada uma com o último dia em que valeu;
--   * app_settings continua sendo a jornada atual (a tela de Configurações segue editando ela);
--   * resolve_schedule_days pega, para cada dia, a jornada que valia naquele dia.
-- Esta migração guarda a jornada de hoje (44h, 4h no sábado) como válida até 15/12/2026 e passa a
-- atual para 42h, de segunda a sexta (8h24 por dia), sem sábado: a nova regra garante dois dias
-- de descanso. Escalas cadastradas (modelos com horários) não mudam: são revistas na tela Escalas.

CREATE TABLE IF NOT EXISTS public.workweek_history (
  valid_until date PRIMARY KEY,
  weekly_minutes integer NOT NULL CHECK (weekly_minutes BETWEEN 60 AND 4200),
  saturday_minutes integer NOT NULL CHECK (saturday_minutes BETWEEN 0 AND 720),
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.workweek_history ENABLE ROW LEVEL SECURITY;
-- Todos os aprovados leem (é o que explica a meta de cada semana); ninguém grava direto:
-- mudanças passam pela função change_workweek, só da gestão.
DROP POLICY IF EXISTS "Jornadas antigas: aprovados leem" ON public.workweek_history;
CREATE POLICY "Jornadas antigas: aprovados leem" ON public.workweek_history FOR SELECT TO authenticated
  USING (public.is_approved(auth.uid()) OR public.has_role(auth.uid(), 'admin'));
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.workweek_history FROM anon, authenticated;
REVOKE ALL ON public.workweek_history FROM anon;

CREATE OR REPLACE FUNCTION public.resolve_schedule_days(p_users uuid[], p_from date, p_to date)
RETURNS TABLE (
  user_id uuid, date date, works boolean,
  entry1 text, exit1 text, entry2 text, exit2 text,
  expected_minutes integer, punches integer, source text
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH settings AS (
    SELECT weekly_minutes, saturday_minutes FROM public.app_settings WHERE id = 1
  ),
  base AS (
    SELECT p.user_id, d::date AS date, extract(dow FROM d)::integer AS weekday,
           p.work_schedule_id, p.saturday_compensation, p.tracking_start
    FROM public.profiles p
    CROSS JOIN generate_series(p_from, p_to, interval '1 day') d
    WHERE p.user_id = ANY (p_users)
  ),
  picked AS (
    SELECT b.*, o.works AS o_works, o.entry1 AS o_entry1, o.exit1 AS o_exit1, o.entry2 AS o_entry2, o.exit2 AS o_exit2,
           coalesce(w.schedule_id, b.work_schedule_id) AS schedule_id,
           CASE WHEN o.user_id IS NOT NULL THEN 'ajuste'
                WHEN w.schedule_id IS NOT NULL THEN 'semana'
                WHEN b.work_schedule_id IS NOT NULL THEN 'padrao'
                ELSE 'regra_geral' END AS source
    FROM base b
    LEFT JOIN public.schedule_overrides o ON o.user_id = b.user_id AND o.date = b.date
    LEFT JOIN public.schedule_weeks w ON w.user_id = b.user_id AND w.week_start = date_trunc('week', b.date)::date
  ),
  resolved AS (
    SELECT pk.user_id, pk.date, pk.source, pk.weekday, pk.saturday_compensation, pk.tracking_start,
           CASE pk.source WHEN 'ajuste' THEN pk.o_works ELSE sd.works END AS works,
           CASE pk.source WHEN 'ajuste' THEN pk.o_entry1 ELSE sd.entry1 END AS entry1,
           CASE pk.source WHEN 'ajuste' THEN pk.o_exit1 ELSE sd.exit1 END AS exit1,
           CASE pk.source WHEN 'ajuste' THEN pk.o_entry2 ELSE sd.entry2 END AS entry2,
           CASE pk.source WHEN 'ajuste' THEN pk.o_exit2 ELSE sd.exit2 END AS exit2
    FROM picked pk
    LEFT JOIN public.work_schedule_days sd ON sd.schedule_id = pk.schedule_id AND sd.weekday = pk.weekday
  ),
  computed AS (
  SELECT r.user_id, r.date, r.tracking_start,
    -- Regra geral (sem escala): segunda a sexta + sábado curto (se a jornada da data tiver sábado).
    CASE WHEN r.source = 'regra_geral'
      THEN r.weekday BETWEEN 1 AND 5 OR (r.weekday = 6 AND NOT r.saturday_compensation AND s.saturday_minutes > 0)
      ELSE coalesce(r.works, false) END AS works,
    r.entry1, r.exit1, r.entry2, r.exit2,
    CASE
      WHEN r.source = 'regra_geral' THEN
        CASE WHEN r.weekday BETWEEN 1 AND 5 THEN
               round(CASE WHEN r.saturday_compensation THEN s.weekly_minutes / 5.0
                          ELSE (s.weekly_minutes - s.saturday_minutes) / 5.0 END)::integer
             WHEN r.weekday = 6 AND NOT r.saturday_compensation THEN s.saturday_minutes
             ELSE 0 END
      WHEN NOT coalesce(r.works, false) THEN 0
      WHEN r.entry2 IS NULL THEN public.hhmm_to_minutes(r.exit1) - public.hhmm_to_minutes(r.entry1)
      ELSE public.hhmm_to_minutes(r.exit2) - public.hhmm_to_minutes(r.entry1)
           - (public.hhmm_to_minutes(r.entry2) - public.hhmm_to_minutes(r.exit1))
    END AS expected_minutes,
    CASE
      WHEN r.source = 'regra_geral' THEN 4  -- antes: 2 no sábado
      WHEN NOT coalesce(r.works, false) THEN 4  -- dia de folga trabalhado: libera as 4 batidas
      WHEN r.entry2 IS NULL THEN 2
      ELSE 4
    END AS punches,
    r.source
  FROM resolved r
  -- Jornada da regra geral que valia NA DATA: a guardada no histórico (mudanças de lei ou de
  -- empresa), ou a atual (app_settings) para datas depois da última mudança.
  CROSS JOIN LATERAL (
    SELECT coalesce(h.weekly_minutes, cur.weekly_minutes) AS weekly_minutes,
           coalesce(h.saturday_minutes, cur.saturday_minutes) AS saturday_minutes
    FROM settings cur
    LEFT JOIN LATERAL (
      SELECT wh.weekly_minutes, wh.saturday_minutes FROM public.workweek_history wh
      WHERE wh.valid_until >= r.date ORDER BY wh.valid_until LIMIT 1
    ) h ON true
  ) s
  )
  -- Antes do início da contagem não há jornada a cumprir nem horas a somar.
  SELECT c.user_id, c.date,
    CASE WHEN c.date < c.tracking_start THEN false ELSE c.works END,
    CASE WHEN c.date < c.tracking_start THEN NULL ELSE c.entry1 END,
    CASE WHEN c.date < c.tracking_start THEN NULL ELSE c.exit1 END,
    CASE WHEN c.date < c.tracking_start THEN NULL ELSE c.entry2 END,
    CASE WHEN c.date < c.tracking_start THEN NULL ELSE c.exit2 END,
    CASE WHEN c.date < c.tracking_start THEN 0 ELSE c.expected_minutes END,
    c.punches,
    CASE WHEN c.date < c.tracking_start THEN 'antes_do_inicio' ELSE c.source END
  FROM computed c
  ORDER BY c.user_id, c.date
$$;

-- Muda a jornada da regra geral a partir de uma data, guardando a que valia antes dela.
-- Tudo antes de p_from fica como estava; de p_from em diante vale a nova.
CREATE OR REPLACE FUNCTION public.change_workweek(p_weekly integer, p_saturday integer, p_from date, p_note text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  prev_weekly integer;
  prev_saturday integer;
BEGIN
  IF auth.uid() IS NULL OR NOT private.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Apenas a gestão muda a jornada.';
  END IF;
  IF p_from IS NULL OR p_weekly IS NULL OR p_saturday IS NULL
     OR p_weekly NOT BETWEEN 60 AND 4200 OR p_saturday NOT BETWEEN 0 AND 720 OR p_saturday > p_weekly THEN
    RAISE EXCEPTION 'Jornada inválida.';
  END IF;
  -- Jornada que valia na véspera: é ela que passa a ir até a véspera.
  SELECT coalesce(h.weekly_minutes, s.weekly_minutes), coalesce(h.saturday_minutes, s.saturday_minutes)
    INTO prev_weekly, prev_saturday
  FROM public.app_settings s
  LEFT JOIN LATERAL (
    SELECT wh.weekly_minutes, wh.saturday_minutes FROM public.workweek_history wh
    WHERE wh.valid_until >= p_from - 1 ORDER BY wh.valid_until LIMIT 1
  ) h ON true
  WHERE s.id = 1;
  -- O que estava marcado para depois da véspera é substituído pela nova jornada.
  DELETE FROM public.workweek_history WHERE valid_until >= p_from - 1;
  INSERT INTO public.workweek_history (valid_until, weekly_minutes, saturday_minutes, note)
  VALUES (p_from - 1, prev_weekly, prev_saturday, p_note);
  UPDATE public.app_settings
     SET weekly_minutes = p_weekly, saturday_minutes = p_saturday, updated_at = now()
   WHERE id = 1;
END $$;
REVOKE EXECUTE ON FUNCTION public.change_workweek(integer, integer, date, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.change_workweek(integer, integer, date, text) TO authenticated;

-- A mudança da lei: até 15/12/2026 vale a jornada de hoje; de 16/12/2026 em diante, 42h sem sábado.
-- Só roda uma vez (se já houver jornada guardada para 15/12/2026, não mexe de novo). Se alguém já
-- tinha trocado a jornada atual para 42h à mão, o passado volta para a de antes (44h, 4h no sábado).
INSERT INTO public.workweek_history (valid_until, weekly_minutes, saturday_minutes, note)
SELECT '2026-12-15',
       CASE WHEN s.weekly_minutes = 2520 AND s.saturday_minutes = 0 THEN 2640 ELSE s.weekly_minutes END,
       CASE WHEN s.weekly_minutes = 2520 AND s.saturday_minutes = 0 THEN 240 ELSE s.saturday_minutes END,
       'Antes do fim da escala 6x1 (42h semanais a partir de 16/12/2026)'
FROM public.app_settings s
WHERE s.id = 1 AND NOT EXISTS (SELECT 1 FROM public.workweek_history WHERE valid_until = '2026-12-15');
UPDATE public.app_settings SET weekly_minutes = 2520, saturday_minutes = 0, updated_at = now()
 WHERE id = 1 AND (weekly_minutes, saturday_minutes) IS DISTINCT FROM (2520, 0)
   AND NOT EXISTS (SELECT 1 FROM public.workweek_history WHERE valid_until > '2026-12-15');

-- Status do banco passa a conferir a 0028.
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
    '0028', to_regclass('public.workweek_history') IS NOT NULL
  );
END $$;
REVOKE EXECUTE ON FUNCTION public.db_status() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.db_status() TO authenticated;

NOTIFY pgrst, 'reload schema';

-- Conferência: deve vir "true".
SELECT to_regclass('public.workweek_history') IS NOT NULL
   AND exists(SELECT 1 FROM public.workweek_history WHERE valid_until = '2026-12-15')
   AND exists(SELECT 1 FROM pg_proc WHERE proname = 'change_workweek') AS "0028";
