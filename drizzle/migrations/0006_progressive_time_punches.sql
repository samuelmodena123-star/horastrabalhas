ALTER TABLE public.app_settings ADD COLUMN punch_edit_tolerance_minutes integer NOT NULL DEFAULT 15 CHECK (punch_edit_tolerance_minutes BETWEEN 0 AND 1440);
ALTER TABLE public.time_records ADD COLUMN punch_recorded_at jsonb NOT NULL DEFAULT '{}'::jsonb;
DROP POLICY "Only admins can update records" ON public.time_records;
CREATE POLICY "Update own current day punches or admin" ON public.time_records FOR UPDATE TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')) OR (user_id=(select auth.uid()) AND date=(now() AT TIME ZONE 'America/Manaus')::date AND (select public.is_approved((select auth.uid()))))) WITH CHECK ((select public.has_role((select auth.uid()), 'admin')) OR (user_id=(select auth.uid()) AND date=(now() AT TIME ZONE 'America/Manaus')::date AND (select public.is_approved((select auth.uid())))));
CREATE OR REPLACE FUNCTION public.guard_progressive_punches() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  admin_user boolean := public.has_role(auth.uid(), 'admin');
  fields text[] := ARRAY['entry1','exit1','entry2','exit2'];
  f text; v text; previous_value text; previous_min integer := -1; minute_value integer;
  tolerance integer; added integer := 0; limit_count integer; seen_empty boolean := false;
  stamps jsonb := '{}'::jsonb; base jsonb; old_json jsonb; new_json jsonb;
  presence integer; break_minutes integer;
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
  limit_count:=CASE WHEN NEW.day_type='saturday' OR (NEW.day_type='holiday_work' AND extract(dow FROM NEW.date)=6) THEN 2 WHEN NEW.day_type IN ('work','holiday_work') THEN 4 ELSE 0 END;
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
    NEW.total_minutes:=greatest(0,split_part(NEW.exit1,':',1)::integer*60+split_part(NEW.exit1,':',2)::integer-split_part(NEW.entry1,':',1)::integer*60-split_part(NEW.entry1,':',2)::integer);
    IF NEW.day_type<>'saturday' AND nullif(NEW.entry2,'') IS NOT NULL AND nullif(NEW.exit2,'') IS NOT NULL THEN
      presence:=split_part(NEW.exit2,':',1)::integer*60+split_part(NEW.exit2,':',2)::integer-split_part(NEW.entry1,':',1)::integer*60-split_part(NEW.entry1,':',2)::integer;
      break_minutes:=split_part(NEW.entry2,':',1)::integer*60+split_part(NEW.entry2,':',2)::integer-split_part(NEW.exit1,':',1)::integer*60-split_part(NEW.exit1,':',2)::integer;
      NEW.total_minutes:=greatest(0,presence-greatest(60,break_minutes));
    END IF;
  END IF;
  NEW.updated_at:=now();
  RETURN NEW;
END;
$$;
CREATE TRIGGER guard_progressive_punches BEFORE INSERT OR UPDATE ON public.time_records FOR EACH ROW EXECUTE FUNCTION public.guard_progressive_punches();
REVOKE EXECUTE ON FUNCTION public.guard_progressive_punches() FROM public, anon, authenticated;