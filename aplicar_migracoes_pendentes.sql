-- PONTO FISCAL: migrações pendentes (app_role, 0009, 0011 a 0017), num arquivo só.
-- Feito para o banco no estado em que 0006, 0007 e 0010 já estão aplicadas.
-- Roda tudo numa única transação: se qualquer parte falhar, NADA é alterado.

-- ======================== 20260310173432_app_role_enum.sql ========================
-- Documenta o tipo app_role, que foi criado direto no banco e não estava em nenhuma migration.
-- Sem ele, recriar o banco do zero falhava na migration seguinte (user_roles usa app_role).
-- Idempotente: no banco atual, onde o tipo já existe, não faz nada.
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'app_role' AND n.nspname = 'public'
  ) THEN
    CREATE TYPE public.app_role AS ENUM ('admin', 'user');
  END IF;
END $$;

-- ======================== 0009_restrict_employee_day_type_and_tasks.sql ========================
-- Fecha quatro brechas em que o funcionário (não admin) conseguia, pela tela ou pela API:
--   1. lançar atestado, feriado, férias ou compensação no próprio dia, abonando a falta sozinho;
--   2. registrar um dia útil como "sábado" (sem desconto de almoço) ou vice-versa;
--   3. alterar pontos, título, responsável etc. da própria tarefa, ou marcá-la como aprovada;
--   4. ativar a compensação de sábado ou trocar o setor no próprio perfil.
-- auth.uid() nulo significa acesso do servidor (service_role / editor SQL), que segue liberado.

-- 1 e 2: o tipo do dia de um funcionário é sempre o da agenda normal.
-- Atestado, feriado, férias, compensação e feriado trabalhado ficam com o administrador.
-- Só o INSERT precisa disso: no UPDATE, guard_progressive_punches já impede o funcionário de mudar day_type.
CREATE OR REPLACE FUNCTION public.guard_employee_day_type() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin') THEN
    RETURN NEW;
  END IF;
  IF NEW.day_type IS DISTINCT FROM (CASE WHEN extract(isodow FROM NEW.date) = 6 THEN 'saturday' ELSE 'work' END) THEN
    RAISE EXCEPTION 'O tipo do dia segue a agenda (dia útil ou sábado). Atestado, feriado, férias e compensação são lançados pelo administrador.';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER guard_employee_day_type BEFORE INSERT ON public.time_records
FOR EACH ROW EXECUTE FUNCTION public.guard_employee_day_type();
REVOKE EXECUTE ON FUNCTION public.guard_employee_day_type() FROM public, anon, authenticated;

-- 3: o responsável só avança o status da própria tarefa (pendente → em andamento → concluída).
-- Aprovar e mudar qualquer outro campo é do administrador.
CREATE OR REPLACE FUNCTION public.guard_task_assignee_update() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin') THEN
    RETURN NEW;
  END IF;
  IF (NEW.id, NEW.title, NEW.description, NEW.points, NEW.assigned_to, NEW.due_date, NEW.created_by, NEW.created_at)
     IS DISTINCT FROM (OLD.id, OLD.title, OLD.description, OLD.points, OLD.assigned_to, OLD.due_date, OLD.created_by, OLD.created_at) THEN
    RAISE EXCEPTION 'Apenas o administrador altera os dados da tarefa.';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status AND NOT (
       (OLD.status = 'pendente' AND NEW.status IN ('em_andamento', 'concluida'))
    OR (OLD.status = 'em_andamento' AND NEW.status = 'concluida')
  ) THEN
    RAISE EXCEPTION 'Apenas o administrador aprova ou reabre tarefas.';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER guard_task_assignee_update BEFORE UPDATE ON public.tasks
FOR EACH ROW EXECUTE FUNCTION public.guard_task_assignee_update();
REVOKE EXECUTE ON FUNCTION public.guard_task_assignee_update() FROM public, anon, authenticated;

-- 4: o funcionário não pode mudar no próprio perfil o que é configuração do administrador.
--    saturday_compensation muda as horas esperadas no sábado; sector define quais avisos ele vê.
--    Mantém a proteção que já existia para approval_status e active.
CREATE OR REPLACE FUNCTION public.protect_profile_admin_fields()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(), 'admin') THEN
    IF TG_OP = 'INSERT' THEN
      NEW.approval_status := 'pendente';
      NEW.saturday_compensation := false;
    ELSE
      NEW.approval_status := OLD.approval_status;
      NEW.active := OLD.active;
      NEW.saturday_compensation := OLD.saturday_compensation;
      NEW.sector := OLD.sector;
    END IF;
  END IF;
  RETURN NEW;
END $$;

-- ======================== 0011_work_schedules.sql ========================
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

-- ======================== 0012_ranking_for_everyone.sql ========================
-- Ranking visível para todos os colaboradores aprovados.
--
-- Hoje cada colaborador só lê os próprios pontos (RLS), então o ranking mostrava só ele.
-- Em vez de abrir a tabela time_records, esta função devolve apenas o necessário para a nota:
-- tipo do dia, minutos trabalhados, se houve atraso e se foi justificado.
-- Os horários de cada batida e as observações de quem não é você ficam de fora.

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
    WHERE p.active AND public.is_approved(p.user_id)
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
  JOIN public.profiles p ON p.user_id = s.user_id
  LEFT JOIN public.time_records r ON r.user_id = s.user_id AND r.date = s.date
  LEFT JOIN (
    SELECT x.user_id, sum(x.points) AS points FROM public.rewards x GROUP BY x.user_id
  ) rw ON rw.user_id = s.user_id
  ORDER BY p.name, s.date;
END $$;

REVOKE EXECUTE ON FUNCTION public.ranking_period(date, date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.ranking_period(date, date) TO authenticated;

-- ======================== 0013_gestor_sector.sql ========================
-- Nova função (setor) para a gestão: Gestor(a) / Supervisor(a).
-- Fica sozinha neste arquivo porque o Postgres não deixa usar um valor novo de enum
-- na mesma transação em que ele foi criado; o uso vem na migração 0014.
ALTER TYPE public.app_sector ADD VALUE IF NOT EXISTS 'gestor';

-- ======================== 0014_gestor_admin_access.sql ========================
-- Gestor(a) / Supervisor(a) tem todos os acessos do admin.
--
-- O acesso de admin no banco vem de uma linha 'admin' em user_roles (has_role / is_admin),
-- e todas as regras de segurança (RLS) já olham para ela. Em vez de mexer em cada regra,
-- um gatilho mantém essa linha em dia conforme o perfil:
--   função 'gestor' + cadastro aprovado + acesso ativo  → ganha o papel admin;
--   deixou de cumprir isso (trocou de função, foi desativado ou recusado) → perde o papel.
-- Só um admin consegue mudar setor, aprovação e "ativo" (protect_profile_admin_fields),
-- então um funcionário não consegue se promover sozinho.

-- 1. No cadastro, ninguém escolhe ser gestor: se vier 'gestor', vira assistente.
--    A função de gestor só é dada depois, por um admin, na tela Colaboradores.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE requested text := COALESCE(NEW.raw_user_meta_data->>'sector', 'assistente_administrativo');
BEGIN
  IF requested = 'gestor' THEN requested := 'assistente_administrativo'; END IF;
  INSERT INTO public.profiles (user_id, name, sector)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'name', ''), requested::public.app_sector);
  RETURN NEW;
END $$;

-- 2. Sincroniza o papel admin com a função de gestor.
CREATE OR REPLACE FUNCTION public.sync_gestor_admin_role()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  is_gestor_now boolean := NEW.sector::text = 'gestor' AND NEW.approval_status = 'aprovado' AND NEW.active;
  was_gestor boolean := TG_OP = 'UPDATE' AND OLD.sector::text = 'gestor' AND OLD.approval_status = 'aprovado' AND OLD.active;
BEGIN
  IF is_gestor_now THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.user_id, 'admin') ON CONFLICT (user_id, role) DO NOTHING;
  ELSIF was_gestor THEN
    DELETE FROM public.user_roles WHERE user_id = NEW.user_id AND role = 'admin';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS sync_gestor_admin_role ON public.profiles;
CREATE TRIGGER sync_gestor_admin_role
  AFTER INSERT OR UPDATE OF sector, approval_status, active ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.sync_gestor_admin_role();

-- 3. Quem já estiver como gestor aprovado e ativo recebe o papel agora.
INSERT INTO public.user_roles (user_id, role)
SELECT user_id, 'admin' FROM public.profiles
WHERE sector::text = 'gestor' AND approval_status = 'aprovado' AND active
ON CONFLICT (user_id, role) DO NOTHING;

-- ======================== 0015_admin_delete_employee.sql ========================
-- Apagar colaborador (só administrador).
--
-- Por que uma função no banco e não vários DELETE no app: são várias tabelas, e algumas
-- (atestados, punições, premiações, tarefas) não estão ligadas a auth.users, então não
-- seriam apagadas em cascata. Aqui tudo acontece numa transação só: ou apaga tudo, ou nada.
--
-- Por último tenta apagar o login (auth.users), o que leva junto por cascata o perfil,
-- os registros de ponto, os papéis e as escalas. Se o banco não permitir mexer em
-- auth.users, os dados do app já foram removidos e o login fica sem perfil nem papel,
-- portanto sem acesso a nada; a função avisa isso no retorno (login_removido = false).
-- Os arquivos de atestado no Storage são removidos pelo app, que recebe a lista de caminhos.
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

  SELECT coalesce(array_agg(file_path) FILTER (WHERE file_path IS NOT NULL), '{}')
    INTO files FROM public.medical_certificates WHERE user_id = p_user_id;

  DELETE FROM public.medical_certificates WHERE user_id = p_user_id;
  DELETE FROM public.penalties WHERE user_id = p_user_id;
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

-- ======================== TRAVA DE SEGURANÇA ========================
-- A 0016 tira o acesso de admin de quem está desativado. Se não houver nenhum admin
-- ativo, o script para aqui e nada é aplicado (para ninguém ficar trancado fora).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.user_roles r JOIN public.profiles p ON p.user_id = r.user_id
    WHERE r.role = 'admin' AND p.active
  ) THEN
    RAISE EXCEPTION 'Nenhum administrador ativo encontrado. Nada foi aplicado. Ative um administrador e rode de novo.';
  END IF;
END $$;

-- ======================== 0016_security_hardening.sql ========================
-- Correções dos avisos de segurança do Lovable.
--
-- 1. Ninguém vira administrador por ser o primeiro a se cadastrar.
-- 2. Avisos: só quem está aprovado lê, e só a partir da data de início (até a validade).
-- 3. has_role / is_approved não respondem sobre outras pessoas para quem não é admin.
-- 4. Desativado perde o acesso: admin desativado deixa de ser admin; desativado não envia
--    nem lê arquivos de atestado; admin não desativa nem "desaprova" a si mesmo.
--
-- Por que existe o schema "private": as regras internas (ranking, gatilhos) precisam
-- perguntar "fulano está aprovado?" sobre outras pessoas. A API do Supabase só expõe o
-- schema public, então funções em private ficam fora do alcance do app e de visitantes.

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM public;

-- Verdade "crua", sem restrição de quem pergunta. Admin só vale com acesso ativo.
CREATE OR REPLACE FUNCTION private.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
     AND (_role <> 'admin' OR NOT EXISTS (
           SELECT 1 FROM public.profiles WHERE user_id = _user_id AND active = false))
$$;

CREATE OR REPLACE FUNCTION private.is_approved(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT private.has_role(_user_id, 'admin') OR EXISTS (
    SELECT 1 FROM public.profiles WHERE user_id = _user_id AND approval_status = 'aprovado' AND active)
$$;

-- Quem pode perguntar sobre _user_id: o próprio, um admin, ou o próprio banco (sem usuário logado).
CREATE OR REPLACE FUNCTION private.may_ask_about(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IS NULL OR _user_id = auth.uid() OR private.has_role(auth.uid(), 'admin')
$$;

-- Versões públicas: mesmas assinaturas, então todas as regras (RLS) continuam funcionando.
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT private.may_ask_about(_user_id) AND private.has_role(_user_id, _role)
$$;

CREATE OR REPLACE FUNCTION public.is_approved(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT private.may_ask_about(_user_id) AND private.is_approved(_user_id)
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IS NOT NULL AND private.has_role(auth.uid(), 'admin')
$$;

-- Visitante sem login não chama essas funções (sem login, auth.uid() é nulo e a regra
-- "o próprio banco" deixaria passar). Nenhuma regra avaliada para visitantes as usa.
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.is_approved(uuid) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.is_admin() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_approved(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA private FROM public, anon, authenticated;

-- 1. Cadastro novo é sempre usuário comum. Admins são definidos por outro admin
--    (ou pela função de gestor).
CREATE OR REPLACE FUNCTION public.handle_new_user_role()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'user') ON CONFLICT (user_id, role) DO NOTHING;
  RETURN NEW;
END $$;

-- 2. Avisos.
DROP POLICY IF EXISTS "Autenticados veem avisos direcionados a eles" ON public.announcements;
CREATE POLICY "Autenticados veem avisos direcionados a eles" ON public.announcements
FOR SELECT TO authenticated USING (
  public.has_role(auth.uid(), 'admin') OR (
    public.is_approved(auth.uid())
    AND starts_at <= (now() AT TIME ZONE 'America/Manaus')::date
    AND (expires_at IS NULL OR expires_at >= (now() AT TIME ZONE 'America/Manaus')::date)
    AND (
      audience = 'todos'
      OR (audience = 'pessoa' AND target_user = auth.uid())
      OR (audience = 'setor' AND target_sector IN (SELECT p.sector FROM public.profiles p WHERE p.user_id = auth.uid()))
    )
  )
);

-- 4. Atestados: precisa estar aprovado e ativo para enviar e ler os próprios.
DROP POLICY IF EXISTS "Atestados: enviar na propria pasta" ON storage.objects;
CREATE POLICY "Atestados: enviar na propria pasta" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'atestados' AND (
  ((storage.foldername(name))[1] = auth.uid()::text AND public.is_approved(auth.uid()))
  OR public.has_role(auth.uid(), 'admin')));

DROP POLICY IF EXISTS "Atestados: ver propria pasta" ON storage.objects;
CREATE POLICY "Atestados: ver propria pasta" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'atestados' AND (
  ((storage.foldername(name))[1] = auth.uid()::text AND public.is_approved(auth.uid()))
  OR public.has_role(auth.uid(), 'admin')));

DROP POLICY IF EXISTS "Ver atestados" ON public.medical_certificates;
CREATE POLICY "Ver atestados" ON public.medical_certificates FOR SELECT TO authenticated
USING ((user_id = auth.uid() AND public.is_approved(auth.uid())) OR public.has_role(auth.uid(), 'admin'));

-- 4. O admin não desativa nem muda a aprovação da própria conta (evita se trancar fora
--    e "aprovar a si mesmo"). O resto da proteção do perfil continua igual à 0011.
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
  ELSIF TG_OP = 'UPDATE' AND auth.uid() IS NOT NULL AND NEW.user_id = auth.uid()
        AND (NEW.active IS DISTINCT FROM OLD.active OR NEW.approval_status IS DISTINCT FROM OLD.approval_status) THEN
    RAISE EXCEPTION 'Você não pode desativar nem mudar a aprovação da sua própria conta.';
  END IF;
  RETURN NEW;
END $$;

-- 3. O ranking pergunta sobre colegas, então usa a verificação interna.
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
  JOIN public.profiles p ON p.user_id = s.user_id
  LEFT JOIN public.time_records r ON r.user_id = s.user_id AND r.date = s.date
  LEFT JOIN (
    SELECT x.user_id, sum(x.points) AS points FROM public.rewards x GROUP BY x.user_id
  ) rw ON rw.user_id = s.user_id
  ORDER BY p.name, s.date;
END $$;

REVOKE EXECUTE ON FUNCTION public.ranking_period(date, date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.ranking_period(date, date) TO authenticated;

-- ======================== 0017_saturday_four_punches.sql ========================
-- Sábado com 4 batidas também na regra geral (escala 5x2 aprovada).
--
-- Até aqui, quem não tinha escala cadastrada registrava só 2 batidas no sábado
-- (entrada e saída). Quem segue um modelo de escala já tinha 4 batidas no sábado
-- trabalhado (Opção 2, plantão). Agora a regra geral também pede 4 batidas:
-- Entrada 1 → Saída 1 (intervalo) → Entrada 2 → Saída 2.
--
-- Só muda a linha marcada abaixo; o resto da função é igual ao da migração 0011.
-- O gatilho das batidas (guard_progressive_punches) já lê o número de batidas
-- desta função, então não precisa ser alterado.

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
      WHEN r.source = 'regra_geral' THEN 4  -- antes: 2 no sábado
      WHEN NOT coalesce(r.works, false) THEN 4  -- dia de folga trabalhado: libera as 4 batidas
      WHEN r.entry2 IS NULL THEN 2
      ELSE 4
    END,
    r.source
  FROM resolved r CROSS JOIN settings s
  ORDER BY r.user_id, r.date
$$;
REVOKE EXECUTE ON FUNCTION public.resolve_schedule_days(uuid[], date, date) FROM public, anon, authenticated;

-- ======================== FIM ========================
-- Faz o app enxergar as funções novas na hora.
NOTIFY pgrst, 'reload schema';
