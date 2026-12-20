-- Correções dos avisos de segurança do Lovable.
--
-- 1. Ninguém vira administrador por ser o primeiro a se cadastrar.
-- 2. Avisos: só quem está aprovado lê, e só a partir da data de início (até a validade).
-- 3. has_role / is_approved não respondem sobre outras pessoas para quem não é admin.
-- 4. Desativado perde o acesso: admin desativado deixa de ser admin; desativado não envia
--    nem lê arquivos de atestado; admin não desativa nem "desaprova" a si mesmo.
--
-- Por que existe o schema "private": as regras internas (ranking, gatilhos) precisam
-- perguntar "fulano está aprovado?" sobre outras pessoas. A API do Supabase só expõe o
-- schema public, então funções em private ficam fora do alcance do app e de visitantes.

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM public;

-- Verdade "crua", sem restrição de quem pergunta. Admin só vale com acesso ativo.
CREATE OR REPLACE FUNCTION private.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
     AND (_role <> 'admin' OR NOT EXISTS (
           SELECT 1 FROM public.profiles WHERE user_id = _user_id AND active = false))
$$;

CREATE OR REPLACE FUNCTION private.is_approved(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT private.has_role(_user_id, 'admin') OR EXISTS (
    SELECT 1 FROM public.profiles WHERE user_id = _user_id AND approval_status = 'aprovado' AND active)
$$;

-- Quem pode perguntar sobre _user_id: o próprio, um admin, ou o próprio banco (sem usuário logado).
CREATE OR REPLACE FUNCTION private.may_ask_about(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IS NULL OR _user_id = auth.uid() OR private.has_role(auth.uid(), 'admin')
$$;

-- Versões públicas: mesmas assinaturas, então todas as regras (RLS) continuam funcionando.
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT private.may_ask_about(_user_id) AND private.has_role(_user_id, _role)
$$;

CREATE OR REPLACE FUNCTION public.is_approved(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT private.may_ask_about(_user_id) AND private.is_approved(_user_id)
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IS NOT NULL AND private.has_role(auth.uid(), 'admin')
$$;

-- Visitante sem login não chama essas funções (sem login, auth.uid() é nulo e a regra
-- "o próprio banco" deixaria passar). Nenhuma regra avaliada para visitantes as usa.
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.is_approved(uuid) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.is_admin() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_approved(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA private FROM public, anon, authenticated;

-- 1. Cadastro novo é sempre usuário comum. Admins são definidos por outro admin
--    (ou pela função de gestor).
CREATE OR REPLACE FUNCTION public.handle_new_user_role()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'user') ON CONFLICT (user_id, role) DO NOTHING;
  RETURN NEW;
END $$;

-- 2. Avisos.
DROP POLICY IF EXISTS "Autenticados veem avisos direcionados a eles" ON public.announcements;
CREATE POLICY "Autenticados veem avisos direcionados a eles" ON public.announcements
FOR SELECT TO authenticated USING (
  public.has_role(auth.uid(), 'admin') OR (
    public.is_approved(auth.uid())
    AND starts_at <= (now() AT TIME ZONE 'America/Manaus')::date
    AND (expires_at IS NULL OR expires_at >= (now() AT TIME ZONE 'America/Manaus')::date)
    AND (
      audience = 'todos'
      OR (audience = 'pessoa' AND target_user = auth.uid())
      OR (audience = 'setor' AND target_sector IN (SELECT p.sector FROM public.profiles p WHERE p.user_id = auth.uid()))
    )
  )
);

-- 4. Atestados: precisa estar aprovado e ativo para enviar e ler os próprios.
DROP POLICY IF EXISTS "Atestados: enviar na propria pasta" ON storage.objects;
CREATE POLICY "Atestados: enviar na propria pasta" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'atestados' AND (
  ((storage.foldername(name))[1] = auth.uid()::text AND public.is_approved(auth.uid()))
  OR public.has_role(auth.uid(), 'admin')));

DROP POLICY IF EXISTS "Atestados: ver propria pasta" ON storage.objects;
CREATE POLICY "Atestados: ver propria pasta" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'atestados' AND (
  ((storage.foldername(name))[1] = auth.uid()::text AND public.is_approved(auth.uid()))
  OR public.has_role(auth.uid(), 'admin')));

DROP POLICY IF EXISTS "Ver atestados" ON public.medical_certificates;
CREATE POLICY "Ver atestados" ON public.medical_certificates FOR SELECT TO authenticated
USING ((user_id = auth.uid() AND public.is_approved(auth.uid())) OR public.has_role(auth.uid(), 'admin'));

-- 4. O admin não desativa nem muda a aprovação da própria conta (evita se trancar fora
--    e "aprovar a si mesmo"). O resto da proteção do perfil continua igual à 0011.
CREATE OR REPLACE FUNCTION public.protect_profile_admin_fields()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(), 'admin') THEN
    IF TG_OP = 'INSERT' THEN
      NEW.approval_status := 'pendente';
      NEW.saturday_compensation := false;
      NEW.work_schedule_id := NULL;
    ELSE
      NEW.approval_status := OLD.approval_status;
      NEW.active := OLD.active;
      NEW.saturday_compensation := OLD.saturday_compensation;
      NEW.sector := OLD.sector;
      NEW.work_schedule_id := OLD.work_schedule_id;
    END IF;
  ELSIF TG_OP = 'UPDATE' AND auth.uid() IS NOT NULL AND NEW.user_id = auth.uid()
        AND (NEW.active IS DISTINCT FROM OLD.active OR NEW.approval_status IS DISTINCT FROM OLD.approval_status) THEN
    RAISE EXCEPTION 'Você não pode desativar nem mudar a aprovação da sua própria conta.';
  END IF;
  RETURN NEW;
END $$;

-- 3. O ranking pergunta sobre colegas, então usa a verificação interna.
CREATE OR REPLACE FUNCTION public.ranking_period(p_from date, p_to date)
RETURNS TABLE (
  user_id uuid, name text, sector text, saturday_compensation boolean,
  date date, expected_minutes integer,
  day_type text, total_minutes integer, late boolean, justified boolean,
  reward_points integer
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  caller uuid := auth.uid();
  users uuid[];
BEGIN
  IF caller IS NULL OR NOT public.is_approved(caller) THEN RAISE EXCEPTION 'Acesso não autorizado.'; END IF;
  IF p_from IS NULL OR p_to IS NULL OR p_to < p_from OR p_to - p_from > 62 THEN
    RAISE EXCEPTION 'Período inválido (máximo de 62 dias).';
  END IF;

  users := ARRAY(
    SELECT p.user_id FROM public.profiles p
    WHERE private.is_approved(p.user_id)
  );

  RETURN QUERY
  SELECT p.user_id, p.name::text, p.sector::text, coalesce(p.saturday_compensation, false),
         s.date, s.expected_minutes,
         r.day_type::text, coalesce(r.total_minutes, 0),
         -- Atraso: entrada depois da prevista + 10 min de tolerância (08:00 sem escala).
         coalesce(public.hhmm_to_minutes(r.entry1) > public.hhmm_to_minutes(coalesce(s.entry1, '08:00')) + 10, false),
         coalesce(nullif(btrim(r.justification), '') IS NOT NULL, false),
         coalesce(rw.points, 0)::integer
  FROM public.resolve_schedule_days(users, p_from, p_to) s
  JOIN public.profiles p ON p.user_id = s.user_id
  LEFT JOIN public.time_records r ON r.user_id = s.user_id AND r.date = s.date
  LEFT JOIN (
    SELECT x.user_id, sum(x.points) AS points FROM public.rewards x GROUP BY x.user_id
  ) rw ON rw.user_id = s.user_id
  ORDER BY p.name, s.date;
END $$;

REVOKE EXECUTE ON FUNCTION public.ranking_period(date, date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.ranking_period(date, date) TO authenticated;
