-- PONTO FISCAL: migração 0024 (acertos do banco de horas), para colar no SQL editor do Lovable Cloud.
-- Pré-requisito: migrações até 0023 aplicadas. Pode rodar de novo sem estragar nada.

-- 0024: acertos do banco de horas. O banco só somava dia a dia; quando o RH paga horas extras
-- ou zera o banco, o app continuava acumulando e passava a divergir. Agora o admin lança:
--   - 'lancamento': soma (ou tira) minutos no banco numa data. Ex.: -12:30 = extras pagas.
--   - 'definir':    o saldo passa a ser exatamente esse valor no fim do dia. Ex.: 00:00 = zerar.
-- A partir de um 'definir', o banco recomeça daquele valor (o que veio antes deixa de contar).
CREATE TABLE IF NOT EXISTS public.hour_bank_adjustments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  date date NOT NULL,
  kind text NOT NULL CHECK (kind IN ('lancamento', 'definir')),
  minutes integer NOT NULL CHECK (minutes BETWEEN -100000 AND 100000),
  note text NOT NULL CHECK (length(btrim(note)) BETWEEN 3 AND 300),
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (kind = 'definir' OR minutes <> 0)
);
CREATE INDEX IF NOT EXISTS hour_bank_adjustments_user_date ON public.hour_bank_adjustments (user_id, date);
-- Um único "definir" por pessoa e dia, para não haver dúvida de qual vale.
CREATE UNIQUE INDEX IF NOT EXISTS hour_bank_adjustments_one_set ON public.hour_bank_adjustments (user_id, date) WHERE kind = 'definir';

ALTER TABLE public.hour_bank_adjustments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Cada um vê os acertos do próprio banco" ON public.hour_bank_adjustments;
CREATE POLICY "Cada um vê os acertos do próprio banco" ON public.hour_bank_adjustments FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "Admin lança acertos" ON public.hour_bank_adjustments;
CREATE POLICY "Admin lança acertos" ON public.hour_bank_adjustments FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin') AND created_by = auth.uid());
DROP POLICY IF EXISTS "Admin apaga acertos" ON public.hour_bank_adjustments;
CREATE POLICY "Admin apaga acertos" ON public.hour_bank_adjustments FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
-- Acerto errado se apaga e lança de novo; não há edição.
REVOKE UPDATE, TRUNCATE ON public.hour_bank_adjustments FROM anon, authenticated;
REVOKE ALL ON public.hour_bank_adjustments FROM anon;

-- O banco agora considera os acertos (recria a função da 0019).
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
BEGIN
  IF caller IS NULL OR NOT private.is_approved(caller) THEN RAISE EXCEPTION 'Acesso não autorizado.'; END IF;
  IF p_user_id <> caller AND NOT private.has_role(caller, 'admin') THEN
    RAISE EXCEPTION 'Você só pode ver o próprio banco de horas.';
  END IF;
  SELECT bank_opening_minutes, tracking_start INTO base, first_day FROM public.profiles WHERE user_id = p_user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Colaborador não encontrado.'; END IF;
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

-- Excluir colaborador apaga também os acertos dele (recria a função da 0022).
CREATE OR REPLACE FUNCTION public.cleanup_deleted_profile()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  DELETE FROM public.time_record_history WHERE user_id = OLD.user_id;
  DELETE FROM public.rh_mirrors WHERE user_id = OLD.user_id;
  DELETE FROM public.adjustment_requests WHERE user_id = OLD.user_id;
  DELETE FROM public.hour_bank_adjustments WHERE user_id = OLD.user_id;
  RETURN OLD;
END $$;
REVOKE EXECUTE ON FUNCTION public.cleanup_deleted_profile() FROM public, anon, authenticated;

NOTIFY pgrst, 'reload schema';

-- Conferência: deve vir "true".
SELECT to_regclass('public.hour_bank_adjustments') IS NOT NULL AS "0024";
