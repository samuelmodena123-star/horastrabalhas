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
