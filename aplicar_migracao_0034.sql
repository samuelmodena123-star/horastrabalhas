-- PONTO FISCAL: migração 0034 (funções, gestor de função e e-mails), para colar no SQL editor do Lovable Cloud.
-- Pré-requisito: migrações até 0033 aplicadas. Pode rodar de novo sem estragar nada. Não apaga dados.

-- 0034: funções criáveis pela gestão, gestor de uma função e e-mail dos colaboradores.
--
-- 1. sector_settings: nome de cada função (o código continua no tipo app_sector), se aparece
--    no cadastro e se está ativa. A gestão cria funções novas pela tela (create_sector), sem SQL.
-- 2. profiles.manages_sector: de qual função a pessoa é gestora. Vazio = gestão geral.
--    Não muda nenhuma permissão: todo gestor continua vendo todos; o app só abre filtrado.
-- 3. admin_user_emails(): a gestão vê o e-mail de login de cada pessoa (fica em auth.users,
--    que o app não lê direto).
-- Não apaga nem altera dados existentes.

-- 1. Funções -------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.sector_settings (
  sector text PRIMARY KEY,
  label text NOT NULL CHECK (length(btrim(label)) BETWEEN 2 AND 40),
  signup boolean NOT NULL DEFAULT true,
  active boolean NOT NULL DEFAULT true,
  sort integer NOT NULL DEFAULT 100,
  created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.sector_settings (sector, label, signup, sort) VALUES
  ('assistente_administrativo', 'Assistente Administrativo', true, 10),
  ('analista_fiscal', 'Analista Fiscal', true, 20),
  ('gestor', 'Gestor(a) / Supervisor(a)', false, 90)
ON CONFLICT (sector) DO NOTHING;

ALTER TABLE public.sector_settings ENABLE ROW LEVEL SECURITY;
-- Os nomes das funções não são sigilosos: a tela de cadastro (ainda sem login) precisa da lista.
DROP POLICY IF EXISTS "Anyone reads signup sectors" ON public.sector_settings;
CREATE POLICY "Anyone reads signup sectors" ON public.sector_settings FOR SELECT TO anon
  USING (active AND signup);
DROP POLICY IF EXISTS "Users read sectors" ON public.sector_settings;
CREATE POLICY "Users read sectors" ON public.sector_settings FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Admin updates sectors" ON public.sector_settings;
CREATE POLICY "Admin updates sectors" ON public.sector_settings FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
-- Sem INSERT/DELETE direto: criar passa por create_sector; função não se apaga (só desativa),
-- porque pode haver gente e histórico com ela.
GRANT SELECT ON public.sector_settings TO anon, authenticated;
GRANT UPDATE (label, signup, active, sort) ON public.sector_settings TO authenticated;

-- O código não muda e a gestão nunca aparece no cadastro nem é desativada.
CREATE OR REPLACE FUNCTION public.guard_sector_settings()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.sector := OLD.sector;
  NEW.label := btrim(NEW.label);
  IF NEW.sector = 'gestor' THEN NEW.signup := false; NEW.active := true; END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS guard_sector_settings ON public.sector_settings;
CREATE TRIGGER guard_sector_settings BEFORE UPDATE ON public.sector_settings
  FOR EACH ROW EXECUTE FUNCTION public.guard_sector_settings();

-- Cria uma função nova a partir do nome ("Estagiário" vira o código "estagiario").
-- O valor novo entra no tipo app_sector; o Postgres só deixa usá-lo depois que esta chamada termina,
-- por isso a pessoa recebe a função numa segunda ação (salvar em Colaboradores).
CREATE OR REPLACE FUNCTION public.create_sector(p_label text, p_signup boolean DEFAULT true)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  clean text := btrim(coalesce(p_label, ''));
  base text;
  code text;
  n integer := 1;
BEGIN
  IF auth.uid() IS NULL OR NOT private.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Apenas a gestão cria funções.';
  END IF;
  IF length(clean) < 2 OR length(clean) > 40 THEN
    RAISE EXCEPTION 'O nome da função precisa ter de 2 a 40 caracteres.';
  END IF;
  IF exists(SELECT 1 FROM public.sector_settings WHERE lower(label) = lower(clean)) THEN
    RAISE EXCEPTION 'Já existe uma função com esse nome.';
  END IF;
  base := lower(translate(clean, 'áàâãäéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ', 'aaaaaeeeeiiiiooooouuuucnAAAAAEEEEIIIIOOOOOUUUUCN'));
  base := btrim(regexp_replace(base, '[^a-z0-9]+', '_', 'g'), '_');
  base := left(base, 40);
  IF base = '' OR base = 'todos' THEN base := 'funcao'; END IF;
  code := base;
  WHILE exists(SELECT 1 FROM public.sector_settings WHERE sector = code)
     OR exists(SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid WHERE t.typname = 'app_sector' AND e.enumlabel = code) LOOP
    n := n + 1;
    code := left(base, 36) || '_' || n;
  END LOOP;
  EXECUTE format('ALTER TYPE public.app_sector ADD VALUE IF NOT EXISTS %L', code);
  INSERT INTO public.sector_settings (sector, label, signup, sort)
  VALUES (code, clean, coalesce(p_signup, true), 50 + (SELECT count(*) FROM public.sector_settings)::integer);
  RETURN code;
END $$;
REVOKE EXECUTE ON FUNCTION public.create_sector(text, boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.create_sector(text, boolean) TO authenticated;

-- 2. Gestor de uma função -----------------------------------------------------------------
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS manages_sector text
  REFERENCES public.sector_settings (sector) ON UPDATE CASCADE ON DELETE SET NULL;

-- Igual à 0032, e só a gestão muda manages_sector.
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
      NEW.hour_tracking := true;
      NEW.manages_sector := NULL;
    ELSE
      NEW.approval_status := OLD.approval_status;
      NEW.active := OLD.active;
      NEW.saturday_compensation := OLD.saturday_compensation;
      NEW.sector := OLD.sector;
      NEW.work_schedule_id := OLD.work_schedule_id;
      NEW.tracking_start := OLD.tracking_start;
      NEW.bank_opening_minutes := OLD.bank_opening_minutes;
      NEW.hour_tracking := OLD.hour_tracking;
      NEW.manages_sector := OLD.manages_sector;
    END IF;
  ELSIF TG_OP = 'UPDATE' AND auth.uid() IS NOT NULL AND NEW.user_id = auth.uid()
        AND (NEW.active IS DISTINCT FROM OLD.active OR NEW.approval_status IS DISTINCT FROM OLD.approval_status) THEN
    RAISE EXCEPTION 'Você não pode desativar nem mudar a aprovação da sua própria conta.';
  END IF;
  RETURN NEW;
END $$;

-- Cadastro: igual à 0031, mas aceita qualquer função ativa que aparece no cadastro.
-- Função desconhecida, desativada ou de gestão vira assistente (a gestão corrige ao aprovar).
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  requested text := COALESCE(NEW.raw_user_meta_data->>'sector', 'assistente_administrativo');
  born date;
BEGIN
  IF requested = 'gestor' OR NOT exists(
    SELECT 1 FROM public.sector_settings s WHERE s.sector = requested AND s.active AND s.signup
  ) THEN
    requested := 'assistente_administrativo';
  END IF;
  INSERT INTO public.profiles (user_id, name, sector)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'name', ''), requested::public.app_sector);

  -- Data malformada não pode impedir o cadastro: nesse caso o app pede de novo depois.
  BEGIN
    born := (NEW.raw_user_meta_data->>'birth_date')::date;
  EXCEPTION WHEN others THEN born := NULL;
  END;
  IF born IS NOT NULL AND born >= DATE '1900-01-01' AND born <= (now() AT TIME ZONE 'America/Manaus')::date THEN
    INSERT INTO public.birthdays (user_id, birth_date) VALUES (NEW.id, born) ON CONFLICT (user_id) DO NOTHING;
  END IF;
  RETURN NEW;
END $$;

-- 3. E-mails (só a gestão) ----------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_user_emails()
RETURNS TABLE (user_id uuid, email text) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT private.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Apenas a gestão vê os e-mails.';
  END IF;
  RETURN QUERY SELECT u.id, u.email::text FROM auth.users u;
END $$;
REVOKE EXECUTE ON FUNCTION public.admin_user_emails() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_user_emails() TO authenticated;

-- Status do banco: igual à 0033, mais a 0034.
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
    '0028', to_regclass('public.workweek_history') IS NOT NULL,
    '0029', to_regclass('public.vacations') IS NOT NULL,
    '0030', to_regclass('public.holidays') IS NOT NULL,
    '0031', to_regclass('public.birthdays') IS NOT NULL,
    '0032', exists(SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'hour_tracking'),
    '0033', exists(SELECT 1 FROM pg_proc WHERE proname = 'review_adjustment' AND prosrc LIKE '%cur_x2%'),
    '0034', to_regclass('public.sector_settings') IS NOT NULL
  );
END $$;
REVOKE EXECUTE ON FUNCTION public.db_status() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.db_status() TO authenticated;

NOTIFY pgrst, 'reload schema';

-- Conferência: deve vir "true".
SELECT to_regclass('public.sector_settings') IS NOT NULL AS "0034";
