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
