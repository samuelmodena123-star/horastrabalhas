-- PONTO FISCAL: migrações 0018 a 0022 num arquivo só, para colar no SQL editor do Lovable Cloud.
-- Pré-requisito: as migrações até 0017 já aplicadas (o script anterior, aplicar_migracoes_pendentes.sql).
-- O SQL editor roda tudo numa única transação: se qualquer parte falhar, NADA é alterado.
-- Pode rodar de novo sem estragar nada (cada parte confere se já existe).
--
--   0018  início da contagem das horas (padrão: criação da conta; o admin ajusta)
--   0019  banco de horas: saldo inicial e função hour_bank
--   0020  espelho do RH importado (tabela rh_mirrors)
--   0021  histórico de alterações do ponto
--   0022  pedidos de ajuste do ponto

-- ======================== conferência antes de começar ========================
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'private')
     OR to_regprocedure('public.admin_delete_employee(uuid)') IS NULL
     OR to_regprocedure('public.resolve_schedule_days(uuid[], date, date)') IS NULL THEN
    RAISE EXCEPTION 'Faltam migrações anteriores (até a 0017). Rode antes o aplicar_migracoes_pendentes.sql.';
  END IF;
END $$;

-- ======================== 0018_tracking_start.sql ========================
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

-- ======================== 0019_hour_bank.sql ========================
-- Banco de horas, no formato do espelho do RH: saldo anterior + saldo do mês = saldo atual.
--
-- O saldo de cada dia é o mesmo do espelho do app: horas trabalhadas − jornada prevista.
-- Dias de atestado, feriado e férias não cobram jornada; dia de "Compensação" cobra
-- a jornada sem horas trabalhadas, ou seja, consome o banco (é a "hora compensada" do RH).
-- Conta a partir do início da contagem (0018). bank_opening_minutes é um saldo inicial
-- opcional, definido pelo admin, para alinhar com o banco que o RH já tinha antes.

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS bank_opening_minutes integer NOT NULL DEFAULT 0;

-- O colaborador não muda o próprio saldo inicial.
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
    ELSE
      NEW.approval_status := OLD.approval_status;
      NEW.active := OLD.active;
      NEW.saturday_compensation := OLD.saturday_compensation;
      NEW.sector := OLD.sector;
      NEW.work_schedule_id := OLD.work_schedule_id;
      NEW.tracking_start := OLD.tracking_start;
      NEW.bank_opening_minutes := OLD.bank_opening_minutes;
    END IF;
  ELSIF TG_OP = 'UPDATE' AND auth.uid() IS NOT NULL AND NEW.user_id = auth.uid()
        AND (NEW.active IS DISTINCT FROM OLD.active OR NEW.approval_status IS DISTINCT FROM OLD.approval_status) THEN
    RAISE EXCEPTION 'Você não pode desativar nem mudar a aprovação da sua própria conta.';
  END IF;
  RETURN NEW;
END $$;

-- Saldo do banco de horas do colaborador até p_until (inclusive), em minutos.
CREATE OR REPLACE FUNCTION public.hour_bank(p_user_id uuid, p_until date)
RETURNS integer LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  caller uuid := auth.uid();
  opening integer;
  first_day date;
  last_day date;
  total integer;
BEGIN
  IF caller IS NULL OR NOT private.is_approved(caller) THEN RAISE EXCEPTION 'Acesso não autorizado.'; END IF;
  IF p_user_id <> caller AND NOT private.has_role(caller, 'admin') THEN
    RAISE EXCEPTION 'Você só pode ver o próprio banco de horas.';
  END IF;
  SELECT bank_opening_minutes, tracking_start INTO opening, first_day FROM public.profiles WHERE user_id = p_user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Colaborador não encontrado.'; END IF;
  -- Dias futuros ainda não contam (igual ao espelho).
  last_day := least(p_until, (now() AT TIME ZONE 'America/Manaus')::date);
  IF last_day < first_day THEN RETURN opening; END IF;

  SELECT coalesce(sum(
           coalesce(r.total_minutes, 0)
           - CASE WHEN r.id IS NULL OR r.day_type IN ('work', 'saturday', 'compensation') THEN s.expected_minutes ELSE 0 END
         ), 0)::integer
    INTO total
    FROM public.resolve_schedule_days(ARRAY[p_user_id], first_day, last_day) s
    LEFT JOIN public.time_records r ON r.user_id = s.user_id AND r.date = s.date
   WHERE s.source <> 'antes_do_inicio';
  RETURN opening + total;
END $$;
REVOKE EXECUTE ON FUNCTION public.hour_bank(uuid, date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.hour_bank(uuid, date) TO authenticated;

-- ======================== 0020_rh_mirrors.sql ========================
-- 0020: espelho de ponto do RH importado pelo colaborador (lido de uma foto por IA e revisado
-- por ele), para conferir dia a dia com o que o app calculou.
-- A foto NÃO fica guardada: só os números que a pessoa revisou e salvou.
CREATE TABLE IF NOT EXISTS public.rh_mirrors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  period_start date NOT NULL,
  period_end date NOT NULL,
  -- Banco de horas como o RH informa (minutos; negativo = devendo). Nulo = não aparece no espelho.
  opening_balance_minutes integer,
  closing_balance_minutes integer,
  compensated_minutes integer,
  normal_minutes integer,
  overtime_minutes integer,
  -- Dias: [{ "date": "2026-07-06", "punches": ["08:00","12:00","13:00","17:00"], "worked_minutes": 480, "note": "" }]
  days jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(days) = 'array'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (period_end >= period_start),
  UNIQUE (user_id, period_start)
);

DROP TRIGGER IF EXISTS update_rh_mirrors_updated_at ON public.rh_mirrors;
CREATE TRIGGER update_rh_mirrors_updated_at BEFORE UPDATE ON public.rh_mirrors
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.rh_mirrors ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Colaborador gerencia o próprio espelho do RH" ON public.rh_mirrors;
CREATE POLICY "Colaborador gerencia o próprio espelho do RH" ON public.rh_mirrors FOR ALL TO authenticated
  USING (user_id = auth.uid() AND public.is_approved(auth.uid()))
  WITH CHECK (user_id = auth.uid() AND public.is_approved(auth.uid()));

DROP POLICY IF EXISTS "Admin lê espelhos do RH" ON public.rh_mirrors;
CREATE POLICY "Admin lê espelhos do RH" ON public.rh_mirrors FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

REVOKE ALL ON public.rh_mirrors FROM anon;

-- ======================== 0021_time_record_history.sql ========================
-- 0021: histórico de alterações do ponto. Cada criação, alteração ou exclusão de um registro
-- grava quem fez, quando, e os campos antes/depois. Ninguém edita o histórico pelo app:
-- só o gatilho escreve nele, e cada um lê só o do próprio ponto (admin lê todos).
CREATE TABLE IF NOT EXISTS public.time_record_history (
  id bigserial PRIMARY KEY,
  record_id uuid NOT NULL,
  user_id uuid NOT NULL,
  date date NOT NULL,
  action text NOT NULL CHECK (action IN ('criado', 'alterado', 'apagado')),
  changed_by uuid,
  changed_at timestamptz NOT NULL DEFAULT now(),
  -- Só os campos que mudaram (em 'alterado'), ou o registro todo (criado/apagado).
  old_values jsonb,
  new_values jsonb
);
CREATE INDEX IF NOT EXISTS time_record_history_user_date ON public.time_record_history (user_id, date);

CREATE OR REPLACE FUNCTION public.log_time_record_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  tracked text[] := ARRAY['day_type', 'entry1', 'exit1', 'entry2', 'exit2', 'total_minutes', 'observation', 'justification'];
  old_j jsonb;
  new_j jsonb;
  before_j jsonb := '{}'::jsonb;
  after_j jsonb := '{}'::jsonb;
  k text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    new_j := to_jsonb(NEW);
    SELECT jsonb_object_agg(f, new_j -> f) INTO after_j FROM unnest(tracked) f;
    INSERT INTO public.time_record_history (record_id, user_id, date, action, changed_by, new_values)
    VALUES (NEW.id, NEW.user_id, NEW.date, 'criado', auth.uid(), after_j);
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    old_j := to_jsonb(OLD);
    SELECT jsonb_object_agg(f, old_j -> f) INTO before_j FROM unnest(tracked) f;
    INSERT INTO public.time_record_history (record_id, user_id, date, action, changed_by, old_values)
    VALUES (OLD.id, OLD.user_id, OLD.date, 'apagado', auth.uid(), before_j);
    RETURN OLD;
  END IF;
  old_j := to_jsonb(OLD);
  new_j := to_jsonb(NEW);
  FOREACH k IN ARRAY tracked LOOP
    IF old_j -> k IS DISTINCT FROM new_j -> k THEN
      before_j := before_j || jsonb_build_object(k, old_j -> k);
      after_j := after_j || jsonb_build_object(k, new_j -> k);
    END IF;
  END LOOP;
  -- Só registra quando algo que aparece no ponto mudou (não a hora interna da batida).
  IF after_j <> '{}'::jsonb THEN
    INSERT INTO public.time_record_history (record_id, user_id, date, action, changed_by, old_values, new_values)
    VALUES (NEW.id, NEW.user_id, NEW.date, 'alterado', auth.uid(), before_j, after_j);
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.log_time_record_change() FROM public, anon, authenticated;

DROP TRIGGER IF EXISTS log_time_record_change ON public.time_records;
CREATE TRIGGER log_time_record_change AFTER INSERT OR UPDATE OR DELETE ON public.time_records
FOR EACH ROW EXECUTE FUNCTION public.log_time_record_change();

ALTER TABLE public.time_record_history ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Cada um lê o histórico do próprio ponto" ON public.time_record_history;
CREATE POLICY "Cada um lê o histórico do próprio ponto" ON public.time_record_history FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.time_record_history FROM anon, authenticated;
REVOKE ALL ON public.time_record_history FROM anon;

-- Ao excluir um colaborador (admin_delete_employee apaga o perfil por último), some também
-- tudo o que é dele e não tem chave estrangeira: histórico do ponto e espelhos do RH.
CREATE OR REPLACE FUNCTION public.cleanup_deleted_profile()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  DELETE FROM public.time_record_history WHERE user_id = OLD.user_id;
  DELETE FROM public.rh_mirrors WHERE user_id = OLD.user_id;
  RETURN OLD;
END $$;
REVOKE EXECUTE ON FUNCTION public.cleanup_deleted_profile() FROM public, anon, authenticated;
DROP TRIGGER IF EXISTS cleanup_deleted_profile ON public.profiles;
CREATE TRIGGER cleanup_deleted_profile AFTER DELETE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.cleanup_deleted_profile();

-- ======================== 0022_adjustment_requests.sql ========================
-- 0022: pedido de ajuste do ponto. O colaborador não altera dias passados; em vez disso pede
-- a correção com um motivo, e a gestão aprova (o ponto é corrigido na hora, e o histórico
-- da 0021 registra quem aprovou) ou recusa com uma resposta.
CREATE TABLE IF NOT EXISTS public.adjustment_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  date date NOT NULL,
  entry1 text, exit1 text, entry2 text, exit2 text,
  reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 3 AND 500),
  status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'aprovado', 'recusado')),
  review_note text CHECK (review_note IS NULL OR length(review_note) <= 500),
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (entry1 IS NULL OR entry1 ~ '^([01]\d|2[0-3]):[0-5]\d$'),
  CHECK (exit1 IS NULL OR exit1 ~ '^([01]\d|2[0-3]):[0-5]\d$'),
  CHECK (entry2 IS NULL OR entry2 ~ '^([01]\d|2[0-3]):[0-5]\d$'),
  CHECK (exit2 IS NULL OR exit2 ~ '^([01]\d|2[0-3]):[0-5]\d$')
);
-- Um pedido aberto por dia: para mudar, a pessoa cancela e pede de novo.
CREATE UNIQUE INDEX IF NOT EXISTS adjustment_requests_one_open ON public.adjustment_requests (user_id, date) WHERE status = 'pendente';

ALTER TABLE public.adjustment_requests ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Colaborador vê os próprios pedidos" ON public.adjustment_requests;
CREATE POLICY "Colaborador vê os próprios pedidos" ON public.adjustment_requests FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "Colaborador pede ajuste de dia passado" ON public.adjustment_requests;
CREATE POLICY "Colaborador pede ajuste de dia passado" ON public.adjustment_requests FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid() AND public.is_approved(auth.uid())
    AND status = 'pendente' AND reviewed_by IS NULL AND reviewed_at IS NULL AND review_note IS NULL
    AND date <= (now() AT TIME ZONE 'America/Manaus')::date
  );
DROP POLICY IF EXISTS "Colaborador cancela pedido pendente" ON public.adjustment_requests;
CREATE POLICY "Colaborador cancela pedido pendente" ON public.adjustment_requests FOR DELETE TO authenticated
  USING (user_id = auth.uid() AND status = 'pendente');
-- Ninguém faz UPDATE direto: a resposta passa pela função abaixo.
REVOKE UPDATE, TRUNCATE ON public.adjustment_requests FROM anon, authenticated;
REVOKE ALL ON public.adjustment_requests FROM anon;

CREATE OR REPLACE FUNCTION public.review_adjustment(p_request_id uuid, p_approve boolean, p_note text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  caller uuid := auth.uid();
  req public.adjustment_requests%ROWTYPE;
  pairs integer;
BEGIN
  IF caller IS NULL OR NOT private.has_role(caller, 'admin') THEN
    RAISE EXCEPTION 'Apenas a gestão responde pedidos de ajuste.';
  END IF;
  SELECT * INTO req FROM public.adjustment_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Pedido não encontrado.'; END IF;
  IF req.status <> 'pendente' THEN RAISE EXCEPTION 'Este pedido já foi respondido.'; END IF;

  IF p_approve THEN
    -- Minutos trabalhados pelos pares entrada/saída (igual ao app).
    pairs := coalesce(CASE WHEN req.entry1 IS NOT NULL AND req.exit1 IS NOT NULL
               THEN ((extract(epoch FROM req.exit1::time - req.entry1::time) / 60)::integer + 1440) % 1440 END, 0)
           + coalesce(CASE WHEN req.entry2 IS NOT NULL AND req.exit2 IS NOT NULL
               THEN ((extract(epoch FROM req.exit2::time - req.entry2::time) / 60)::integer + 1440) % 1440 END, 0);
    -- Corrige o dia como admin: as regras de batida (trigger) continuam valendo.
    INSERT INTO public.time_records (user_id, date, day_type, entry1, exit1, entry2, exit2, total_minutes)
    VALUES (req.user_id, req.date, CASE WHEN extract(dow FROM req.date) = 6 THEN 'saturday' ELSE 'work' END,
            req.entry1, req.exit1, req.entry2, req.exit2, pairs)
    ON CONFLICT (user_id, date) DO UPDATE
      SET entry1 = EXCLUDED.entry1, exit1 = EXCLUDED.exit1, entry2 = EXCLUDED.entry2, exit2 = EXCLUDED.exit2,
          total_minutes = EXCLUDED.total_minutes;
  END IF;

  UPDATE public.adjustment_requests
     SET status = CASE WHEN p_approve THEN 'aprovado' ELSE 'recusado' END,
         review_note = nullif(btrim(coalesce(p_note, '')), ''),
         reviewed_by = caller, reviewed_at = now()
   WHERE id = p_request_id;
END $$;
REVOKE EXECUTE ON FUNCTION public.review_adjustment(uuid, boolean, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.review_adjustment(uuid, boolean, text) TO authenticated;

-- Excluir colaborador apaga também os pedidos dele (recria a função da 0021).
CREATE OR REPLACE FUNCTION public.cleanup_deleted_profile()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  DELETE FROM public.time_record_history WHERE user_id = OLD.user_id;
  DELETE FROM public.rh_mirrors WHERE user_id = OLD.user_id;
  DELETE FROM public.adjustment_requests WHERE user_id = OLD.user_id;
  RETURN OLD;
END $$;
REVOKE EXECUTE ON FUNCTION public.cleanup_deleted_profile() FROM public, anon, authenticated;

-- ======================== FIM ========================
-- Faz o app enxergar as tabelas e funções novas na hora.
NOTIFY pgrst, 'reload schema';

-- Conferência: todas as colunas devem vir "true".
SELECT
  exists(SELECT 1 FROM information_schema.columns WHERE table_name = 'profiles' AND column_name = 'tracking_start')        AS "0018",
  to_regprocedure('public.hour_bank(uuid, date)') IS NOT NULL                                                            AS "0019",
  to_regclass('public.rh_mirrors') IS NOT NULL                                                                           AS "0020",
  exists(SELECT 1 FROM pg_trigger WHERE tgname = 'log_time_record_change')                                               AS "0021",
  to_regprocedure('public.review_adjustment(uuid, boolean, text)') IS NOT NULL                                           AS "0022";
