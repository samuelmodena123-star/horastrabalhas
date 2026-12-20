-- Início da contagem das horas de cada colaborador.
--
-- Até aqui o app cobrava jornada desde o começo do período de folha, mesmo de quem
-- criou a conta no meio dele: os dias anteriores apareciam como "Sem registro" e
-- derrubavam o saldo e o ranking. Agora cada perfil tem tracking_start:
--   - padrão: a data de criação da conta (horário de Manaus);
--   - o administrador pode mudar a data por colaborador;
--   - o colaborador não consegue mudar a própria.
--
-- A regra fica em resolve_schedule_days, de onde saem a jornada do espelho, do saldo e
-- do ranking: antes do início, o dia volta sem jornada e com origem 'antes_do_inicio'.

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS tracking_start date;
UPDATE public.profiles SET tracking_start = (created_at AT TIME ZONE 'America/Manaus')::date WHERE tracking_start IS NULL;
ALTER TABLE public.profiles ALTER COLUMN tracking_start SET DEFAULT ((now() AT TIME ZONE 'America/Manaus')::date);
ALTER TABLE public.profiles ALTER COLUMN tracking_start SET NOT NULL;

-- O colaborador não muda o próprio início (igual a setor, escala e compensação).
CREATE OR REPLACE FUNCTION public.protect_profile_admin_fields()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(), 'admin') THEN
    IF TG_OP = 'INSERT' THEN
      NEW.approval_status := 'pendente';
      NEW.saturday_compensation := false;
      NEW.work_schedule_id := NULL;
      NEW.tracking_start := (now() AT TIME ZONE 'America/Manaus')::date;
    ELSE
      NEW.approval_status := OLD.approval_status;
      NEW.active := OLD.active;
      NEW.saturday_compensation := OLD.saturday_compensation;
      NEW.sector := OLD.sector;
      NEW.work_schedule_id := OLD.work_schedule_id;
      NEW.tracking_start := OLD.tracking_start;
    END IF;
  ELSIF TG_OP = 'UPDATE' AND auth.uid() IS NOT NULL AND NEW.user_id = auth.uid()
        AND (NEW.active IS DISTINCT FROM OLD.active OR NEW.approval_status IS DISTINCT FROM OLD.approval_status) THEN
    RAISE EXCEPTION 'Você não pode desativar nem mudar a aprovação da sua própria conta.';
  END IF;
  RETURN NEW;
END $$;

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
    -- Regra geral (sem escala): segunda a sexta + sábado curto, como era antes.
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
  FROM resolved r CROSS JOIN settings s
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
REVOKE EXECUTE ON FUNCTION public.resolve_schedule_days(uuid[], date, date) FROM public, anon, authenticated;


-- Ranking: dias antes do início ficam de fora (nem falta, nem hora extra).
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
