DROP POLICY IF EXISTS "Autenticados podem ver tarefas" ON public.tasks;
CREATE POLICY "Ver proprias tarefas" ON public.tasks FOR SELECT TO authenticated
USING (assigned_to = auth.uid() OR public.has_role(auth.uid(), 'admin'::public.app_role));
DROP POLICY IF EXISTS "Autenticados podem ver premiacoes" ON public.rewards;
CREATE POLICY "Ver proprias premiacoes" ON public.rewards FOR SELECT TO authenticated
USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'::public.app_role));
DROP POLICY IF EXISTS "Autenticados leem config" ON public.app_settings;
CREATE POLICY "Aprovados leem config" ON public.app_settings FOR SELECT TO authenticated
USING (public.is_approved(auth.uid()) OR public.has_role(auth.uid(), 'admin'::public.app_role));