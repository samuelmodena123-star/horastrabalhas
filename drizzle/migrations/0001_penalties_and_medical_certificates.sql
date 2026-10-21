CREATE TABLE public.penalties (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  kind text NOT NULL DEFAULT 'advertencia',
  reason text NOT NULL,
  points integer NOT NULL DEFAULT 0,
  occurred_on date NOT NULL DEFAULT CURRENT_DATE,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.penalties TO authenticated;
GRANT ALL ON public.penalties TO service_role;
ALTER TABLE public.penalties ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Colaborador ve proprias punicoes" ON public.penalties FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "Admin gerencia punicoes" ON public.penalties FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE INDEX idx_penalties_user ON public.penalties(user_id);

CREATE TABLE public.medical_certificates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  start_date date NOT NULL,
  end_date date NOT NULL,
  file_path text NOT NULL,
  note text,
  status text NOT NULL DEFAULT 'pendente',
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.medical_certificates TO authenticated;
GRANT ALL ON public.medical_certificates TO service_role;
ALTER TABLE public.medical_certificates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Ver atestados" ON public.medical_certificates FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "Enviar proprio atestado" ON public.medical_certificates FOR INSERT TO authenticated WITH CHECK ((user_id = auth.uid() AND status = 'pendente') OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "Admin atualiza atestados" ON public.medical_certificates FOR UPDATE TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Admin remove atestados" ON public.medical_certificates FOR DELETE TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE INDEX idx_medcert_user ON public.medical_certificates(user_id);

CREATE POLICY "Atestados: enviar na propria pasta" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'atestados' AND ((storage.foldername(name))[1] = auth.uid()::text OR public.has_role(auth.uid(),'admin')));
CREATE POLICY "Atestados: ver propria pasta" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'atestados' AND ((storage.foldername(name))[1] = auth.uid()::text OR public.has_role(auth.uid(),'admin')));
CREATE POLICY "Atestados: admin remove" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'atestados' AND public.has_role(auth.uid(),'admin'));