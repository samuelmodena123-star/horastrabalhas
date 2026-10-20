CREATE TABLE public.app_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  payroll_closing_day integer NOT NULL DEFAULT 20 CHECK (payroll_closing_day BETWEEN 1 AND 28),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE ON public.app_settings TO authenticated;
GRANT ALL ON public.app_settings TO service_role;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Autenticados leem config" ON public.app_settings FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admin altera config" ON public.app_settings FOR UPDATE TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
INSERT INTO public.app_settings (id) VALUES (1) ON CONFLICT DO NOTHING;

ALTER TABLE public.time_records ADD COLUMN IF NOT EXISTS justification text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS saturday_compensation boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_time_records_user_date ON public.time_records(user_id, date);
CREATE INDEX IF NOT EXISTS idx_tasks_assigned_to ON public.tasks(assigned_to);
CREATE INDEX IF NOT EXISTS idx_rewards_user_id ON public.rewards(user_id);