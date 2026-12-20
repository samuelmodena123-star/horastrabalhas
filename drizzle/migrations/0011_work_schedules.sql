-- Escalas de trabalho.
--
-- Como a jornada de um colaborador num dia é decidida (do mais específico ao mais geral):
--   1. schedule_overrides  ajuste de um dia (folga extra, troca, horário diferente);
--   2. schedule_weeks      escala da semana (ex.: plantão de sábado → "Opção 2" naquela semana);
--   3. profiles.work_schedule_id  escala padrão do colaborador;
--   4. regra antiga (app_settings.weekly_minutes / saturday_minutes), para quem não tem escala.
-- Tudo isso é resolvido num lugar só: a função schedule_days. O app usa o resultado dela
-- para saldo, espelho, ranking e relatórios, e o trigger de batidas usa para saber quantas
-- batidas o dia tem (o sábado de plantão tem 4, com almoço).

-- Horário no formato HH:MM, como já é usado em time_records.
CREATE OR REPLACE FUNCTION public.hhmm_to_minutes(v text) RETURNS integer
LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN v ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
    THEN split_part(v, ':', 1)::integer * 60 + split_part(v, ':', 2)::integer END
$$;

-- Modelos de escala ---------------------------------------------------------------
CREATE TABLE public.work_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 80),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Um registro por dia da semana (0 = domingo ... 6 = sábado).
-- Dia de trabalho com almoço: as 4 horas. Sem almoço: só entry1 e exit1.
CREATE TABLE public.work_schedule_days (
  schedule_id uuid NOT NULL REFERENCES public.work_schedules(id) ON DELETE CASCADE,
  weekday smallint NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  works boolean NOT NULL DEFAULT false,
  entry1 text, exit1 text, entry2 text, exit2 text,
  PRIMARY KEY (schedule_id, weekday),
  CONSTRAINT work_schedule_days_times CHECK (
    (NOT works AND entry1 IS NULL AND exit1 IS NULL AND entry2 IS NULL AND exit2 IS NULL)
    OR (works
        AND public.hhmm_to_minutes(entry1) IS NOT NULL AND public.hhmm_to_minutes(exit1) > public.hhmm_to_minutes(entry1)
        AND ((entry2 IS NULL AND exit2 IS NULL)
             OR (public.hhmm_to_minutes(entry2) >= public.hhmm_to_minutes(exit1)
                 AND public.hhmm_to_minutes(exit2) > public.hhmm_to_minutes(entry2))))
  )
);

-- Escala de uma semana específica (week_start é sempre a segunda-feira).
CREATE TABLE public.schedule_weeks (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  week_start date NOT NULL CHECK (extract(isodow FROM week_start) = 1),
  schedule_id uuid NOT NULL REFERENCES public.work_schedules(id) ON DELETE CASCADE,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, week_start)
);

-- Ajuste de um dia.
CREATE TABLE public.schedule_overrides (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  date date NOT NULL,
  works boolean NOT NULL,
  entry1 text, exit1 text, entry2 text, exit2 text,
  note text CHECK (note IS NULL OR length(note) <= 200),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, date),
  CONSTRAINT schedule_overrides_times CHECK (
    (NOT works AND entry1 IS NULL AND exit1 IS NULL AND entry2 IS NULL AND exit2 IS NULL)
    OR (works
        AND public.hhmm_to_minutes(entry1) IS NOT NULL AND public.hhmm_to_minutes(exit1) > public.hhmm_to_minutes(entry1)
        AND ((entry2 IS NULL AND exit2 IS NULL)
             OR (public.hhmm_to_minutes(entry2) >= public.hhmm_to_minutes(exit1)
                 AND public.hhmm_to_minutes(exit2) > public.hhmm_to_minutes(entry2))))
  )
);

CREATE INDEX schedule_overrides_date_idx ON public.schedule_overrides (date);
CREATE INDEX schedule_weeks_week_idx ON public.schedule_weeks (week_start);

ALTER TABLE public.profiles ADD COLUMN work_schedule_id uuid REFERENCES public.work_schedules(id) ON DELETE SET NULL;
ALTER TABLE public.app_settings ADD COLUMN saturday_shift_schedule_id uuid REFERENCES public.work_schedules(id) ON DELETE SET NULL;

CREATE TRIGGER update_work_schedules_updated_at BEFORE UPDATE ON public.work_schedules
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Permissões: todos os aprovados leem os modelos; cada um lê a própria escala; só o admin escreve.
GRANT SELECT, INSERT, UPDATE, DELETE ON public.work_schedules, public.work_schedule_days, public.schedule_weeks, public.schedule_overrides TO authenticated;
GRANT ALL ON public.work_schedules, public.work_schedule_days, public.schedule_weeks, public.schedule_overrides TO service_role;
ALTER TABLE public.work_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.work_schedule_days ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.schedule_weeks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.schedule_overrides ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Aprovados leem modelos de escala" ON public.work_schedules FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));
CREATE POLICY "Admin gerencia modelos de escala" ON public.work_schedules FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Aprovados leem dias dos modelos" ON public.work_schedule_days FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));
CREATE POLICY "Admin gerencia dias dos modelos" ON public.work_schedule_days FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Ver propria escala semanal" ON public.schedule_weeks FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admin gerencia escala semanal" ON public.schedule_weeks FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Ver proprios ajustes de escala" ON public.schedule_overrides FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admin gerencia ajustes de escala" ON public.schedule_overrides FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- Modelos iniciais (os dois da escala do setor). O admin pode editar ou criar outros.
DO $$
DECLARE op1 uuid; op2 uuid;
BEGIN
  INSERT INTO public.work_schedules (name) VALUES ('Opção 1 · Segunda a sexta') RETURNING id INTO op1;
  INSERT INTO public.work_schedules (name) VALUES ('Opção 2 · Terça a sábado (folga na segunda)') RETURNING id INTO op2;
  INSERT INTO public.work_schedule_days (schedule_id, weekday, works, entry1, exit1, entry2, exit2)
  SELECT op1, d, d BETWEEN 1 AND 5,
         CASE WHEN d BETWEEN 1 AND 5 THEN '08:00' END, CASE WHEN d BETWEEN 1 AND 5 THEN '12:00' END,
         CASE WHEN d BETWEEN 1 AND 5 THEN '13:36' END, CASE WHEN d BETWEEN 1 AND 5 THEN '18:00' END
  FROM generate_series(0, 6) d;
  INSERT INTO public.work_schedule_days (schedule_id, weekday, works, entry1, exit1, entry2, exit2)
  SELECT op2, d, d BETWEEN 2 AND 6,
         CASE WHEN d BETWEEN 2 AND 6 THEN '08:00' END, CASE WHEN d BETWEEN 2 AND 6 THEN '12:00' END,
         CASE WHEN d BETWEEN 2 AND 6 THEN '13:36' END, CASE WHEN d BETWEEN 2 AND 6 THEN '18:00' END
  FROM generate_series(0, 6) d;
  UPDATE public.app_settings SET saturday_shift_schedule_id = op2 WHERE id = 1;
END $$;

-- Resolução da escala -------------------------------------------------------------
-- Uso interno (sem checagem de permissão): não fica exposto para o app.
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
           p.work_schedule_id, p.saturday_compensation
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
    SELECT pk.user_id, pk.date, pk.source, pk.weekday, pk.saturday_compensation,
           CASE pk.source WHEN 'ajuste' THEN pk.o_works ELSE sd.works END AS works,
           CASE pk.source WHEN 'ajuste' THEN pk.o_entry1 ELSE sd.entry1 END AS entry1,
           CASE pk.source WHEN 'ajuste' THEN pk.o_exit1 ELSE sd.exit1 END AS exit1,
           CASE pk.source WHEN 'ajuste' THEN pk.o_entry2 ELSE sd.entry2 END AS entry2,
           CASE pk.source WHEN 'ajuste' THEN pk.o_exit2 ELSE sd.exit2 END AS exit2
    FROM picked pk
    LEFT JOIN public.work_schedule_days sd ON sd.schedule_id = pk.schedule_id AND sd.weekday = pk.weekday
  )
  SELECT r.user_id, r.date,
    -- Regra geral (sem escala): segunda a sexta + sábado curto, como era antes.
    CASE WHEN r.source = 'regra_geral'
      THEN r.weekday BETWEEN 1 AND 5 OR (r.weekday = 6 AND NOT r.saturday_compensation AND s.saturday_minutes > 0)
      ELSE coalesce(r.works, false) END,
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
    END,
    CASE
      WHEN r.source = 'regra_geral' THEN CASE WHEN r.weekday = 6 THEN 2 ELSE 4 END
      WHEN NOT coalesce(r.works, false) THEN 4  -- dia de folga trabalhado: libera as 4 batidas
      WHEN r.entry2 IS NULL THEN 2
      ELSE 4
    END,
    r.source
  FROM resolved r CROSS JOIN settings s
  ORDER BY r.user_id, r.date
$$;
REVOKE EXECUTE ON FUNCTION public.resolve_schedule_days(uuid[], date, date) FROM public, anon, authenticated;

-- Para o app. Sem p_user: o admin recebe todos os colaboradores ativos; os demais, só a si mesmos.
-- Com p_user: só a própria pessoa ou o admin.
CREATE OR REPLACE FUNCTION public.schedule_days(p_from date, p_to date, p_user uuid DEFAULT NULL)
RETURNS TABLE (
  user_id uuid, date date, works boolean,
  entry1 text, exit1 text, entry2 text, exit2 text,
  expected_minutes integer, punches integer, source text
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  caller uuid := auth.uid();
  admin_user boolean := public.has_role(auth.uid(), 'admin');
  users uuid[];
BEGIN
  IF caller IS NULL OR NOT public.is_approved(caller) THEN RAISE EXCEPTION 'Acesso não autorizado.'; END IF;
  IF p_from IS NULL OR p_to IS NULL OR p_to < p_from OR p_to - p_from > 400 THEN
    RAISE EXCEPTION 'Período inválido (máximo de 400 dias).';
  END IF;
  IF p_user IS NOT NULL AND p_user <> caller AND NOT admin_user THEN
    RAISE EXCEPTION 'Você só pode ver a própria escala.';
  END IF;
  users := CASE
    WHEN p_user IS NOT NULL THEN ARRAY[p_user]
    WHEN admin_user THEN ARRAY(SELECT p.user_id FROM public.profiles p WHERE p.active)
    ELSE ARRAY[caller] END;
  RETURN QUERY SELECT * FROM public.resolve_schedule_days(users, p_from, p_to);
END $$;
REVOKE EXECUTE ON FUNCTION public.schedule_days(date, date, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.schedule_days(date, date, uuid) TO authenticated;

-- Perfil: a escala padrão é configuração do admin, como o setor.
CREATE OR REPLACE FUNCTION public.protect_profile_admin_fields()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(), 'admin') THEN
    IF TG_OP = 'INSERT' THEN
      NEW.approval_status := 'pendente';
      NEW.saturday_compensation := false;
      NEW.work_schedule_id := NULL;
    ELSE
      NEW.approval_status := OLD.approval_status;
      NEW.active := OLD.active;
      NEW.saturday_compensation := OLD.saturday_compensation;
      NEW.sector := OLD.sector;
      NEW.work_schedule_id := OLD.work_schedule_id;
    END IF;
  END IF;
  RETURN NEW;
END $$;

-- Batidas: o número de batidas do dia passa a vir da escala (sábado de plantão = 4),
-- e o total desconta o almoço sempre que houver 4 batidas, inclusive no sábado.
CREATE OR REPLACE FUNCTION public.guard_progressive_punches() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  admin_user boolean := public.has_role(auth.uid(), 'admin');
  fields text[] := ARRAY['entry1','exit1','entry2','exit2'];
  f text; v text; previous_value text; previous_min integer := -1; minute_value integer;
  tolerance integer; added integer := 0; limit_count integer; seen_empty boolean := false;
  stamps jsonb := '{}'::jsonb; old_json jsonb; new_json jsonb;
  presence integer; break_minutes integer; scheduled_punches integer;
BEGIN
  SELECT punch_edit_tolerance_minutes INTO tolerance FROM public.app_settings WHERE id=1;
  IF TG_OP='UPDATE' THEN stamps:=OLD.punch_recorded_at; old_json:=to_jsonb(OLD); END IF;
  new_json:=to_jsonb(NEW);
  IF NOT coalesce(admin_user,false) THEN
    IF NEW.user_id IS DISTINCT FROM auth.uid() OR NOT public.is_approved(auth.uid()) OR NEW.date IS DISTINCT FROM (now() AT TIME ZONE 'America/Manaus')::date THEN
      RAISE EXCEPTION 'Você só pode registrar batidas do próprio dia.';
    END IF;
    IF TG_OP='UPDATE' AND (NEW.id IS DISTINCT FROM OLD.id OR NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.date IS DISTINCT FROM OLD.date OR NEW.day_type IS DISTINCT FROM OLD.day_type OR NEW.observation IS DISTINCT FROM OLD.observation OR NEW.justification IS DISTINCT FROM OLD.justification OR NEW.created_at IS DISTINCT FROM OLD.created_at) THEN
      RAISE EXCEPTION 'Apenas administradores alteram os dados do registro.';
    END IF;
    IF TG_OP='INSERT' AND NEW.justification IS NOT NULL THEN RAISE EXCEPTION 'Apenas administradores justificam registros.'; END IF;
  END IF;
  SELECT s.punches INTO scheduled_punches FROM public.resolve_schedule_days(ARRAY[NEW.user_id], NEW.date, NEW.date) s;
  limit_count:=CASE WHEN NEW.day_type IN ('work','saturday','holiday_work') THEN coalesce(scheduled_punches, 4) ELSE 0 END;
  FOR i IN 1..4 LOOP
    f:=fields[i]; v:=nullif(new_json->>f,''); previous_value:=CASE WHEN TG_OP='UPDATE' THEN nullif(old_json->>f,'') ELSE NULL END;
    IF NOT coalesce(admin_user,false) THEN
      IF v IS NOT NULL THEN
        IF i>limit_count OR v !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' OR seen_empty THEN RAISE EXCEPTION 'Preencha as batidas em ordem, com horários válidos.'; END IF;
        minute_value:=split_part(v,':',1)::integer*60+split_part(v,':',2)::integer;
        IF minute_value<previous_min THEN RAISE EXCEPTION 'Os horários devem estar em ordem cronológica.'; END IF;
        previous_min:=minute_value;
      ELSE seen_empty:=true; END IF;
      IF previous_value IS NOT NULL AND v IS DISTINCT FROM previous_value THEN
        IF v IS NULL OR tolerance IS NULL OR tolerance=0 OR NOT (stamps ? f) OR now() >= (stamps->>f)::timestamptz + make_interval(mins=>tolerance) THEN
          RAISE EXCEPTION 'Prazo de correção encerrado. Solicite ao administrador.';
        END IF;
      END IF;
    END IF;
    IF previous_value IS NULL AND v IS NOT NULL THEN added:=added+1; stamps:=jsonb_set(stamps,ARRAY[f],to_jsonb(now())); END IF;
  END LOOP;
  IF NOT coalesce(admin_user,false) THEN
    IF added>1 OR (TG_OP='INSERT' AND limit_count>0 AND added<>1) THEN RAISE EXCEPTION 'Registre uma batida por vez.'; END IF;
  END IF;
  NEW.punch_recorded_at:=stamps;
  NEW.total_minutes:=0;
  IF NEW.day_type IN ('work','saturday','holiday_work') AND nullif(NEW.entry1,'') IS NOT NULL AND nullif(NEW.exit1,'') IS NOT NULL THEN
    NEW.total_minutes:=greatest(0,public.hhmm_to_minutes(NEW.exit1)-public.hhmm_to_minutes(NEW.entry1));
    IF nullif(NEW.entry2,'') IS NOT NULL AND nullif(NEW.exit2,'') IS NOT NULL THEN
      presence:=public.hhmm_to_minutes(NEW.exit2)-public.hhmm_to_minutes(NEW.entry1);
      break_minutes:=public.hhmm_to_minutes(NEW.entry2)-public.hhmm_to_minutes(NEW.exit1);
      NEW.total_minutes:=greatest(0,presence-greatest(60,break_minutes));
    END IF;
  END IF;
  NEW.updated_at:=now();
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.guard_progressive_punches() FROM public, anon, authenticated;
