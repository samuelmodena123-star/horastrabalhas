\pset tuples_only on
-- Feriados automáticos (0030). Nomes fictícios.
CREATE OR REPLACE FUNCTION pg_temp.confere(descricao text, veio text, esperado text) RETURNS text LANGUAGE sql AS
$$ SELECT rpad(descricao, 62) || CASE WHEN veio IS NOT DISTINCT FROM esperado THEN 'OK' ELSE 'FALHOU (esperado ' || esperado || ', veio ' || coalesce(veio, 'nulo') || ')' END $$;
CREATE OR REPLACE FUNCTION pg_temp.tentar(cmd text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE n integer;
BEGIN EXECUTE cmd; GET DIAGNOSTICS n = ROW_COUNT; RETURN CASE WHEN n > 0 THEN 'PERMITIU' ELSE 'BLOQUEOU' END;
EXCEPTION WHEN others THEN RETURN 'BLOQUEOU'; END $$;

-- Gestão (a), Olga (b) sem escala própria, Paulo (c) com plantão marcado no feriado.
INSERT INTO auth.users (id) VALUES ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b'),
  ('00000000-0000-0000-0000-00000000000c');
INSERT INTO public.user_roles (user_id, role) VALUES ('00000000-0000-0000-0000-00000000000a', 'admin') ON CONFLICT DO NOTHING;
UPDATE public.profiles SET approval_status = 'aprovado', tracking_start = '2026-01-01';

-- Calendário gerado pela migração.
SELECT pg_temp.confere('Páscoa de 2026 em 05/04', public.easter_date(2026)::text, '2026-04-05');
SELECT pg_temp.confere('Páscoa de 2027 em 28/03', public.easter_date(2027)::text, '2027-03-28');
SELECT pg_temp.confere('Paixão de Cristo 2026 em 03/04', (SELECT name FROM public.holidays WHERE date = '2026-04-03'), 'Paixão de Cristo');
SELECT pg_temp.confere('Carnaval 2026 em 16/02, desligado', (SELECT name || ' ' || active FROM public.holidays WHERE date = '2026-02-16'), 'Carnaval (segunda) false');
SELECT pg_temp.confere('Corpus Christi 2026 em 04/06, desligado', (SELECT name || ' ' || active FROM public.holidays WHERE date = '2026-06-04'), 'Corpus Christi false');
SELECT pg_temp.confere('Rondônia: 04/01 ligado', (SELECT scope || ' ' || active FROM public.holidays WHERE date = '2027-01-04'), 'estadual true');
SELECT pg_temp.confere('Porto Velho: 02/10 ligado', (SELECT scope || ' ' || active FROM public.holidays WHERE date = '2026-10-02'), 'municipal true');
SELECT pg_temp.confere('Consciência Negra 20/11', (SELECT scope FROM public.holidays WHERE date = '2026-11-20'), 'nacional');
SELECT pg_temp.confere('2026 tem 14 feriados ligados', (SELECT count(*) FROM public.holidays WHERE active AND extract(year FROM date) = 2026)::text, '14');
SELECT pg_temp.confere('Gerar o ano de novo não duplica nada', public.seed_holidays(2026)::text, '0');

-- Escala: sexta 25/12/2026 (Natal) e segunda 04/01/2027 viram folga para quem trabalharia.
SELECT pg_temp.confere('Natal: não trabalha, não espera hora', (SELECT works || ' ' || expected_minutes || ' ' || source FROM public.resolve_schedule_days(ARRAY['00000000-0000-0000-0000-00000000000b'::uuid], '2026-12-25', '2026-12-25')), 'false 0 feriado');
SELECT pg_temp.confere('Dia normal antes do Natal segue igual', (SELECT works || ' ' || source FROM public.resolve_schedule_days(ARRAY['00000000-0000-0000-0000-00000000000b'::uuid], '2026-12-24', '2026-12-24')), 'true regra_geral');
SELECT pg_temp.confere('Feriado no domingo continua folga comum', (SELECT source FROM public.resolve_schedule_days(ARRAY['00000000-0000-0000-0000-00000000000b'::uuid], '2033-12-25', '2033-12-25')), 'regra_geral');
SELECT pg_temp.confere('Semana do Natal espera 4 dias (33:36)', (SELECT sum(expected_minutes) FROM public.resolve_schedule_days(ARRAY['00000000-0000-0000-0000-00000000000b'::uuid], '2026-12-21', '2026-12-27'))::text, '2016');

-- Plantão no feriado: ajuste do dia feito pela gestão vale por cima.
SELECT private.set_override('00000000-0000-0000-0000-00000000000c', '2026-12-25', true, '08:00', '12:00', NULL, NULL, 'Plantão');
SELECT pg_temp.confere('Plantão no Natal: trabalha 4h', (SELECT works || ' ' || expected_minutes || ' ' || source FROM public.resolve_schedule_days(ARRAY['00000000-0000-0000-0000-00000000000c'::uuid], '2026-12-25', '2026-12-25')), 'true 240 ajuste');

-- Antes do início da contagem nada muda.
UPDATE public.profiles SET tracking_start = '2027-01-10' WHERE user_id = '00000000-0000-0000-0000-00000000000b';
SELECT pg_temp.confere('Antes do início continua "antes do início"', (SELECT source FROM public.resolve_schedule_days(ARRAY['00000000-0000-0000-0000-00000000000b'::uuid], '2027-01-04', '2027-01-04')), 'antes_do_inicio');
UPDATE public.profiles SET tracking_start = '2026-01-01' WHERE user_id = '00000000-0000-0000-0000-00000000000b';

-- Quem pode mexer.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
SELECT pg_temp.confere('Colaborador vê o calendário', (SELECT (count(*) > 0)::text FROM public.holidays), 'true');
SELECT pg_temp.confere('Colaborador não desliga feriado', pg_temp.tentar($q$UPDATE public.holidays SET active = false WHERE date = '2026-12-25'$q$), 'BLOQUEOU');
SELECT pg_temp.confere('Colaborador não cria feriado', pg_temp.tentar($q$INSERT INTO public.holidays (date, name) VALUES ('2026-12-28', 'Folga minha')$q$), 'BLOQUEOU');
SELECT pg_temp.confere('Colaborador não gera ano', pg_temp.tentar($q$SELECT public.seed_holidays(2036)$q$), 'BLOQUEOU');

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
SELECT pg_temp.confere('Gestão liga o ponto facultativo de 24/12', pg_temp.tentar($q$UPDATE public.holidays SET active = true WHERE date = '2026-12-24'$q$), 'PERMITIU');
SELECT pg_temp.confere('Gestão acrescenta feriado transferido', pg_temp.tentar($q$INSERT INTO public.holidays (date, name) VALUES ('2026-12-28', 'Transferido por decreto')$q$), 'PERMITIU');
SELECT pg_temp.confere('Fica registrado quem mexeu', (SELECT updated_by::text FROM public.holidays WHERE date = '2026-12-28'), '00000000-0000-0000-0000-00000000000a');
SELECT pg_temp.confere('Gestão gera o ano de 2036', (public.seed_holidays(2036) > 0)::text, 'true');
RESET ROLE;
SELECT pg_temp.confere('24/12 ligado vira folga', (SELECT source FROM public.resolve_schedule_days(ARRAY['00000000-0000-0000-0000-00000000000b'::uuid], '2026-12-24', '2026-12-24')), 'feriado');
SELECT pg_temp.confere('Dia acrescentado vira folga', (SELECT source FROM public.resolve_schedule_days(ARRAY['00000000-0000-0000-0000-00000000000b'::uuid], '2026-12-28', '2026-12-28')), 'feriado');
UPDATE public.holidays SET active = false WHERE date = '2026-12-25';
SELECT pg_temp.confere('Natal desligado volta a ser dia de trabalho', (SELECT source FROM public.resolve_schedule_days(ARRAY['00000000-0000-0000-0000-00000000000b'::uuid], '2026-12-25', '2026-12-25')), 'regra_geral');

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
SELECT pg_temp.confere('db_status mostra a 0030', (SELECT public.db_status() ->> '0030'), 'true');
RESET ROLE;
