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
