-- 0022: pedido de ajuste do ponto. O colaborador não altera dias passados; em vez disso pede
-- a correção com um motivo, e a gestão aprova (o ponto é corrigido na hora, e o histórico
-- da 0021 registra quem aprovou) ou recusa com uma resposta.
CREATE TABLE IF NOT EXISTS public.adjustment_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  date date NOT NULL,
  entry1 text, exit1 text, entry2 text, exit2 text,
  reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 3 AND 500),
  status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'aprovado', 'recusado')),
  review_note text CHECK (review_note IS NULL OR length(review_note) <= 500),
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (entry1 IS NULL OR entry1 ~ '^([01]\d|2[0-3]):[0-5]\d$'),
  CHECK (exit1 IS NULL OR exit1 ~ '^([01]\d|2[0-3]):[0-5]\d$'),
  CHECK (entry2 IS NULL OR entry2 ~ '^([01]\d|2[0-3]):[0-5]\d$'),
  CHECK (exit2 IS NULL OR exit2 ~ '^([01]\d|2[0-3]):[0-5]\d$')
);
-- Um pedido aberto por dia: para mudar, a pessoa cancela e pede de novo.
CREATE UNIQUE INDEX IF NOT EXISTS adjustment_requests_one_open ON public.adjustment_requests (user_id, date) WHERE status = 'pendente';

ALTER TABLE public.adjustment_requests ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Colaborador vê os próprios pedidos" ON public.adjustment_requests;
CREATE POLICY "Colaborador vê os próprios pedidos" ON public.adjustment_requests FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "Colaborador pede ajuste de dia passado" ON public.adjustment_requests;
CREATE POLICY "Colaborador pede ajuste de dia passado" ON public.adjustment_requests FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid() AND public.is_approved(auth.uid())
    AND status = 'pendente' AND reviewed_by IS NULL AND reviewed_at IS NULL AND review_note IS NULL
    AND date <= (now() AT TIME ZONE 'America/Manaus')::date
  );
DROP POLICY IF EXISTS "Colaborador cancela pedido pendente" ON public.adjustment_requests;
CREATE POLICY "Colaborador cancela pedido pendente" ON public.adjustment_requests FOR DELETE TO authenticated
  USING (user_id = auth.uid() AND status = 'pendente');
-- Ninguém faz UPDATE direto: a resposta passa pela função abaixo.
REVOKE UPDATE, TRUNCATE ON public.adjustment_requests FROM anon, authenticated;
REVOKE ALL ON public.adjustment_requests FROM anon;

CREATE OR REPLACE FUNCTION public.review_adjustment(p_request_id uuid, p_approve boolean, p_note text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  caller uuid := auth.uid();
  req public.adjustment_requests%ROWTYPE;
  pairs integer;
BEGIN
  IF caller IS NULL OR NOT private.has_role(caller, 'admin') THEN
    RAISE EXCEPTION 'Apenas a gestão responde pedidos de ajuste.';
  END IF;
  SELECT * INTO req FROM public.adjustment_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Pedido não encontrado.'; END IF;
  IF req.status <> 'pendente' THEN RAISE EXCEPTION 'Este pedido já foi respondido.'; END IF;

  IF p_approve THEN
    -- Minutos trabalhados pelos pares entrada/saída (igual ao app).
    pairs := coalesce(CASE WHEN req.entry1 IS NOT NULL AND req.exit1 IS NOT NULL
               THEN ((extract(epoch FROM req.exit1::time - req.entry1::time) / 60)::integer + 1440) % 1440 END, 0)
           + coalesce(CASE WHEN req.entry2 IS NOT NULL AND req.exit2 IS NOT NULL
               THEN ((extract(epoch FROM req.exit2::time - req.entry2::time) / 60)::integer + 1440) % 1440 END, 0);
    -- Corrige o dia como admin: as regras de batida (trigger) continuam valendo.
    INSERT INTO public.time_records (user_id, date, day_type, entry1, exit1, entry2, exit2, total_minutes)
    VALUES (req.user_id, req.date, CASE WHEN extract(dow FROM req.date) = 6 THEN 'saturday' ELSE 'work' END,
            req.entry1, req.exit1, req.entry2, req.exit2, pairs)
    ON CONFLICT (user_id, date) DO UPDATE
      SET entry1 = EXCLUDED.entry1, exit1 = EXCLUDED.exit1, entry2 = EXCLUDED.entry2, exit2 = EXCLUDED.exit2,
          total_minutes = EXCLUDED.total_minutes;
  END IF;

  UPDATE public.adjustment_requests
     SET status = CASE WHEN p_approve THEN 'aprovado' ELSE 'recusado' END,
         review_note = nullif(btrim(coalesce(p_note, '')), ''),
         reviewed_by = caller, reviewed_at = now()
   WHERE id = p_request_id;
END $$;
REVOKE EXECUTE ON FUNCTION public.review_adjustment(uuid, boolean, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.review_adjustment(uuid, boolean, text) TO authenticated;

-- Excluir colaborador apaga também os pedidos dele (recria a função da 0021).
CREATE OR REPLACE FUNCTION public.cleanup_deleted_profile()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  DELETE FROM public.time_record_history WHERE user_id = OLD.user_id;
  DELETE FROM public.rh_mirrors WHERE user_id = OLD.user_id;
  DELETE FROM public.adjustment_requests WHERE user_id = OLD.user_id;
  RETURN OLD;
END $$;
REVOKE EXECUTE ON FUNCTION public.cleanup_deleted_profile() FROM public, anon, authenticated;
