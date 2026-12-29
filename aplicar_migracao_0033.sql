-- PONTO FISCAL: migração 0033 (pedido de ajuste não apaga batida), para colar no SQL editor do Lovable Cloud.
-- Pré-requisito: migrações até 0032 aplicadas. Pode rodar de novo sem estragar nada. Não apaga dados.

-- 0033: pedido de ajuste no meio do dia.
--
-- Antes, aprovar um pedido trocava as quatro batidas pelas do pedido. Se a pessoa pedisse para
-- corrigir a entrada às 13h e batesse a saída às 18h, a gestão aprovando às 18h30 apagava a saída
-- (o pedido tinha a saída em branco). Agora horário em branco no pedido mantém o que está no ponto.
-- Só muda a função de resposta; nenhum dado é alterado ao aplicar.

CREATE OR REPLACE FUNCTION public.review_adjustment(p_request_id uuid, p_approve boolean, p_note text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  caller uuid := auth.uid();
  req public.adjustment_requests%ROWTYPE;
  pairs integer;
  cur_e1 text; cur_x1 text; cur_e2 text; cur_x2 text;
  e1 text; x1 text; e2 text; x2 text;
BEGIN
  IF caller IS NULL OR NOT private.has_role(caller, 'admin') THEN
    RAISE EXCEPTION 'Apenas a gestão responde pedidos de ajuste.';
  END IF;
  SELECT * INTO req FROM public.adjustment_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Pedido não encontrado.'; END IF;
  IF req.status <> 'pendente' THEN RAISE EXCEPTION 'Este pedido já foi respondido.'; END IF;

  IF p_approve THEN
    -- 0033: horário deixado em branco no pedido fica como está no ponto. Assim um pedido feito no
    -- meio do dia (ex.: corrigir a entrada) não apaga a saída batida depois que o pedido foi enviado.
    SELECT entry1, exit1, entry2, exit2 INTO cur_e1, cur_x1, cur_e2, cur_x2
      FROM public.time_records WHERE user_id = req.user_id AND date = req.date FOR UPDATE;
    e1 := coalesce(req.entry1, cur_e1); x1 := coalesce(req.exit1, cur_x1);
    e2 := coalesce(req.entry2, cur_e2); x2 := coalesce(req.exit2, cur_x2);
    -- Minutos trabalhados pelos pares entrada/saída (igual ao app).
    pairs := coalesce(CASE WHEN e1 IS NOT NULL AND x1 IS NOT NULL
               THEN ((extract(epoch FROM x1::time - e1::time) / 60)::integer + 1440) % 1440 END, 0)
           + coalesce(CASE WHEN e2 IS NOT NULL AND x2 IS NOT NULL
               THEN ((extract(epoch FROM x2::time - e2::time) / 60)::integer + 1440) % 1440 END, 0);
    -- Corrige o dia como admin: as regras de batida (trigger) continuam valendo.
    INSERT INTO public.time_records (user_id, date, day_type, entry1, exit1, entry2, exit2, total_minutes)
    VALUES (req.user_id, req.date, CASE WHEN extract(dow FROM req.date) = 6 THEN 'saturday' ELSE 'work' END,
            e1, x1, e2, x2, pairs)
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

-- Status do banco (tela da gestão).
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
    '0033', exists(SELECT 1 FROM pg_proc WHERE proname = 'review_adjustment' AND prosrc LIKE '%cur_x2%')
  );
END $$;
REVOKE EXECUTE ON FUNCTION public.db_status() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.db_status() TO authenticated;

NOTIFY pgrst, 'reload schema';

-- Conferência: deve vir "true".
SELECT exists(SELECT 1 FROM pg_proc WHERE proname = 'review_adjustment' AND prosrc LIKE '%cur_x2%') AS "0033";
