CREATE TYPE public.announcement_type AS ENUM ('aviso', 'comunicado', 'aniversario', 'folga', 'urgente');
CREATE TYPE public.announcement_audience AS ENUM ('todos', 'setor', 'pessoa');

CREATE TABLE public.announcements (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  title text NOT NULL,
  message text NOT NULL,
  type public.announcement_type NOT NULL DEFAULT 'aviso',
  pinned boolean NOT NULL DEFAULT false,
  audience public.announcement_audience NOT NULL DEFAULT 'todos',
  target_sector public.app_sector,
  target_user uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  starts_at date NOT NULL DEFAULT CURRENT_DATE,
  expires_at date,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.announcements TO authenticated;
GRANT ALL ON public.announcements TO service_role;

ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Autenticados veem avisos direcionados a eles"
ON public.announcements FOR SELECT TO authenticated
USING (
  audience = 'todos'
  OR (audience = 'pessoa' AND target_user = auth.uid())
  OR (audience = 'setor' AND target_sector IN (SELECT p.sector FROM public.profiles p WHERE p.user_id = auth.uid()))
  OR public.has_role(auth.uid(), 'admin')
);

CREATE POLICY "Admin cria avisos"
ON public.announcements FOR INSERT TO authenticated
WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admin edita avisos"
ON public.announcements FOR UPDATE TO authenticated
USING (public.has_role(auth.uid(), 'admin'))
WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admin remove avisos"
ON public.announcements FOR DELETE TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER update_announcements_updated_at
BEFORE UPDATE ON public.announcements
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX IF NOT EXISTS idx_announcements_starts_at ON public.announcements (starts_at DESC);
CREATE INDEX IF NOT EXISTS idx_time_records_user_date ON public.time_records (user_id, date);
CREATE INDEX IF NOT EXISTS idx_time_records_date ON public.time_records (date);
CREATE INDEX IF NOT EXISTS idx_tasks_assigned_to ON public.tasks (assigned_to);
CREATE INDEX IF NOT EXISTS idx_rewards_user_id ON public.rewards (user_id);