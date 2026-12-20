\pset tuples_only on
-- Banco de horas (0019): saldo anterior + saldo do mês, contando do início da contagem.
CREATE OR REPLACE FUNCTION pg_temp.confere(descricao text, veio text, esperado text) RETURNS text LANGUAGE sql AS
$$ SELECT rpad(descricao, 55) || CASE WHEN veio IS NOT DISTINCT FROM esperado THEN 'OK' ELSE 'FALHOU (esperado ' || esperado || ', veio ' || coalesce(veio, 'nulo') || ')' END $$;
CREATE OR REPLACE FUNCTION pg_temp.tentar(cmd text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN EXECUTE cmd; RETURN 'PERMITIU'; EXCEPTION WHEN others THEN RETURN 'BLOQUEOU'; END $$;

INSERT INTO auth.users (id) VALUES ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000f'), ('00000000-0000-0000-0000-000000000009');
INSERT INTO public.user_roles (user_id, role) VALUES ('00000000-0000-0000-0000-00000000000a', 'admin') ON CONFLICT DO NOTHING;
UPDATE public.profiles SET approval_status = 'aprovado', tracking_start = '2026-07-06';
-- Regra geral: 44h na semana, 4h no sábado → 8h de segunda a sexta.
UPDATE public.app_settings SET weekly_minutes = 2640, saturday_minutes = 240 WHERE id = 1;

SET session_replication_role = replica;
INSERT INTO public.time_records (user_id, date, day_type, total_minutes) VALUES
  ('00000000-0000-0000-0000-00000000000f', '2026-07-06', 'work', 480),          -- seg: 8h, saldo 0
  ('00000000-0000-0000-0000-00000000000f', '2026-07-07', 'work', 540),          -- ter: 9h, +1h
                                                                                  -- qua: sem registro, -8h
  ('00000000-0000-0000-0000-00000000000f', '2026-07-09', 'medical', 0),         -- qui: atestado, 0
  ('00000000-0000-0000-0000-00000000000f', '2026-07-10', 'compensation', 0),    -- sex: compensação, -8h
  ('00000000-0000-0000-0000-00000000000f', '2026-07-11', 'saturday', 240);      -- sáb: 4h, 0
SET session_replication_role = DEFAULT;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000f', false);
SELECT pg_temp.confere('Antes do início: saldo = saldo inicial (0)', public.hour_bank(auth.uid(), '2026-07-05')::text, '0');
SELECT pg_temp.confere('Até terça: +1h', public.hour_bank(auth.uid(), '2026-07-07')::text, '60');
SELECT pg_temp.confere('Semana toda: +1h -8h (falta) -8h (compensação) = -15h', public.hour_bank(auth.uid(), '2026-07-12')::text, '-900');
SELECT pg_temp.confere('Colaborador não vê o banco de um colega', pg_temp.tentar($q$SELECT public.hour_bank('00000000-0000-0000-0000-000000000009', '2026-07-12')$q$), 'BLOQUEOU');
-- O colaborador não muda o próprio saldo inicial.
UPDATE public.profiles SET bank_opening_minutes = 6000 WHERE user_id = auth.uid();
SELECT pg_temp.confere('Colaborador não muda o próprio saldo inicial', bank_opening_minutes::text, '0') FROM public.profiles WHERE user_id = auth.uid();

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
UPDATE public.profiles SET bank_opening_minutes = -1529 WHERE user_id = '00000000-0000-0000-0000-00000000000f';
SELECT pg_temp.confere('Admin define saldo inicial -25:29: soma no banco', public.hour_bank('00000000-0000-0000-0000-00000000000f', '2026-07-12')::text, '-2429');

-- Acertos do banco (0024).
SELECT pg_temp.confere('Admin lança -1h (extras pagas em 07/07)', pg_temp.tentar($q$INSERT INTO public.hour_bank_adjustments (user_id, date, kind, minutes, note) VALUES ('00000000-0000-0000-0000-00000000000f', '2026-07-07', 'lancamento', -60, 'Extras pagas')$q$), 'PERMITIU');
SELECT pg_temp.confere('Lançamento entra no banco a partir da data', public.hour_bank('00000000-0000-0000-0000-00000000000f', '2026-07-12')::text, '-2489');
SELECT pg_temp.confere('Antes da data o lançamento não conta', public.hour_bank('00000000-0000-0000-0000-00000000000f', '2026-07-06')::text, '-1529');
SELECT pg_temp.confere('Admin zera o banco em 08/07', pg_temp.tentar($q$INSERT INTO public.hour_bank_adjustments (user_id, date, kind, minutes, note) VALUES ('00000000-0000-0000-0000-00000000000f', '2026-07-08', 'definir', 0, 'Banco zerado pelo RH')$q$), 'PERMITIU');
SELECT pg_temp.confere('No dia do zerar, o saldo é 0', public.hour_bank('00000000-0000-0000-0000-00000000000f', '2026-07-08')::text, '0');
SELECT pg_temp.confere('Depois do zerar só contam os dias seguintes (-8h)', public.hour_bank('00000000-0000-0000-0000-00000000000f', '2026-07-12')::text, '-480');
SELECT pg_temp.confere('Dois "definir" no mesmo dia são recusados', pg_temp.tentar($q$INSERT INTO public.hour_bank_adjustments (user_id, date, kind, minutes, note) VALUES ('00000000-0000-0000-0000-00000000000f', '2026-07-08', 'definir', 60, 'De novo')$q$), 'BLOQUEOU');

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000f', false);
SELECT pg_temp.confere('Colaborador vê os próprios acertos', (SELECT count(*) FROM public.hour_bank_adjustments)::text, '2');
SELECT pg_temp.confere('Colaborador não lança acerto', pg_temp.tentar($q$INSERT INTO public.hour_bank_adjustments (user_id, date, kind, minutes, note) VALUES (auth.uid(), '2026-07-09', 'lancamento', 600, 'Quero horas')$q$), 'BLOQUEOU');
DELETE FROM public.hour_bank_adjustments;
SELECT pg_temp.confere('Colaborador não apaga acerto', (SELECT count(*) FROM public.hour_bank_adjustments)::text, '2');
SELECT pg_temp.confere('Colaborador não altera acerto', pg_temp.tentar($q$UPDATE public.hour_bank_adjustments SET minutes = 0$q$), 'BLOQUEOU');
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000009', false);
SELECT pg_temp.confere('Colega não vê os acertos', (SELECT count(*) FROM public.hour_bank_adjustments)::text, '0');
RESET ROLE;
