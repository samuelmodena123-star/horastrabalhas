ALTER TABLE public.profiles ADD COLUMN approval_status text NOT NULL DEFAULT 'pendente';
UPDATE public.profiles SET approval_status = 'aprovado';
ALTER TABLE public.profiles ADD CONSTRAINT profiles_approval_status_check CHECK (approval_status IN ('pendente','aprovado','rejeitado'));

CREATE OR REPLACE FUNCTION public.is_approved(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_role(_user_id, 'admin') OR EXISTS (
    SELECT 1 FROM public.profiles WHERE user_id = _user_id AND approval_status = 'aprovado' AND active
  )
$$;

CREATE OR REPLACE FUNCTION public.protect_profile_admin_fields()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(), 'admin') THEN
    IF TG_OP = 'INSERT' THEN
      NEW.approval_status := 'pendente';
    ELSE
      NEW.approval_status := OLD.approval_status;
      NEW.active := OLD.active;
    END IF;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS protect_profile_admin_fields ON public.profiles;
CREATE TRIGGER protect_profile_admin_fields BEFORE INSERT OR UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.protect_profile_admin_fields();

DROP POLICY IF EXISTS "Users can insert own records" ON public.time_records;
CREATE POLICY "Users can insert own records" ON public.time_records FOR INSERT TO authenticated
WITH CHECK (user_id = auth.uid() AND public.is_approved(auth.uid()));

DROP POLICY IF EXISTS "Enviar proprio atestado" ON public.medical_certificates;
CREATE POLICY "Enviar proprio atestado" ON public.medical_certificates FOR INSERT TO authenticated
WITH CHECK (((user_id = auth.uid()) AND (status = 'pendente') AND public.is_approved(auth.uid())) OR public.has_role(auth.uid(), 'admin'));