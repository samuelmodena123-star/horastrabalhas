-- Apagar colaborador (só administrador).
--
-- Por que uma função no banco e não vários DELETE no app: são várias tabelas, e algumas
-- (atestados, punições, premiações, tarefas) não estão ligadas a auth.users, então não
-- seriam apagadas em cascata. Aqui tudo acontece numa transação só: ou apaga tudo, ou nada.
--
-- Por último tenta apagar o login (auth.users), o que leva junto por cascata o perfil,
-- os registros de ponto, os papéis e as escalas. Se o banco não permitir mexer em
-- auth.users, os dados do app já foram removidos e o login fica sem perfil nem papel,
-- portanto sem acesso a nada; a função avisa isso no retorno (login_removido = false).
-- Os arquivos de atestado no Storage são removidos pelo app, que recebe a lista de caminhos.
CREATE OR REPLACE FUNCTION public.admin_delete_employee(p_user_id uuid)
RETURNS TABLE (arquivos text[], login_removido boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  files text[];
  removed boolean := true;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Apenas o administrador apaga colaboradores.';
  END IF;
  IF p_user_id = auth.uid() THEN
    RAISE EXCEPTION 'Você não pode apagar a sua própria conta.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE user_id = p_user_id) THEN
    RAISE EXCEPTION 'Colaborador não encontrado.';
  END IF;

  SELECT coalesce(array_agg(file_path) FILTER (WHERE file_path IS NOT NULL), '{}')
    INTO files FROM public.medical_certificates WHERE user_id = p_user_id;

  DELETE FROM public.medical_certificates WHERE user_id = p_user_id;
  DELETE FROM public.penalties WHERE user_id = p_user_id;
  DELETE FROM public.rewards WHERE user_id = p_user_id;
  DELETE FROM public.tasks WHERE assigned_to = p_user_id;
  DELETE FROM public.time_records WHERE user_id = p_user_id;
  DELETE FROM public.user_roles WHERE user_id = p_user_id;
  DELETE FROM public.profiles WHERE user_id = p_user_id;

  BEGIN
    DELETE FROM auth.users WHERE id = p_user_id;
  EXCEPTION WHEN insufficient_privilege THEN
    removed := false;
  END;

  RETURN QUERY SELECT files, removed;
END $$;

REVOKE EXECUTE ON FUNCTION public.admin_delete_employee(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_delete_employee(uuid) TO authenticated;
