-- PONTO FISCAL: migração 0026 (comunicação de escala), para colar no SQL editor do Lovable Cloud.
-- Pré-requisito: migrações até 0025 aplicadas. Pode rodar de novo sem estragar nada.
-- Não apaga nenhum dado: só cria tabelas e funções novas.

-- 0026: comunicação de escala e folgas.
--   1. Pedidos de folga e de troca de plantão: o colaborador pede, a gestão aprova e a escala
--      muda sozinha (o aviso automático da 0025 avisa as pessoas envolvidas).
--   2. Confirmação de leitura dos avisos ("Li"): a gestão vê quem já leu.
--   3. Escala da equipe: todos veem quem trabalha em cada dia (nome e se trabalha; nada de
--      horários de batida), para combinar trocas.
--   4. Notificações no celular (web push): cada aparelho guarda aqui a sua inscrição.
--      As chaves de envio (VAPID) ficam numa tabela que só o servidor lê.
--   5. db_status passa a conferir a 0026; apagar colaborador limpa as tabelas novas.

-- 1. Pedidos de folga e troca ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.schedule_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('folga', 'troca')),
  -- Folga: o dia de folga. Troca: o dia em que a pessoa trabalharia e passa para o colega.
  date date NOT NULL,
  -- Troca: o colega que assume o dia e, se houver, o dia do colega que a pessoa assume em troca.
  swap_with uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  swap_date date,
  reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 3 AND 300),
  status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'aprovado', 'recusado')),
  review_note text CHECK (review_note IS NULL OR length(review_note) <= 300),
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((kind = 'folga' AND swap_with IS NULL AND swap_date IS NULL)
      OR (kind = 'troca' AND swap_with IS NOT NULL AND swap_with <> user_id)),
  CHECK (swap_date IS NULL OR swap_date <> date)
);
CREATE INDEX IF NOT EXISTS schedule_requests_status ON public.schedule_requests (status, date);
-- Um pedido aberto por pessoa e dia.
CREATE UNIQUE INDEX IF NOT EXISTS schedule_requests_one_open ON public.schedule_requests (user_id, date) WHERE status = 'pendente';

-- O colaborador não lê o cadastro dos colegas; esta função só responde "é colega ativo?".
-- (A mesma informação que a escala da equipe, abaixo, já mostra.)
CREATE OR REPLACE FUNCTION public.is_active_colleague(p_user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.profiles p WHERE p.user_id = p_user AND p.approval_status = 'aprovado' AND p.active)
$$;
REVOKE EXECUTE ON FUNCTION public.is_active_colleague(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_active_colleague(uuid) TO authenticated;

ALTER TABLE public.schedule_requests ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Pedidos de escala: quem pediu, o colega e a gestão veem" ON public.schedule_requests;
CREATE POLICY "Pedidos de escala: quem pediu, o colega e a gestão veem" ON public.schedule_requests FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR swap_with = auth.uid() OR public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "Pedidos de escala: colaborador pede para dia futuro" ON public.schedule_requests;
CREATE POLICY "Pedidos de escala: colaborador pede para dia futuro" ON public.schedule_requests FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid() AND public.is_approved(auth.uid())
    AND status = 'pendente' AND reviewed_by IS NULL AND reviewed_at IS NULL AND review_note IS NULL
    AND date >= (now() AT TIME ZONE 'America/Manaus')::date
    AND (swap_date IS NULL OR swap_date >= (now() AT TIME ZONE 'America/Manaus')::date)
    -- O colega precisa ser alguém aprovado e ativo.
    AND (swap_with IS NULL OR public.is_active_colleague(swap_with))
  );
DROP POLICY IF EXISTS "Pedidos de escala: colaborador cancela o pendente" ON public.schedule_requests;
CREATE POLICY "Pedidos de escala: colaborador cancela o pendente" ON public.schedule_requests FOR DELETE TO authenticated
  USING (user_id = auth.uid() AND status = 'pendente');
REVOKE UPDATE, TRUNCATE ON public.schedule_requests FROM anon, authenticated;
REVOKE ALL ON public.schedule_requests FROM anon;

-- Dia resolvido de uma pessoa (a mesma regra do resto do app).
CREATE OR REPLACE FUNCTION private.schedule_day(p_user uuid, p_date date)
RETURNS TABLE (works boolean, entry1 text, exit1 text, entry2 text, exit2 text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT s.works, s.entry1, s.exit1, s.entry2, s.exit2
  FROM public.resolve_schedule_days(ARRAY[p_user], p_date, p_date) s
$$;
REVOKE EXECUTE ON FUNCTION private.schedule_day(uuid, date) FROM public, anon, authenticated;

-- Grava o ajuste de um dia (o mesmo que a gestão faria pela tela de Escalas).
CREATE OR REPLACE FUNCTION private.set_override(p_user uuid, p_date date, p_works boolean,
  p_entry1 text, p_exit1 text, p_entry2 text, p_exit2 text, p_note text)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO public.schedule_overrides (user_id, date, works, entry1, exit1, entry2, exit2, note, created_by)
  VALUES (p_user, p_date, p_works,
          CASE WHEN p_works THEN p_entry1 END, CASE WHEN p_works THEN p_exit1 END,
          CASE WHEN p_works THEN p_entry2 END, CASE WHEN p_works THEN p_exit2 END,
          left(p_note, 200), auth.uid())
  ON CONFLICT (user_id, date) DO UPDATE
    SET works = EXCLUDED.works, entry1 = EXCLUDED.entry1, exit1 = EXCLUDED.exit1,
        entry2 = EXCLUDED.entry2, exit2 = EXCLUDED.exit2, note = EXCLUDED.note, created_by = EXCLUDED.created_by
$$;
REVOKE EXECUTE ON FUNCTION private.set_override(uuid, date, boolean, text, text, text, text, text) FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.review_schedule_request(p_request_id uuid, p_approve boolean, p_note text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  caller uuid := auth.uid();
  req public.schedule_requests%ROWTYPE;
  mine record;
  theirs record;
  my_name text;
  their_name text;
BEGIN
  IF caller IS NULL OR NOT private.has_role(caller, 'admin') THEN
    RAISE EXCEPTION 'Apenas a gestão responde pedidos de folga e troca.';
  END IF;
  SELECT * INTO req FROM public.schedule_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Pedido não encontrado.'; END IF;
  IF req.status <> 'pendente' THEN RAISE EXCEPTION 'Este pedido já foi respondido.'; END IF;

  IF p_approve THEN
    IF req.kind = 'folga' THEN
      PERFORM private.set_override(req.user_id, req.date, false, NULL, NULL, NULL, NULL, 'Folga aprovada');
    ELSE
      SELECT name INTO my_name FROM public.profiles WHERE user_id = req.user_id;
      SELECT name INTO their_name FROM public.profiles WHERE user_id = req.swap_with;
      IF their_name IS NULL THEN RAISE EXCEPTION 'O colega da troca não está mais cadastrado.'; END IF;
      -- O colega assume o dia de quem pediu, com o mesmo horário.
      SELECT * INTO mine FROM private.schedule_day(req.user_id, req.date);
      IF NOT coalesce(mine.works, false) THEN
        RAISE EXCEPTION 'Em %, quem pediu já não trabalha: não há o que trocar.', to_char(req.date, 'DD/MM');
      END IF;
      IF mine.entry1 IS NULL THEN
        RAISE EXCEPTION 'Quem pediu não tem escala com horários em %: faça a troca pela tela de Escalas.', to_char(req.date, 'DD/MM');
      END IF;
      PERFORM private.set_override(req.user_id, req.date, false, NULL, NULL, NULL, NULL, 'Troca com ' || their_name);
      PERFORM private.set_override(req.swap_with, req.date, true, mine.entry1, mine.exit1, mine.entry2, mine.exit2, 'Troca com ' || my_name);
      -- E, se combinado, quem pediu assume um dia do colega.
      IF req.swap_date IS NOT NULL THEN
        SELECT * INTO theirs FROM private.schedule_day(req.swap_with, req.swap_date);
        IF NOT coalesce(theirs.works, false) OR theirs.entry1 IS NULL THEN
          RAISE EXCEPTION 'Em %, o colega não tem dia de trabalho com horários: faça a troca pela tela de Escalas.', to_char(req.swap_date, 'DD/MM');
        END IF;
        PERFORM private.set_override(req.swap_with, req.swap_date, false, NULL, NULL, NULL, NULL, 'Troca com ' || my_name);
        PERFORM private.set_override(req.user_id, req.swap_date, true, theirs.entry1, theirs.exit1, theirs.entry2, theirs.exit2, 'Troca com ' || their_name);
      END IF;
    END IF;
  END IF;

  UPDATE public.schedule_requests
     SET status = CASE WHEN p_approve THEN 'aprovado' ELSE 'recusado' END,
         review_note = nullif(btrim(coalesce(p_note, '')), ''),
         reviewed_by = caller, reviewed_at = now()
   WHERE id = p_request_id;
END $$;
REVOKE EXECUTE ON FUNCTION public.review_schedule_request(uuid, boolean, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.review_schedule_request(uuid, boolean, text) TO authenticated;

-- 2. Leitura dos avisos ----------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.announcement_reads (
  announcement_id uuid NOT NULL REFERENCES public.announcements(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  read_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (announcement_id, user_id)
);
ALTER TABLE public.announcement_reads ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Leitura: cada um vê a sua, a gestão vê todas" ON public.announcement_reads;
CREATE POLICY "Leitura: cada um vê a sua, a gestão vê todas" ON public.announcement_reads FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
-- Só marca como lido um aviso que a pessoa consegue ver (a consulta abaixo respeita as regras dos avisos).
DROP POLICY IF EXISTS "Leitura: marcar aviso visível como lido" ON public.announcement_reads;
CREATE POLICY "Leitura: marcar aviso visível como lido" ON public.announcement_reads FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND EXISTS (SELECT 1 FROM public.announcements a WHERE a.id = announcement_id));
REVOKE UPDATE, DELETE, TRUNCATE ON public.announcement_reads FROM anon, authenticated;
REVOKE ALL ON public.announcement_reads FROM anon;

-- 3. Escala da equipe ------------------------------------------------------------------------
-- Para cada colaborador ativo e cada dia: nome, se trabalha e se é um ajuste (folga/troca).
-- Não entrega horários de batida nem saldo de ninguém.
CREATE OR REPLACE FUNCTION public.team_schedule(p_from date, p_to date)
RETURNS TABLE (user_id uuid, name text, date date, works boolean, source text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  caller uuid := auth.uid();
  users uuid[];
BEGIN
  IF caller IS NULL OR NOT private.is_approved(caller) THEN RAISE EXCEPTION 'Acesso não autorizado.'; END IF;
  IF p_from IS NULL OR p_to IS NULL OR p_to < p_from OR p_to - p_from > 62 THEN
    RAISE EXCEPTION 'Período inválido (máximo de 62 dias).';
  END IF;
  users := ARRAY(SELECT p.user_id FROM public.profiles p WHERE p.approval_status = 'aprovado' AND p.active);
  RETURN QUERY
  SELECT s.user_id, p.name::text, s.date, coalesce(s.works, false), s.source
  FROM public.resolve_schedule_days(users, p_from, p_to) s
  JOIN public.profiles p ON p.user_id = s.user_id
  ORDER BY s.date, p.name;
END $$;
REVOKE EXECUTE ON FUNCTION public.team_schedule(date, date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.team_schedule(date, date) TO authenticated;

-- 4. Notificações no celular -----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  endpoint text NOT NULL UNIQUE CHECK (endpoint ~ '^https://' AND length(endpoint) <= 1000),
  p256dh text NOT NULL CHECK (length(p256dh) <= 200),
  auth text NOT NULL CHECK (length(auth) <= 100),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Push: cada um vê os próprios aparelhos" ON public.push_subscriptions;
CREATE POLICY "Push: cada um vê os próprios aparelhos" ON public.push_subscriptions FOR SELECT TO authenticated
  USING (user_id = auth.uid());
DROP POLICY IF EXISTS "Push: cada um inscreve o próprio aparelho" ON public.push_subscriptions;
CREATE POLICY "Push: cada um inscreve o próprio aparelho" ON public.push_subscriptions FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND public.is_approved(auth.uid()));
DROP POLICY IF EXISTS "Push: cada um remove o próprio aparelho" ON public.push_subscriptions;
CREATE POLICY "Push: cada um remove o próprio aparelho" ON public.push_subscriptions FOR DELETE TO authenticated
  USING (user_id = auth.uid());
REVOKE UPDATE, TRUNCATE ON public.push_subscriptions FROM anon, authenticated;
REVOKE ALL ON public.push_subscriptions FROM anon;

-- Chaves de envio: criadas pela função do servidor no primeiro uso. Sem políticas: só o
-- servidor (service role) lê; o app e os visitantes não enxergam.
CREATE TABLE IF NOT EXISTS public.push_keys (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  public_key text NOT NULL,
  private_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.push_keys ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.push_keys FROM anon, authenticated;

-- 5. Limpeza e status ------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.cleanup_deleted_profile()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  DELETE FROM public.time_record_history WHERE user_id = OLD.user_id;
  DELETE FROM public.rh_mirrors WHERE user_id = OLD.user_id;
  DELETE FROM public.adjustment_requests WHERE user_id = OLD.user_id;
  DELETE FROM public.hour_bank_adjustments WHERE user_id = OLD.user_id;
  DELETE FROM public.schedule_requests WHERE user_id = OLD.user_id OR swap_with = OLD.user_id;
  DELETE FROM public.announcement_reads WHERE user_id = OLD.user_id;
  DELETE FROM public.push_subscriptions WHERE user_id = OLD.user_id;
  RETURN OLD;
END $$;
REVOKE EXECUTE ON FUNCTION public.cleanup_deleted_profile() FROM public, anon, authenticated;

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
    '0026', to_regclass('public.schedule_requests') IS NOT NULL
  );
END $$;
REVOKE EXECUTE ON FUNCTION public.db_status() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.db_status() TO authenticated;

NOTIFY pgrst, 'reload schema';

-- Conferência: deve vir "true".
SELECT to_regclass('public.schedule_requests') IS NOT NULL
   AND to_regclass('public.announcement_reads') IS NOT NULL
   AND to_regclass('public.push_subscriptions') IS NOT NULL
   AND to_regclass('public.push_keys') IS NOT NULL
   AND exists(SELECT 1 FROM pg_proc WHERE proname = 'team_schedule')
   AND exists(SELECT 1 FROM pg_proc WHERE proname = 'review_schedule_request') AS "0026";
