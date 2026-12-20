-- PONTO FISCAL: migração 0023 (fechamento da folha por mês), para colar no SQL editor do Lovable Cloud.
-- Pré-requisito: migrações até 0022 aplicadas. Pode rodar de novo sem estragar nada.

-- 0023: fechamento da folha definido por mês, para acompanhar o RH quando a folha não fecha
-- sempre no mesmo dia. O dia padrão (app_settings.payroll_closing_day) continua valendo para
-- os meses sem fechamento próprio.
CREATE TABLE IF NOT EXISTS public.payroll_closings (
  -- Mês de referência da folha, sempre no dia 1 (ex.: 2026-11-01 = folha de novembro).
  reference_month date PRIMARY KEY CHECK (extract(day FROM reference_month) = 1),
  closing_date date NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- O fechamento fica perto do mês de referência (do mês anterior ao seguinte).
  CHECK (closing_date >= reference_month - interval '1 month'
     AND closing_date < reference_month + interval '2 month')
);

ALTER TABLE public.payroll_closings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Aprovados leem os fechamentos" ON public.payroll_closings;
CREATE POLICY "Aprovados leem os fechamentos" ON public.payroll_closings FOR SELECT TO authenticated
  USING (public.is_approved(auth.uid()) OR public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "Admin define os fechamentos" ON public.payroll_closings;
CREATE POLICY "Admin define os fechamentos" ON public.payroll_closings FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
REVOKE ALL ON public.payroll_closings FROM anon;

NOTIFY pgrst, 'reload schema';

-- Conferência: deve vir "true".
SELECT to_regclass('public.payroll_closings') IS NOT NULL AS "0023";
