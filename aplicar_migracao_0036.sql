-- PONTO FISCAL: migração 0036 (correções de segurança), para colar no SQL editor do Lovable Cloud.
-- Pré-requisito: migrações até 0035 aplicadas. Pode rodar de novo sem estragar nada. Não apaga dados.

-- 0036: correções de segurança apontadas pela verificação do Lovable.
--
-- 1. Batida com a hora de agora: o colaborador só registra batida nova com o horário atual
--    (folga de 5 minutos para relógio de celular adiantado ou atrasado). Antes, quem mexesse nas
--    ferramentas do navegador podia mandar "08:00" às 9h. Correção dentro do prazo também não volta
--    para antes do momento da batida. Horário diferente = pedido de ajuste, que a gestão aprova.
--    A gestão continua lançando qualquer horário.
-- 2. Quem foi desativado (ou ainda não foi aprovado) deixa de ler e mexer nos próprios dados:
--    as regras "é a própria pessoa" passam a ser "é a própria pessoa e está aprovada e ativa".
--    Ficam de fora, de propósito: ler o próprio perfil e o próprio papel (o app precisa deles para
--    mostrar "Acesso não liberado") e remover o próprio aparelho das notificações.
-- 3. Atestado enviado pelo colaborador chega sem "revisado por/em" (só a gestão revisa).
--
-- A gestão continua com poder total, como decidido.

-- 1. Batidas
CREATE OR REPLACE FUNCTION public.guard_progressive_punches() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  admin_user boolean := public.has_role(auth.uid(), 'admin');
  fields text[] := ARRAY['entry1','exit1','entry2','exit2'];
  f text; v text; previous_value text; previous_min integer := -1; minute_value integer;
  tolerance integer; added integer := 0; limit_count integer; seen_empty boolean := false;
  stamps jsonb := '{}'::jsonb; old_json jsonb; new_json jsonb;
  presence integer; break_minutes integer; scheduled_punches integer;
  -- 0036: minuto atual no fuso do ponto e folga para relógio de celular adiantado/atrasado.
  now_min integer := extract(hour FROM now() AT TIME ZONE 'America/Manaus')::integer*60 + extract(minute FROM now() AT TIME ZONE 'America/Manaus')::integer;
  slack constant integer := 5; stamp_min integer;
BEGIN
  SELECT punch_edit_tolerance_minutes INTO tolerance FROM public.app_settings WHERE id=1;
  IF TG_OP='UPDATE' THEN stamps:=OLD.punch_recorded_at; old_json:=to_jsonb(OLD); END IF;
  new_json:=to_jsonb(NEW);
  IF NOT coalesce(admin_user,false) THEN
    IF NEW.user_id IS DISTINCT FROM auth.uid() OR NOT public.is_approved(auth.uid()) OR NEW.date IS DISTINCT FROM (now() AT TIME ZONE 'America/Manaus')::date THEN
      RAISE EXCEPTION 'Você só pode registrar batidas do próprio dia.';
    END IF;
    IF TG_OP='UPDATE' AND (NEW.id IS DISTINCT FROM OLD.id OR NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.date IS DISTINCT FROM OLD.date OR NEW.day_type IS DISTINCT FROM OLD.day_type OR NEW.observation IS DISTINCT FROM OLD.observation OR NEW.justification IS DISTINCT FROM OLD.justification OR NEW.created_at IS DISTINCT FROM OLD.created_at) THEN
      RAISE EXCEPTION 'Apenas administradores alteram os dados do registro.';
    END IF;
    IF TG_OP='INSERT' AND NEW.justification IS NOT NULL THEN RAISE EXCEPTION 'Apenas administradores justificam registros.'; END IF;
  END IF;
  SELECT s.punches INTO scheduled_punches FROM public.resolve_schedule_days(ARRAY[NEW.user_id], NEW.date, NEW.date) s;
  limit_count:=CASE WHEN NEW.day_type IN ('work','saturday','holiday_work') THEN coalesce(scheduled_punches, 4) ELSE 0 END;
  FOR i IN 1..4 LOOP
    f:=fields[i]; v:=nullif(new_json->>f,''); previous_value:=CASE WHEN TG_OP='UPDATE' THEN nullif(old_json->>f,'') ELSE NULL END;
    IF NOT coalesce(admin_user,false) THEN
      IF v IS NOT NULL THEN
        IF i>limit_count OR v !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' OR seen_empty THEN RAISE EXCEPTION 'Preencha as batidas em ordem, com horários válidos.'; END IF;
        minute_value:=split_part(v,':',1)::integer*60+split_part(v,':',2)::integer;
        IF minute_value<previous_min THEN RAISE EXCEPTION 'Os horários devem estar em ordem cronológica.'; END IF;
        previous_min:=minute_value;
      ELSE seen_empty:=true; END IF;
      IF previous_value IS NOT NULL AND v IS DISTINCT FROM previous_value THEN
        IF v IS NULL OR tolerance IS NULL OR tolerance=0 OR NOT (stamps ? f) OR now() >= (stamps->>f)::timestamptz + make_interval(mins=>tolerance) THEN
          RAISE EXCEPTION 'Prazo de correção encerrado. Solicite ao administrador.';
        END IF;
        -- 0036: a correção não pode ir para antes do momento em que a batida foi feita (menos a folga)
        -- nem para o futuro. Para um horário mais antigo, o caminho é o pedido de ajuste.
        stamp_min := extract(hour FROM (stamps->>f)::timestamptz AT TIME ZONE 'America/Manaus')::integer*60
                   + extract(minute FROM (stamps->>f)::timestamptz AT TIME ZONE 'America/Manaus')::integer;
        IF minute_value < stamp_min - slack OR minute_value > now_min + slack THEN
          RAISE EXCEPTION 'A correção precisa ficar perto do horário em que a batida foi feita. Para outro horário, use Solicitar ajuste.';
        END IF;
      END IF;
      -- 0036: batida nova vale a hora de agora (com a folga). Quem esqueceu de bater pede ajuste.
      IF previous_value IS NULL AND v IS NOT NULL AND abs(minute_value - now_min) > slack THEN
        RAISE EXCEPTION 'O horário da batida precisa ser o de agora. Se esqueceu de bater, use Solicitar ajuste.';
      END IF;
    END IF;
    IF previous_value IS NULL AND v IS NOT NULL THEN added:=added+1; stamps:=jsonb_set(stamps,ARRAY[f],to_jsonb(now())); END IF;
  END LOOP;
  IF NOT coalesce(admin_user,false) THEN
    IF added>1 OR (TG_OP='INSERT' AND limit_count>0 AND added<>1) THEN RAISE EXCEPTION 'Registre uma batida por vez.'; END IF;
  END IF;
  NEW.punch_recorded_at:=stamps;
  NEW.total_minutes:=0;
  IF NEW.day_type IN ('work','saturday','holiday_work') AND nullif(NEW.entry1,'') IS NOT NULL AND nullif(NEW.exit1,'') IS NOT NULL THEN
    NEW.total_minutes:=greatest(0,public.hhmm_to_minutes(NEW.exit1)-public.hhmm_to_minutes(NEW.entry1));
    IF nullif(NEW.entry2,'') IS NOT NULL AND nullif(NEW.exit2,'') IS NOT NULL THEN
      presence:=public.hhmm_to_minutes(NEW.exit2)-public.hhmm_to_minutes(NEW.entry1);
      break_minutes:=public.hhmm_to_minutes(NEW.entry2)-public.hhmm_to_minutes(NEW.exit1);
      NEW.total_minutes:=greatest(0,presence-greatest(60,break_minutes));
    END IF;
  END IF;
  NEW.updated_at:=now();
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.guard_progressive_punches() FROM public, anon, authenticated;

-- 2. Só quem está aprovado e ativo lê e mexe nos próprios dados (a gestão continua vendo tudo).
ALTER POLICY "Colaborador cancela pedido pendente" ON public.adjustment_requests
  USING ((user_id = auth.uid() AND public.is_approved(auth.uid())) AND status = 'pendente');
ALTER POLICY "Colaborador vê os próprios pedidos" ON public.adjustment_requests
  USING ((user_id = auth.uid() AND public.is_approved(auth.uid())) OR public.has_role(auth.uid(), 'admin'));
ALTER POLICY "Leitura: cada um vê a sua, a gestão vê todas" ON public.announcement_reads
  USING ((user_id = auth.uid() AND public.is_approved(auth.uid())) OR public.has_role(auth.uid(), 'admin'));
ALTER POLICY "Leitura: marcar aviso visível como lido" ON public.announcement_reads
  WITH CHECK (user_id = auth.uid() AND public.is_approved(auth.uid()) AND EXISTS (SELECT 1 FROM public.announcements a WHERE a.id = announcement_reads.announcement_id));
ALTER POLICY "Aniversário: a própria pessoa e a gestão corrigem" ON public.birthdays
  USING ((user_id = auth.uid() AND public.is_approved(auth.uid())) OR public.has_role(auth.uid(), 'admin'))
  WITH CHECK ((user_id = auth.uid() AND public.is_approved(auth.uid())) OR public.has_role(auth.uid(), 'admin'));
ALTER POLICY "Aniversário: a própria pessoa e a gestão gravam" ON public.birthdays
  WITH CHECK ((user_id = auth.uid() AND public.is_approved(auth.uid())) OR public.has_role(auth.uid(), 'admin'));
ALTER POLICY "Aniversário: a própria pessoa e a gestão veem" ON public.birthdays
  USING ((user_id = auth.uid() AND public.is_approved(auth.uid())) OR public.has_role(auth.uid(), 'admin'));
ALTER POLICY "Cada um vê os acertos do próprio banco" ON public.hour_bank_adjustments
  USING ((user_id = auth.uid() AND public.is_approved(auth.uid())) OR public.has_role(auth.uid(), 'admin'));
ALTER POLICY "Users can update their own profile" ON public.profiles
  USING (auth.uid() = user_id AND public.is_approved(auth.uid()));
ALTER POLICY "Ver proprias premiacoes" ON public.rewards
  USING ((user_id = auth.uid() AND public.is_approved(auth.uid())) OR public.has_role(auth.uid(), 'admin'));
ALTER POLICY "Ver proprios ajustes de escala" ON public.schedule_overrides
  USING ((user_id = auth.uid() AND public.is_approved(auth.uid())) OR public.has_role(auth.uid(), 'admin'));
ALTER POLICY "Pedidos de escala: colaborador cancela o pendente" ON public.schedule_requests
  USING ((user_id = auth.uid() AND public.is_approved(auth.uid())) AND status = 'pendente');
ALTER POLICY "Pedidos de escala: quem pediu, o colega e a gestão veem" ON public.schedule_requests
  USING (((user_id = auth.uid() OR swap_with = auth.uid()) AND public.is_approved(auth.uid())) OR public.has_role(auth.uid(), 'admin'));
ALTER POLICY "Ver propria escala semanal" ON public.schedule_weeks
  USING ((user_id = auth.uid() AND public.is_approved(auth.uid())) OR public.has_role(auth.uid(), 'admin'));
ALTER POLICY "Responsavel atualiza propria tarefa" ON public.tasks
  USING (assigned_to = auth.uid() AND public.is_approved(auth.uid()))
  WITH CHECK (assigned_to = auth.uid() AND public.is_approved(auth.uid()));
ALTER POLICY "Ver proprias tarefas" ON public.tasks
  USING ((assigned_to = auth.uid() AND public.is_approved(auth.uid())) OR public.has_role(auth.uid(), 'admin'));
ALTER POLICY "Cada um lê o histórico do próprio ponto" ON public.time_record_history
  USING ((user_id = auth.uid() AND public.is_approved(auth.uid())) OR public.has_role(auth.uid(), 'admin'));
ALTER POLICY "Users can read own records" ON public.time_records
  USING ((user_id = auth.uid() AND public.is_approved(auth.uid())) OR public.has_role(auth.uid(), 'admin'));
ALTER POLICY "Férias: cada um vê as suas, a gestão vê todas" ON public.vacations
  USING ((user_id = auth.uid() AND public.is_approved(auth.uid())) OR public.has_role(auth.uid(), 'admin'));

-- 3. Atestado do colaborador chega pendente e sem revisão preenchida.
ALTER POLICY "Enviar proprio atestado" ON public.medical_certificates
  WITH CHECK ((user_id = auth.uid() AND public.is_approved(auth.uid()) AND status = 'pendente' AND reviewed_by IS NULL AND reviewed_at IS NULL)
              OR public.has_role(auth.uid(), 'admin'));

-- Status do banco: igual à 0035, mais a 0036.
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
    '0029', to_regclass('public.vacations') IS NOT NULL,
    '0030', to_regclass('public.holidays') IS NOT NULL,
    '0031', to_regclass('public.birthdays') IS NOT NULL,
    '0032', exists(SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'hour_tracking'),
    '0033', exists(SELECT 1 FROM pg_proc WHERE proname = 'review_adjustment' AND prosrc LIKE '%cur_x2%'),
    '0034', to_regclass('public.sector_settings') IS NOT NULL,
    '0035', exists(SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'manages_users'),
    '0036', exists(SELECT 1 FROM pg_proc WHERE proname = 'guard_progressive_punches' AND prosrc LIKE '%now_min%')
  );
END $$;
REVOKE EXECUTE ON FUNCTION public.db_status() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.db_status() TO authenticated;

NOTIFY pgrst, 'reload schema';

-- Conferência: deve vir "true".
SELECT exists(SELECT 1 FROM pg_proc WHERE proname = 'guard_progressive_punches' AND prosrc LIKE '%now_min%') AS "0036";
