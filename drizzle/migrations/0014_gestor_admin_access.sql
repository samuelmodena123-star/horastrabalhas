-- Gestor(a) / Supervisor(a) tem todos os acessos do admin.
--
-- O acesso de admin no banco vem de uma linha 'admin' em user_roles (has_role / is_admin),
-- e todas as regras de segurança (RLS) já olham para ela. Em vez de mexer em cada regra,
-- um gatilho mantém essa linha em dia conforme o perfil:
--   função 'gestor' + cadastro aprovado + acesso ativo  → ganha o papel admin;
--   deixou de cumprir isso (trocou de função, foi desativado ou recusado) → perde o papel.
-- Só um admin consegue mudar setor, aprovação e "ativo" (protect_profile_admin_fields),
-- então um funcionário não consegue se promover sozinho.

-- 1. No cadastro, ninguém escolhe ser gestor: se vier 'gestor', vira assistente.
--    A função de gestor só é dada depois, por um admin, na tela Colaboradores.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE requested text := COALESCE(NEW.raw_user_meta_data->>'sector', 'assistente_administrativo');
BEGIN
  IF requested = 'gestor' THEN requested := 'assistente_administrativo'; END IF;
  INSERT INTO public.profiles (user_id, name, sector)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'name', ''), requested::public.app_sector);
  RETURN NEW;
END $$;

-- 2. Sincroniza o papel admin com a função de gestor.
CREATE OR REPLACE FUNCTION public.sync_gestor_admin_role()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  is_gestor_now boolean := NEW.sector::text = 'gestor' AND NEW.approval_status = 'aprovado' AND NEW.active;
  was_gestor boolean := TG_OP = 'UPDATE' AND OLD.sector::text = 'gestor' AND OLD.approval_status = 'aprovado' AND OLD.active;
BEGIN
  IF is_gestor_now THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.user_id, 'admin') ON CONFLICT (user_id, role) DO NOTHING;
  ELSIF was_gestor THEN
    DELETE FROM public.user_roles WHERE user_id = NEW.user_id AND role = 'admin';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS sync_gestor_admin_role ON public.profiles;
CREATE TRIGGER sync_gestor_admin_role
  AFTER INSERT OR UPDATE OF sector, approval_status, active ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.sync_gestor_admin_role();

-- 3. Quem já estiver como gestor aprovado e ativo recebe o papel agora.
INSERT INTO public.user_roles (user_id, role)
SELECT user_id, 'admin' FROM public.profiles
WHERE sector::text = 'gestor' AND approval_status = 'aprovado' AND active
ON CONFLICT (user_id, role) DO NOTHING;
