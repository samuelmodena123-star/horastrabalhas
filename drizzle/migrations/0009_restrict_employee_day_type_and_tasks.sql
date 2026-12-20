-- Fecha quatro brechas em que o funcionário (não admin) conseguia, pela tela ou pela API:
--   1. lançar atestado, feriado, férias ou compensação no próprio dia, abonando a falta sozinho;
--   2. registrar um dia útil como "sábado" (sem desconto de almoço) ou vice-versa;
--   3. alterar pontos, título, responsável etc. da própria tarefa, ou marcá-la como aprovada;
--   4. ativar a compensação de sábado ou trocar o setor no próprio perfil.
-- auth.uid() nulo significa acesso do servidor (service_role / editor SQL), que segue liberado.

-- 1 e 2: o tipo do dia de um funcionário é sempre o da agenda normal.
-- Atestado, feriado, férias, compensação e feriado trabalhado ficam com o administrador.
-- Só o INSERT precisa disso: no UPDATE, guard_progressive_punches já impede o funcionário de mudar day_type.
CREATE OR REPLACE FUNCTION public.guard_employee_day_type() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin') THEN
    RETURN NEW;
  END IF;
  IF NEW.day_type IS DISTINCT FROM (CASE WHEN extract(isodow FROM NEW.date) = 6 THEN 'saturday' ELSE 'work' END) THEN
    RAISE EXCEPTION 'O tipo do dia segue a agenda (dia útil ou sábado). Atestado, feriado, férias e compensação são lançados pelo administrador.';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER guard_employee_day_type BEFORE INSERT ON public.time_records
FOR EACH ROW EXECUTE FUNCTION public.guard_employee_day_type();
REVOKE EXECUTE ON FUNCTION public.guard_employee_day_type() FROM public, anon, authenticated;

-- 3: o responsável só avança o status da própria tarefa (pendente → em andamento → concluída).
-- Aprovar e mudar qualquer outro campo é do administrador.
CREATE OR REPLACE FUNCTION public.guard_task_assignee_update() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin') THEN
    RETURN NEW;
  END IF;
  IF (NEW.id, NEW.title, NEW.description, NEW.points, NEW.assigned_to, NEW.due_date, NEW.created_by, NEW.created_at)
     IS DISTINCT FROM (OLD.id, OLD.title, OLD.description, OLD.points, OLD.assigned_to, OLD.due_date, OLD.created_by, OLD.created_at) THEN
    RAISE EXCEPTION 'Apenas o administrador altera os dados da tarefa.';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status AND NOT (
       (OLD.status = 'pendente' AND NEW.status IN ('em_andamento', 'concluida'))
    OR (OLD.status = 'em_andamento' AND NEW.status = 'concluida')
  ) THEN
    RAISE EXCEPTION 'Apenas o administrador aprova ou reabre tarefas.';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER guard_task_assignee_update BEFORE UPDATE ON public.tasks
FOR EACH ROW EXECUTE FUNCTION public.guard_task_assignee_update();
REVOKE EXECUTE ON FUNCTION public.guard_task_assignee_update() FROM public, anon, authenticated;

-- 4: o funcionário não pode mudar no próprio perfil o que é configuração do administrador.
--    saturday_compensation muda as horas esperadas no sábado; sector define quais avisos ele vê.
--    Mantém a proteção que já existia para approval_status e active.
CREATE OR REPLACE FUNCTION public.protect_profile_admin_fields()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(), 'admin') THEN
    IF TG_OP = 'INSERT' THEN
      NEW.approval_status := 'pendente';
      NEW.saturday_compensation := false;
    ELSE
      NEW.approval_status := OLD.approval_status;
      NEW.active := OLD.active;
      NEW.saturday_compensation := OLD.saturday_compensation;
      NEW.sector := OLD.sector;
    END IF;
  END IF;
  RETURN NEW;
END $$;
