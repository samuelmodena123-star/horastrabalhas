-- Ranking visível para todos os colaboradores aprovados.
--
-- Hoje cada colaborador só lê os próprios pontos (RLS), então o ranking mostrava só ele.
-- Em vez de abrir a tabela time_records, esta função devolve apenas o necessário para a nota:
-- tipo do dia, minutos trabalhados, se houve atraso e se foi justificado.
-- Os horários de cada batida e as observações de quem não é você ficam de fora.

CREATE OR REPLACE FUNCTION public.ranking_period(p_from date, p_to date)
RETURNS TABLE (
  user_id uuid, name text, sector text, saturday_compensation boolean,
  date date, expected_minutes integer,
  day_type text, total_minutes integer, late boolean, justified boolean,
  reward_points integer
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  caller uuid := auth.uid();
  users uuid[];
BEGIN
  IF caller IS NULL OR NOT public.is_approved(caller) THEN RAISE EXCEPTION 'Acesso não autorizado.'; END IF;
  IF p_from IS NULL OR p_to IS NULL OR p_to < p_from OR p_to - p_from > 62 THEN
    RAISE EXCEPTION 'Período inválido (máximo de 62 dias).';
  END IF;

  users := ARRAY(
    SELECT p.user_id FROM public.profiles p
    WHERE p.active AND public.is_approved(p.user_id)
  );

  RETURN QUERY
  SELECT p.user_id, p.name::text, p.sector::text, coalesce(p.saturday_compensation, false),
         s.date, s.expected_minutes,
         r.day_type::text, coalesce(r.total_minutes, 0),
         -- Atraso: entrada depois da prevista + 10 min de tolerância (08:00 sem escala).
         coalesce(public.hhmm_to_minutes(r.entry1) > public.hhmm_to_minutes(coalesce(s.entry1, '08:00')) + 10, false),
         coalesce(nullif(btrim(r.justification), '') IS NOT NULL, false),
         coalesce(rw.points, 0)::integer
  FROM public.resolve_schedule_days(users, p_from, p_to) s
  JOIN public.profiles p ON p.user_id = s.user_id
  LEFT JOIN public.time_records r ON r.user_id = s.user_id AND r.date = s.date
  LEFT JOIN (
    SELECT x.user_id, sum(x.points) AS points FROM public.rewards x GROUP BY x.user_id
  ) rw ON rw.user_id = s.user_id
  ORDER BY p.name, s.date;
END $$;

REVOKE EXECUTE ON FUNCTION public.ranking_period(date, date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.ranking_period(date, date) TO authenticated;
