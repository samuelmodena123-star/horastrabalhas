-- PONTO FISCAL: migração 0030 (feriados automáticos de Rondônia e Porto Velho), para colar no SQL editor do Lovable Cloud.
-- Pré-requisito: migrações até 0029 aplicadas. Pode rodar de novo sem estragar nada.
-- Não apaga dados. Cria a tabela de feriados (2025 a 2035) e faz a escala tratar feriado como folga.
-- Atenção: dias de feriado que já passaram deixam de contar como falta no saldo de quem não bateu ponto.

-- 0030: feriados automáticos (nacionais, de Rondônia e de Porto Velho).
--
-- Antes, a gestão precisava marcar "Feriado" no ponto de cada pessoa, dia por dia; quem esquecia
-- ficava com falta no saldo. Agora há uma tabela de feriados e a escala (resolve_schedule_days)
-- já trata o feriado como folga: não cobra horas, não lembra de bater ponto e tira o dia do plantão.
-- Tudo o que usa a escala (saldo, banco de horas, lembretes, escala da equipe, férias) passa a respeitar.
--
--   * Feriados fixos e móveis (Paixão de Cristo, calculada pela Páscoa) entram ligados.
--   * Pontos facultativos (Carnaval, Quarta de Cinzas, Corpus Christi, Dia do Servidor, vésperas
--     de Natal e Ano Novo) entram DESLIGADOS: a gestão liga se o setor folgar.
--   * A gestão pode desligar um feriado, mudar o nome ou acrescentar um dia (feriado transferido
--     por decreto, ponto facultativo extra).
--   * Ajuste do dia feito pela gestão continua valendo por cima do feriado (plantão no feriado).
--   * Antes do início da contagem de cada pessoa, nada muda.

-- 1. Tabela -------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.holidays (
  date date PRIMARY KEY,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 80),
  -- nacional | estadual (Rondônia) | municipal (Porto Velho) | facultativo | extra (acrescentado pela gestão)
  scope text NOT NULL DEFAULT 'extra' CHECK (scope IN ('nacional', 'estadual', 'municipal', 'facultativo', 'extra')),
  active boolean NOT NULL DEFAULT true,
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.holidays ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Feriados: quem entra no app vê" ON public.holidays;
CREATE POLICY "Feriados: quem entra no app vê" ON public.holidays FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Feriados: a gestão acrescenta" ON public.holidays;
CREATE POLICY "Feriados: a gestão acrescenta" ON public.holidays FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "Feriados: a gestão altera" ON public.holidays;
CREATE POLICY "Feriados: a gestão altera" ON public.holidays FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "Feriados: a gestão apaga" ON public.holidays;
CREATE POLICY "Feriados: a gestão apaga" ON public.holidays FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
REVOKE ALL ON public.holidays FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.holidays TO authenticated;

-- Quem mexeu por último e quando (o app não precisa mandar).
CREATE OR REPLACE FUNCTION public.stamp_holiday()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.updated_by := auth.uid();
  NEW.updated_at := now();
  NEW.name := btrim(NEW.name);
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS stamp_holiday ON public.holidays;
CREATE TRIGGER stamp_holiday BEFORE INSERT OR UPDATE ON public.holidays
  FOR EACH ROW EXECUTE FUNCTION public.stamp_holiday();

-- 2. Páscoa (algoritmo de Meeus/Jones/Butcher, calendário gregoriano) ----------------------
CREATE OR REPLACE FUNCTION public.easter_date(p_year integer)
RETURNS date LANGUAGE plpgsql IMMUTABLE SET search_path = public AS $$
DECLARE
  a int := p_year % 19;  b int := p_year / 100;  c int := p_year % 100;
  d int := b / 4;        e int := b % 4;         f int := (b + 8) / 25;
  g int := (b - f + 1) / 3;
  h int := (19 * a + b - d - g + 15) % 30;
  i int := c / 4;        k int := c % 4;
  l int := (32 + 2 * e + 2 * i - h - k) % 7;
  m int := (a + 11 * h + 22 * l) / 451;
  mon int := (h + l - 7 * m + 114) / 31;
  dy int := ((h + l - 7 * m + 114) % 31) + 1;
BEGIN
  RETURN make_date(p_year, mon, dy);
END $$;

-- 3. Gera os feriados de um ano (não mexe no que já existe: o que a gestão desligou fica desligado)
CREATE OR REPLACE FUNCTION public.seed_holidays(p_year integer)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  pascoa date;
  added integer;
BEGIN
  -- Pelo app, só a gestão. Pelo SQL editor (sem login), liberado.
  IF auth.uid() IS NOT NULL AND NOT private.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Apenas a gestão gera feriados.';
  END IF;
  IF p_year NOT BETWEEN 2020 AND 2100 THEN RAISE EXCEPTION 'Ano inválido.'; END IF;
  pascoa := public.easter_date(p_year);

  WITH lista(date, name, scope, active, ordem) AS (VALUES
    -- Nacionais (Leis 662/1949, 6.802/1980, 14.759/2023) e Paixão de Cristo
    (make_date(p_year, 1, 1),   'Confraternização Universal', 'nacional', true, 1),
    (pascoa - 2,                'Paixão de Cristo', 'nacional', true, 1),
    (make_date(p_year, 4, 21),  'Tiradentes', 'nacional', true, 1),
    (make_date(p_year, 5, 1),   'Dia do Trabalho', 'nacional', true, 1),
    (make_date(p_year, 9, 7),   'Independência do Brasil', 'nacional', true, 1),
    (make_date(p_year, 10, 12), 'Nossa Senhora Aparecida', 'nacional', true, 1),
    (make_date(p_year, 11, 2),  'Finados', 'nacional', true, 1),
    (make_date(p_year, 11, 15), 'Proclamação da República', 'nacional', true, 1),
    (make_date(p_year, 11, 20), 'Dia Nacional de Zumbi e da Consciência Negra', 'nacional', true, 1),
    (make_date(p_year, 12, 25), 'Natal', 'nacional', true, 1),
    -- Rondônia (Lei 2.291/2010 e Lei 1.026/2001)
    (make_date(p_year, 1, 4),   'Criação do Estado de Rondônia', 'estadual', true, 2),
    (make_date(p_year, 6, 18),  'Dia do Evangélico', 'estadual', true, 2),
    -- Porto Velho (Lei Municipal 190/1980)
    (make_date(p_year, 1, 24),  'Instalação do Município de Porto Velho', 'municipal', true, 3),
    (make_date(p_year, 10, 2),  'Criação do Município de Porto Velho', 'municipal', true, 3),
    -- Pontos facultativos: entram desligados
    (pascoa - 48,               'Carnaval (segunda)', 'facultativo', false, 4),
    (pascoa - 47,               'Carnaval (terça)', 'facultativo', false, 4),
    (pascoa - 46,               'Quarta-feira de Cinzas', 'facultativo', false, 4),
    (pascoa + 60,               'Corpus Christi', 'facultativo', false, 4),
    (make_date(p_year, 10, 28), 'Dia do Servidor Público', 'facultativo', false, 4),
    (make_date(p_year, 12, 24), 'Véspera de Natal', 'facultativo', false, 4),
    (make_date(p_year, 12, 31), 'Véspera de Ano Novo', 'facultativo', false, 4)
  ),
  -- Duas datas iguais no mesmo ano (raro): fica a de maior peso (nacional antes de facultativo).
  unica AS (SELECT DISTINCT ON (date) * FROM lista ORDER BY date, ordem)
  INSERT INTO public.holidays (date, name, scope, active)
  SELECT date, name, scope, active FROM unica
  ON CONFLICT (date) DO NOTHING;
  GET DIAGNOSTICS added = ROW_COUNT;
  RETURN added;
END $$;
REVOKE EXECUTE ON FUNCTION public.seed_holidays(integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.seed_holidays(integer) TO authenticated;

SELECT public.seed_holidays(y) FROM generate_series(2025, 2035) y;

-- 4. Escala: feriado vira folga -----------------------------------------------------------
CREATE OR REPLACE FUNCTION public.resolve_schedule_days(p_users uuid[], p_from date, p_to date)
RETURNS TABLE (
  user_id uuid, date date, works boolean,
  entry1 text, exit1 text, entry2 text, exit2 text,
  expected_minutes integer, punches integer, source text
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH settings AS (
    SELECT weekly_minutes, saturday_minutes FROM public.app_settings WHERE id = 1
  ),
  base AS (
    SELECT p.user_id, d::date AS date, extract(dow FROM d)::integer AS weekday,
           p.work_schedule_id, p.saturday_compensation, p.tracking_start
    FROM public.profiles p
    CROSS JOIN generate_series(p_from, p_to, interval '1 day') d
    WHERE p.user_id = ANY (p_users)
  ),
  picked AS (
    SELECT b.*, o.works AS o_works, o.entry1 AS o_entry1, o.exit1 AS o_exit1, o.entry2 AS o_entry2, o.exit2 AS o_exit2,
           coalesce(w.schedule_id, b.work_schedule_id) AS schedule_id,
           CASE WHEN o.user_id IS NOT NULL THEN 'ajuste'
                WHEN w.schedule_id IS NOT NULL THEN 'semana'
                WHEN b.work_schedule_id IS NOT NULL THEN 'padrao'
                ELSE 'regra_geral' END AS source
    FROM base b
    LEFT JOIN public.schedule_overrides o ON o.user_id = b.user_id AND o.date = b.date
    LEFT JOIN public.schedule_weeks w ON w.user_id = b.user_id AND w.week_start = date_trunc('week', b.date)::date
  ),
  resolved AS (
    SELECT pk.user_id, pk.date, pk.source, pk.weekday, pk.saturday_compensation, pk.tracking_start,
           CASE pk.source WHEN 'ajuste' THEN pk.o_works ELSE sd.works END AS works,
           CASE pk.source WHEN 'ajuste' THEN pk.o_entry1 ELSE sd.entry1 END AS entry1,
           CASE pk.source WHEN 'ajuste' THEN pk.o_exit1 ELSE sd.exit1 END AS exit1,
           CASE pk.source WHEN 'ajuste' THEN pk.o_entry2 ELSE sd.entry2 END AS entry2,
           CASE pk.source WHEN 'ajuste' THEN pk.o_exit2 ELSE sd.exit2 END AS exit2
    FROM picked pk
    LEFT JOIN public.work_schedule_days sd ON sd.schedule_id = pk.schedule_id AND sd.weekday = pk.weekday
  ),
  computed AS (
  SELECT r.user_id, r.date, r.tracking_start,
    -- Regra geral (sem escala): segunda a sexta + sábado curto (se a jornada da data tiver sábado).
    CASE WHEN r.source = 'regra_geral'
      THEN r.weekday BETWEEN 1 AND 5 OR (r.weekday = 6 AND NOT r.saturday_compensation AND s.saturday_minutes > 0)
      ELSE coalesce(r.works, false) END AS works,
    r.entry1, r.exit1, r.entry2, r.exit2,
    CASE
      WHEN r.source = 'regra_geral' THEN
        CASE WHEN r.weekday BETWEEN 1 AND 5 THEN
               round(CASE WHEN r.saturday_compensation THEN s.weekly_minutes / 5.0
                          ELSE (s.weekly_minutes - s.saturday_minutes) / 5.0 END)::integer
             WHEN r.weekday = 6 AND NOT r.saturday_compensation THEN s.saturday_minutes
             ELSE 0 END
      WHEN NOT coalesce(r.works, false) THEN 0
      WHEN r.entry2 IS NULL THEN public.hhmm_to_minutes(r.exit1) - public.hhmm_to_minutes(r.entry1)
      ELSE public.hhmm_to_minutes(r.exit2) - public.hhmm_to_minutes(r.entry1)
           - (public.hhmm_to_minutes(r.entry2) - public.hhmm_to_minutes(r.exit1))
    END AS expected_minutes,
    CASE
      WHEN r.source = 'regra_geral' THEN 4  -- antes: 2 no sábado
      WHEN NOT coalesce(r.works, false) THEN 4  -- dia de folga trabalhado: libera as 4 batidas
      WHEN r.entry2 IS NULL THEN 2
      ELSE 4
    END AS punches,
    r.source
  FROM resolved r
  -- Jornada da regra geral que valia NA DATA: a guardada no histórico (mudanças de lei ou de
  -- empresa), ou a atual (app_settings) para datas depois da última mudança.
  CROSS JOIN LATERAL (
    SELECT coalesce(h.weekly_minutes, cur.weekly_minutes) AS weekly_minutes,
           coalesce(h.saturday_minutes, cur.saturday_minutes) AS saturday_minutes
    FROM settings cur
    LEFT JOIN LATERAL (
      SELECT wh.weekly_minutes, wh.saturday_minutes FROM public.workweek_history wh
      WHERE wh.valid_until >= r.date ORDER BY wh.valid_until LIMIT 1
    ) h ON true
  ) s
  )
  -- Antes do início da contagem não há jornada a cumprir nem horas a somar.
  -- Feriado (0030): o dia que seria de trabalho vira folga, salvo ajuste do dia feito pela gestão
  -- (plantão no feriado). Os horários da escala ficam na linha, para o cálculo do repouso remunerado.
  SELECT c.user_id, c.date,
    CASE WHEN c.date < c.tracking_start THEN false WHEN hol.date IS NOT NULL THEN false ELSE c.works END,
    CASE WHEN c.date < c.tracking_start THEN NULL ELSE c.entry1 END,
    CASE WHEN c.date < c.tracking_start THEN NULL ELSE c.exit1 END,
    CASE WHEN c.date < c.tracking_start THEN NULL ELSE c.entry2 END,
    CASE WHEN c.date < c.tracking_start THEN NULL ELSE c.exit2 END,
    CASE WHEN c.date < c.tracking_start OR hol.date IS NOT NULL THEN 0 ELSE c.expected_minutes END,
    CASE WHEN hol.date IS NOT NULL THEN 4 ELSE c.punches END,
    CASE WHEN c.date < c.tracking_start THEN 'antes_do_inicio' WHEN hol.date IS NOT NULL THEN 'feriado' ELSE c.source END
  FROM computed c
  LEFT JOIN public.holidays hol
    ON hol.date = c.date AND hol.active AND c.works AND c.source <> 'ajuste'
       AND (c.tracking_start IS NULL OR c.date >= c.tracking_start)
  ORDER BY c.user_id, c.date
$$;

-- 5. Status do banco -----------------------------------------------------------------------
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
    '0030', to_regclass('public.holidays') IS NOT NULL
  );
END $$;
REVOKE EXECUTE ON FUNCTION public.db_status() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.db_status() TO authenticated;

NOTIFY pgrst, 'reload schema';

-- Conferência: deve vir "true".
SELECT to_regclass('public.holidays') IS NOT NULL
   AND (SELECT count(*) FROM public.holidays WHERE date = '2026-12-25' AND active) = 1
   AND exists(SELECT 1 FROM pg_proc WHERE proname = 'resolve_schedule_days' AND prosrc LIKE '%public.holidays%')
   AND exists(SELECT 1 FROM pg_proc WHERE proname = 'resolve_schedule_days' AND prosrc LIKE '%antes: 2 no sábado%') AS "0030";
