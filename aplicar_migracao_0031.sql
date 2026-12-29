-- PONTO FISCAL: migração 0031 (aniversários), para colar no SQL editor do Lovable Cloud.
-- Pré-requisito: migrações até 0030 aplicadas. Pode rodar de novo sem estragar nada.
-- Não apaga dados. Cria a tabela de aniversários e os avisos automáticos; o cadastro passa a gravar a data.

-- 0031: aniversários.
--
-- 1. Cada pessoa informa a data de nascimento: no cadastro (contas novas) ou quando abre o app
--    (contas que já existem). A gestão também pode preencher e corrigir.
-- 2. A data fica numa tabela separada do perfil, que só a própria pessoa e a gestão leem:
--    o ano de nascimento (a idade) não aparece para os colegas.
-- 3. Os colegas veem só dia e mês, e só de quem deixou "mostrar meu aniversário" ligado.
-- 4. publish_birthday_notices cria os avisos do dia no mural (e por isso no sininho):
--      - para o aniversariante, uma felicitação só para ele (o texto varia de ano para ano);
--      - para a equipe, "hoje é aniversário de ..." (se a pessoa deixou mostrar);
--      - para a gestão, a lista de aniversariantes do mês, e a do mês seguinte a partir do dia 24,
--        e um lembrete 3 dias antes de cada aniversário.
--    O app chama essa função ao abrir. Ela é idempotente: chamar de novo no mesmo dia não repete aviso.

-- 1. Tabela -----------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.birthdays (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  birth_date date NOT NULL CHECK (birth_date >= DATE '1900-01-01'),
  -- A pessoa pode preferir que a equipe não seja avisada (a gestão continua vendo).
  share_with_team boolean NOT NULL DEFAULT true,
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.birthdays ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Aniversário: a própria pessoa e a gestão veem" ON public.birthdays;
CREATE POLICY "Aniversário: a própria pessoa e a gestão veem" ON public.birthdays FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "Aniversário: a própria pessoa e a gestão gravam" ON public.birthdays;
CREATE POLICY "Aniversário: a própria pessoa e a gestão gravam" ON public.birthdays FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "Aniversário: a própria pessoa e a gestão corrigem" ON public.birthdays;
CREATE POLICY "Aniversário: a própria pessoa e a gestão corrigem" ON public.birthdays FOR UPDATE TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))
  WITH CHECK (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "Aniversário: só a gestão apaga" ON public.birthdays;
CREATE POLICY "Aniversário: só a gestão apaga" ON public.birthdays FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
REVOKE ALL ON public.birthdays FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.birthdays TO authenticated;

-- Data no futuro não é nascimento; quem gravou e quando fica anotado.
CREATE OR REPLACE FUNCTION public.stamp_birthday()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.birth_date > (now() AT TIME ZONE 'America/Manaus')::date THEN
    RAISE EXCEPTION 'A data de nascimento não pode estar no futuro.';
  END IF;
  NEW.updated_by := auth.uid();
  NEW.updated_at := now();
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS stamp_birthday ON public.birthdays;
CREATE TRIGGER stamp_birthday BEFORE INSERT OR UPDATE ON public.birthdays
  FOR EACH ROW EXECUTE FUNCTION public.stamp_birthday();

-- 2. Cadastro: a data vem junto com nome e função -----------------------------------------
-- Igual à 0014, mais a data de nascimento (se vier e for uma data válida).
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  requested text := COALESCE(NEW.raw_user_meta_data->>'sector', 'assistente_administrativo');
  born date;
BEGIN
  IF requested = 'gestor' THEN requested := 'assistente_administrativo'; END IF;
  INSERT INTO public.profiles (user_id, name, sector)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'name', ''), requested::public.app_sector);

  -- Data malformada não pode impedir o cadastro: nesse caso o app pede de novo depois.
  BEGIN
    born := (NEW.raw_user_meta_data->>'birth_date')::date;
  EXCEPTION WHEN others THEN born := NULL;
  END;
  IF born IS NOT NULL AND born >= DATE '1900-01-01' AND born <= (now() AT TIME ZONE 'America/Manaus')::date THEN
    INSERT INTO public.birthdays (user_id, birth_date) VALUES (NEW.id, born) ON CONFLICT (user_id) DO NOTHING;
  END IF;
  RETURN NEW;
END $$;

-- 3. Próximo aniversário (29/02 vira 28/02 nos anos sem 29) -----------------------------------
CREATE OR REPLACE FUNCTION private.birthday_in_year(p_birth date, p_year integer)
RETURNS date LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN extract(month FROM p_birth) = 2 AND extract(day FROM p_birth) = 29
         AND NOT (p_year % 4 = 0 AND (p_year % 100 <> 0 OR p_year % 400 = 0))
      THEN make_date(p_year, 2, 28)
    ELSE make_date(p_year, extract(month FROM p_birth)::int, extract(day FROM p_birth)::int)
  END
$$;

-- Aniversários num intervalo de datas, sem o ano de nascimento.
-- Colegas: só quem deixou mostrar (e a própria pessoa). Gestão: todos.
CREATE OR REPLACE FUNCTION public.upcoming_birthdays(p_from date, p_to date)
RETURNS TABLE (user_id uuid, name text, birthday date, is_me boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE admin boolean;
BEGIN
  IF auth.uid() IS NULL OR NOT private.is_approved(auth.uid()) THEN
    RAISE EXCEPTION 'Acesso não liberado.';
  END IF;
  IF p_from IS NULL OR p_to IS NULL OR p_to < p_from OR p_to - p_from > 400 THEN
    RAISE EXCEPTION 'Intervalo inválido (até 400 dias).';
  END IF;
  admin := private.has_role(auth.uid(), 'admin');
  RETURN QUERY
  SELECT b.user_id, p.name, d.birthday, b.user_id = auth.uid()
    FROM public.birthdays b
    JOIN public.profiles p ON p.user_id = b.user_id AND p.active AND p.approval_status = 'aprovado'
    CROSS JOIN LATERAL (
      SELECT private.birthday_in_year(b.birth_date, y) AS birthday
        FROM generate_series(extract(year FROM p_from)::int, extract(year FROM p_to)::int) y
    ) d
   WHERE d.birthday BETWEEN p_from AND p_to
     AND (admin OR b.share_with_team OR b.user_id = auth.uid())
   ORDER BY d.birthday, p.name;
END $$;
REVOKE EXECUTE ON FUNCTION public.upcoming_birthdays(date, date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.upcoming_birthdays(date, date) TO authenticated;

-- 4. Avisos automáticos -----------------------------------------------------------------------
-- Um registro por aviso já criado: é o que impede repetir (chave = tipo + pessoa + data).
CREATE TABLE IF NOT EXISTS public.birthday_notices (
  kind text NOT NULL CHECK (kind IN ('parabens', 'equipe', 'gestao_mes', 'gestao_lembrete')),
  user_id uuid NOT NULL,
  ref_date date NOT NULL,
  announcement_id uuid REFERENCES public.announcements(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (kind, user_id, ref_date)
);
ALTER TABLE public.birthday_notices ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.birthday_notices FROM anon, authenticated;

-- Felicitações: várias, para não ser sempre o mesmo texto. %s = primeiro nome.
CREATE OR REPLACE FUNCTION private.birthday_message(p_user uuid, p_year integer, p_first text)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT format((ARRAY[
    'Feliz aniversário, %s! Que o seu novo ano venha com saúde, alegria e muitas conquistas. Parabéns de toda a equipe!',
    'Parabéns, %s! Hoje o dia é seu. Obrigado por fazer parte da equipe, e que venham muitos motivos para comemorar.',
    '%s, feliz aniversário! Desejamos um dia leve, cheio de carinho, e um ano com tudo de bom.',
    'Hoje é dia de festa: parabéns, %s! Que este novo ciclo traga realizações e momentos felizes.',
    'Muitas felicidades, %s! Que a sua dedicação seja retribuída em dobro neste novo ano de vida.',
    'Feliz aniversário, %s! Aproveite o seu dia. A equipe deseja muita saúde, paz e sucesso.',
    'Parabéns pelo seu dia, %s! Que não faltem sorrisos, boas notícias e gente querida por perto.',
    '%s, hoje a comemoração é sua! Feliz aniversário e um ano incrível pela frente.'
  ])[1 + abs(hashtext(p_user::text || p_year::text)) % 8], p_first)
$$;

CREATE OR REPLACE FUNCTION public.publish_birthday_notices()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  today date := (now() AT TIME ZONE 'America/Manaus')::date;
  months text[] := ARRAY['janeiro','fevereiro','março','abril','maio','junho','julho','agosto',
                         'setembro','outubro','novembro','dezembro'];
  created integer := 0;
  r record;
  adm record;
  first_name text;
  v_ann uuid;
  month_start date;
  month_end date;
  list text;
BEGIN
  -- Qualquer pessoa liberada pode disparar (o app chama ao abrir); quem não está liberado, não.
  IF auth.uid() IS NULL OR NOT private.is_approved(auth.uid()) THEN RETURN 0; END IF;

  -- a) Aniversariantes de hoje.
  FOR r IN
    SELECT b.user_id, b.share_with_team, p.name
      FROM public.birthdays b
      JOIN public.profiles p ON p.user_id = b.user_id AND p.active AND p.approval_status = 'aprovado'
     WHERE private.birthday_in_year(b.birth_date, extract(year FROM today)::int) = today
  LOOP
    first_name := coalesce(nullif(split_part(btrim(r.name), ' ', 1), ''), 'colega');

    -- Felicitação só para o aniversariante.
    INSERT INTO public.birthday_notices (kind, user_id, ref_date) VALUES ('parabens', r.user_id, today)
      ON CONFLICT DO NOTHING;
    IF FOUND THEN
      INSERT INTO public.announcements (title, message, type, audience, target_user, starts_at, expires_at, pinned)
      VALUES ('Feliz aniversário!', private.birthday_message(r.user_id, extract(year FROM today)::int, first_name),
              'aniversario', 'pessoa', r.user_id, today, today, true)
      RETURNING id INTO v_ann;
      UPDATE public.birthday_notices SET announcement_id = v_ann WHERE kind = 'parabens' AND user_id = r.user_id AND ref_date = today;
      created := created + 1;
    END IF;

    -- Aviso para a equipe, se a pessoa deixou mostrar.
    IF r.share_with_team THEN
      INSERT INTO public.birthday_notices (kind, user_id, ref_date) VALUES ('equipe', r.user_id, today)
        ON CONFLICT DO NOTHING;
      IF FOUND THEN
        INSERT INTO public.announcements (title, message, type, audience, starts_at, expires_at)
        VALUES ('Aniversário de ' || btrim(r.name),
                'Hoje é aniversário de ' || btrim(r.name) || '! Não deixe de dar os parabéns.',
                'aniversario', 'todos', today, today)
        RETURNING id INTO v_ann;
        UPDATE public.birthday_notices SET announcement_id = v_ann WHERE kind = 'equipe' AND user_id = r.user_id AND ref_date = today;
        created := created + 1;
      END IF;
    END IF;
  END LOOP;

  -- b) Gestão: lembrete 3 dias antes de cada aniversário (todos, mesmo quem não mostra à equipe).
  FOR r IN
    SELECT b.user_id, p.name, private.birthday_in_year(b.birth_date, extract(year FROM today + 3)::int) AS bday
      FROM public.birthdays b
      JOIN public.profiles p ON p.user_id = b.user_id AND p.active AND p.approval_status = 'aprovado'
     WHERE private.birthday_in_year(b.birth_date, extract(year FROM today + 3)::int) = today + 3
  LOOP
    FOR adm IN SELECT ur.user_id FROM public.user_roles ur WHERE ur.role = 'admin' AND ur.user_id <> r.user_id LOOP
      INSERT INTO public.birthday_notices (kind, user_id, ref_date) VALUES ('gestao_lembrete', adm.user_id, r.bday)
        ON CONFLICT DO NOTHING;
      -- A chave é (gestor, data): dois aniversários no mesmo dia viram um aviso só, com os dois nomes.
      IF FOUND THEN
        SELECT string_agg(btrim(p2.name), ', ' ORDER BY p2.name) INTO list
          FROM public.birthdays b2
          JOIN public.profiles p2 ON p2.user_id = b2.user_id AND p2.active AND p2.approval_status = 'aprovado'
         WHERE private.birthday_in_year(b2.birth_date, extract(year FROM r.bday)::int) = r.bday
           AND b2.user_id <> adm.user_id;
        INSERT INTO public.announcements (title, message, type, audience, target_user, starts_at, expires_at)
        VALUES ('Aniversário em 3 dias',
                'Em ' || to_char(r.bday, 'DD/MM') || ' é aniversário de ' || list || '. Dá tempo de preparar alguma coisa.',
                'aniversario', 'pessoa', adm.user_id, today, r.bday)
        RETURNING id INTO v_ann;
        UPDATE public.birthday_notices SET announcement_id = v_ann
         WHERE kind = 'gestao_lembrete' AND user_id = adm.user_id AND ref_date = r.bday;
        created := created + 1;
      END IF;
    END LOOP;
  END LOOP;

  -- c) Gestão: aniversariantes do mês (o mês atual, e o seguinte a partir do dia 24).
  FOR month_start IN
    SELECT m FROM (VALUES (date_trunc('month', today)::date),
                          (CASE WHEN extract(day FROM today) >= 24 THEN (date_trunc('month', today) + interval '1 month')::date END)) v(m)
     WHERE m IS NOT NULL
  LOOP
    month_end := (month_start + interval '1 month' - interval '1 day')::date;
    SELECT string_agg(to_char(x.bday, 'DD/MM') || ' ' || btrim(x.name), ', ' ORDER BY x.bday, x.name) INTO list
      FROM (SELECT p.name, private.birthday_in_year(b.birth_date, extract(year FROM month_start)::int) AS bday
              FROM public.birthdays b
              JOIN public.profiles p ON p.user_id = b.user_id AND p.active AND p.approval_status = 'aprovado') x
     WHERE x.bday BETWEEN month_start AND month_end;
    IF list IS NULL THEN CONTINUE; END IF;  -- Mês sem aniversariante: sem aviso.
    FOR adm IN SELECT ur.user_id FROM public.user_roles ur WHERE ur.role = 'admin' LOOP
      INSERT INTO public.birthday_notices (kind, user_id, ref_date) VALUES ('gestao_mes', adm.user_id, month_start)
        ON CONFLICT DO NOTHING;
      IF FOUND THEN
        INSERT INTO public.announcements (title, message, type, audience, target_user, starts_at, expires_at)
        VALUES ('Aniversariantes de ' || months[extract(month FROM month_start)::int],
                'Aniversariantes de ' || months[extract(month FROM month_start)::int] || ': ' || list || '.',
                'aniversario', 'pessoa', adm.user_id, today, month_end)
        RETURNING id INTO v_ann;
        UPDATE public.birthday_notices SET announcement_id = v_ann
         WHERE kind = 'gestao_mes' AND user_id = adm.user_id AND ref_date = month_start;
        created := created + 1;
      END IF;
    END LOOP;
  END LOOP;

  RETURN created;
END $$;
REVOKE EXECUTE ON FUNCTION public.publish_birthday_notices() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.publish_birthday_notices() TO authenticated;

-- 5. Status do banco (tela da gestão) ---------------------------------------------------------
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
    '0031', to_regclass('public.birthdays') IS NOT NULL
  );
END $$;
REVOKE EXECUTE ON FUNCTION public.db_status() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.db_status() TO authenticated;

NOTIFY pgrst, 'reload schema';

-- Conferência: deve vir "true".
SELECT to_regclass('public.birthdays') IS NOT NULL
   AND to_regclass('public.birthday_notices') IS NOT NULL
   AND exists(SELECT 1 FROM pg_proc WHERE proname = 'publish_birthday_notices')
   AND exists(SELECT 1 FROM pg_proc WHERE proname = 'upcoming_birthdays')
   AND exists(SELECT 1 FROM pg_proc WHERE proname = 'handle_new_user' AND prosrc LIKE '%birth_date%') AS "0031";
