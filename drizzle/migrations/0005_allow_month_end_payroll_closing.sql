ALTER TABLE public.app_settings DROP CONSTRAINT app_settings_payroll_closing_day_check;
ALTER TABLE public.app_settings ADD CONSTRAINT app_settings_payroll_closing_day_check CHECK (payroll_closing_day BETWEEN 1 AND 28 OR payroll_closing_day = 31);
COMMENT ON COLUMN public.app_settings.payroll_closing_day IS '1–28: fixed closing day; 31: automatic month end, February always closes on 28.';