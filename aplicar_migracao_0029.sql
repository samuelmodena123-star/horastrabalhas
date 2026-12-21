-- PONTO FISCAL: migração 0029 (lançar férias de uma vez), para colar no SQL editor do Lovable Cloud.
-- Pré-requisito: migrações até 0028 aplicadas. Pode rodar de novo sem estragar nada.
-- Não apaga dados. Cria a tabela de férias e as funções register_vacation / cancel_vacation,
-- e faz o aviso automático de escala ficar quieto enquanto as férias são lançadas.

-- 0029: férias lançadas de uma vez, com mensagem automática ao colaborador.
--
-- Antes, a gestão marcava "Férias" dia por dia no ponto e, à parte, tirava a pessoa da escala.
-- Agora uma chamada só (register_vacation) faz tudo, dentro de uma transação:
--   1. em cada dia em que a pessoa trabalharia pela escala, grava o ponto como "Férias" (0h esperadas);
--   2. em todos os dias do período, grava o ajuste de escala "Folga (Férias)", para a Escala da equipe
--      e o plantão já mostrarem a pessoa fora;
--   3. manda UMA mensagem de boas férias só para ela, em vez de um aviso por dia de escala alterada.
-- Dias que já têm batida, atestado ou feriado não são mexidos: voltam na resposta para a gestão conferir.
-- cancel_vacation desfaz o que register_vacation fez.

-- 1. Tabela das férias ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.vacations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  start_date date NOT NULL,
  end_date date NOT NULL,
  note text CHECK (note IS NULL OR length(note) <= 200),
  announcement_id uuid REFERENCES public.announcements(id) ON DELETE SET NULL,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT vacations_dates CHECK (end_date >= start_date AND end_date - start_date < 60)
);
CREATE INDEX IF NOT EXISTS vacations_user_idx ON public.vacations (user_id, start_date);

ALTER TABLE public.vacations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Férias: cada um vê as suas, a gestão vê todas" ON public.vacations;
CREATE POLICY "Férias: cada um vê as suas, a gestão vê todas" ON public.vacations FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
-- Gravar e apagar só pelas funções abaixo (que fazem o resto junto).
REVOKE ALL ON public.vacations FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.vacations FROM authenticated;
GRANT SELECT ON public.vacations TO authenticated;

-- 2. Aviso de mudança de escala: fica quieto enquanto as férias são lançadas -------------
CREATE OR REPLACE FUNCTION public.notify_schedule_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  today date := (now() AT TIME ZONE 'America/Manaus')::date;
  row_data record;
  target uuid;
  first_day date;
  last_day date;
  v_title text;
  v_body text;
  template text;
BEGIN
  -- Mudança feita fora do app (SQL editor, scripts): não avisa ninguém.
  IF auth.uid() IS NULL THEN RETURN NULL; END IF;
  -- Férias lançadas de uma vez (0029): o colaborador recebe uma mensagem só, não uma por dia.
  IF current_setting('app.lancando_ferias', true) = 'on' THEN RETURN NULL; END IF;
  IF TG_OP = 'DELETE' THEN row_data := OLD; ELSE row_data := NEW; END IF;
  target := row_data.user_id;
  -- Colaborador sendo apagado (as escalas dele saem junto): não há para quem avisar.
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE user_id = target) THEN RETURN NULL; END IF;

  IF TG_TABLE_NAME = 'schedule_weeks' THEN
    first_day := row_data.week_start;
    last_day := row_data.week_start + 6;
    v_title := 'Escala: semana de ' || to_char(first_day, 'DD/MM');
    IF TG_OP = 'DELETE' THEN
      v_body := 'A semana de ' || to_char(first_day, 'DD/MM') || ' a ' || to_char(last_day, 'DD/MM') || ' voltou para a sua escala padrão.';
    ELSE
      SELECT name INTO template FROM public.work_schedules WHERE id = NEW.schedule_id;
      v_body := 'Na semana de ' || to_char(first_day, 'DD/MM') || ' a ' || to_char(last_day, 'DD/MM')
           || ' você segue a escala "' || coalesce(template, 'definida pela gestão') || '". Confira os dias em Minha escala.';
    END IF;
  ELSE
    first_day := row_data.date;
    last_day := row_data.date;
    v_title := 'Escala: dia ' || to_char(first_day, 'DD/MM');
    IF TG_OP = 'DELETE' THEN
      v_body := 'O ajuste do dia ' || to_char(first_day, 'DD/MM') || ' foi removido: vale a sua escala normal.';
    ELSIF NOT NEW.works THEN
      v_body := 'Folga no dia ' || to_char(first_day, 'DD/MM') || coalesce(' (' || nullif(btrim(NEW.note), '') || ')', '') || '.';
    ELSE
      v_body := 'No dia ' || to_char(first_day, 'DD/MM') || ' seu horário é ' || NEW.entry1 || '–' || NEW.exit1
           || coalesce(' e ' || NEW.entry2 || '–' || NEW.exit2, '')
           || coalesce(' (' || nullif(btrim(NEW.note), '') || ')', '') || '.';
    END IF;
  END IF;

  -- Mudança em dia que já passou não precisa de aviso.
  IF last_day < today THEN RETURN NULL; END IF;

  -- Um aviso por semana/dia: a mudança mais recente substitui a anterior.
  DELETE FROM public.announcements
   WHERE audience = 'pessoa' AND target_user = target AND announcements.title = v_title;
  INSERT INTO public.announcements (title, message, type, audience, target_user, starts_at, expires_at, created_by)
  VALUES (v_title, v_body, 'folga', 'pessoa', target, today, last_day, auth.uid());
  RETURN NULL;
END $$;
REVOKE EXECUTE ON FUNCTION public.notify_schedule_change() FROM public, anon, authenticated;

-- 3. Lançar férias ------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.register_vacation(p_user uuid, p_start date, p_end date, p_note text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  today date := (now() AT TIME ZONE 'America/Manaus')::date;
  d record;
  marked integer := 0;
  skipped date[] := '{}';
  back date;
  v_id uuid;
  v_ann uuid;
  v_msg text;
BEGIN
  IF auth.uid() IS NULL OR NOT private.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Apenas a gestão lança férias.';
  END IF;
  IF p_start IS NULL OR p_end IS NULL OR p_end < p_start THEN
    RAISE EXCEPTION 'Confira as datas: o último dia não pode vir antes do primeiro.';
  END IF;
  IF p_end - p_start >= 60 THEN
    RAISE EXCEPTION 'Lance no máximo 60 dias de cada vez.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE user_id = p_user) THEN
    RAISE EXCEPTION 'Colaborador não encontrado.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.vacations v WHERE v.user_id = p_user
             AND daterange(v.start_date, v.end_date, '[]') && daterange(p_start, p_end, '[]')) THEN
    RAISE EXCEPTION 'Já há férias lançadas para essa pessoa nesse período.';
  END IF;

  -- Só nesta transação: o gatilho de aviso de escala não cria um aviso por dia.
  PERFORM set_config('app.lancando_ferias', 'on', true);

  FOR d IN SELECT s.date, s.works FROM public.resolve_schedule_days(ARRAY[p_user], p_start, p_end) s ORDER BY s.date LOOP
    -- Dia com batida, atestado, feriado ou compensação já lançado: não mexe, só avisa a gestão.
    IF EXISTS (SELECT 1 FROM public.time_records t WHERE t.user_id = p_user AND t.date = d.date
               AND (coalesce(t.entry1, t.exit1, t.entry2, t.exit2) IS NOT NULL OR t.day_type NOT IN ('work', 'saturday', 'vacation'))) THEN
      skipped := skipped || d.date;
      CONTINUE;
    END IF;
    IF d.works THEN
      INSERT INTO public.time_records (user_id, date, day_type, total_minutes, observation)
      VALUES (p_user, d.date, 'vacation', 0, 'Férias')
      ON CONFLICT (user_id, date) DO UPDATE SET day_type = 'vacation', total_minutes = 0, observation = 'Férias';
      marked := marked + 1;
    END IF;
    PERFORM private.set_override(p_user, d.date, false, NULL, NULL, NULL, NULL, 'Férias');
  END LOOP;

  -- Dia da volta: o primeiro dia de trabalho depois das férias (procura até 3 semanas adiante).
  SELECT min(s.date) INTO back FROM public.resolve_schedule_days(ARRAY[p_user], p_end + 1, p_end + 21) s WHERE s.works;

  -- Mensagem só para a pessoa, visível desde hoje até o fim das férias.
  IF p_end >= today THEN
    v_msg := 'Suas férias vão de ' || to_char(p_start, 'DD/MM') || ' a ' || to_char(p_end, 'DD/MM/YYYY') || '. '
          || 'Aproveite para descansar e curtir esses dias! Nesse período o app não cobra batida.'
          || coalesce(' Na volta, dia ' || to_char(back, 'DD/MM') || ', sua escala segue normal.', '');
    INSERT INTO public.announcements (title, message, type, audience, target_user, starts_at, expires_at, created_by)
    VALUES ('Boas férias!', v_msg, 'folga', 'pessoa', p_user, today, p_end, auth.uid())
    RETURNING id INTO v_ann;
  END IF;

  INSERT INTO public.vacations (user_id, start_date, end_date, note, announcement_id, created_by)
  VALUES (p_user, p_start, p_end, nullif(btrim(left(p_note, 200)), ''), v_ann, auth.uid())
  RETURNING id INTO v_id;

  RETURN jsonb_build_object('id', v_id, 'marked', marked, 'skipped', to_jsonb(skipped), 'back', back, 'announced', v_ann IS NOT NULL);
END $$;
REVOKE EXECUTE ON FUNCTION public.register_vacation(uuid, date, date, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.register_vacation(uuid, date, date, text) TO authenticated;

-- 4. Cancelar férias (desfaz o lançamento) ------------------------------------------------
CREATE OR REPLACE FUNCTION public.cancel_vacation(p_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v public.vacations%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR NOT private.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Apenas a gestão cancela férias.';
  END IF;
  SELECT * INTO v FROM public.vacations WHERE id = p_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Férias não encontradas.'; END IF;

  PERFORM set_config('app.lancando_ferias', 'on', true);
  -- Só o que o lançamento criou: dias "Férias" sem batida e ajustes de escala com a nota "Férias".
  DELETE FROM public.time_records
   WHERE user_id = v.user_id AND date BETWEEN v.start_date AND v.end_date
     AND day_type = 'vacation' AND coalesce(entry1, exit1, entry2, exit2) IS NULL;
  DELETE FROM public.schedule_overrides
   WHERE user_id = v.user_id AND date BETWEEN v.start_date AND v.end_date
     AND NOT works AND note = 'Férias';
  IF v.announcement_id IS NOT NULL THEN
    DELETE FROM public.announcements WHERE id = v.announcement_id;
  END IF;
  DELETE FROM public.vacations WHERE id = p_id;
END $$;
REVOKE EXECUTE ON FUNCTION public.cancel_vacation(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.cancel_vacation(uuid) TO authenticated;

-- 5. Escala da equipe: dia de férias aparece como "ferias" ------------------------------
-- Assim a tela mostra "de férias até tal dia" numa linha só, e não uma folga por dia.
-- Mesma assinatura da 0027 (com a função de cada um), só muda a coluna source.
CREATE OR REPLACE FUNCTION public.team_schedule(p_from date, p_to date)
RETURNS TABLE (user_id uuid, name text, sector text, date date, works boolean, source text)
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
  SELECT s.user_id, p.name::text, p.sector::text, s.date, coalesce(s.works, false),
         CASE WHEN EXISTS (SELECT 1 FROM public.vacations v
                           WHERE v.user_id = s.user_id AND s.date BETWEEN v.start_date AND v.end_date)
              THEN 'ferias' ELSE s.source END
  FROM public.resolve_schedule_days(users, p_from, p_to) s
  JOIN public.profiles p ON p.user_id = s.user_id
  ORDER BY s.date, p.name;
END $$;
REVOKE EXECUTE ON FUNCTION public.team_schedule(date, date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.team_schedule(date, date) TO authenticated;

-- 6. Status do banco -----------------------------------------------------------------------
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
    '0026', to_regclass('public.schedule_requests') IS NOT NULL,
    '0027', exists(SELECT 1 FROM pg_proc WHERE proname = 'team_schedule' AND 'sector' = ANY (proargnames)),
    '0028', to_regclass('public.workweek_history') IS NOT NULL,
    '0029', to_regclass('public.vacations') IS NOT NULL
  );
END $$;
REVOKE EXECUTE ON FUNCTION public.db_status() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.db_status() TO authenticated;

NOTIFY pgrst, 'reload schema';

-- Conferência: deve vir "true".
SELECT to_regclass('public.vacations') IS NOT NULL
   AND exists(SELECT 1 FROM pg_proc WHERE proname = 'register_vacation')
   AND exists(SELECT 1 FROM pg_proc WHERE proname = 'cancel_vacation')
   AND exists(SELECT 1 FROM pg_proc WHERE proname = 'notify_schedule_change' AND prosrc LIKE '%app.lancando_ferias%') AS "0029";
