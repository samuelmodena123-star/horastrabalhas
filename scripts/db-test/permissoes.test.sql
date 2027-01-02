\pset tuples_only on
-- tenta executar um comando e devolve 'PERMITIU' ou 'BLOQUEOU: motivo'
CREATE OR REPLACE FUNCTION public.tentar(cmd text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE n int;
BEGIN
  EXECUTE cmd; GET DIAGNOSTICS n = ROW_COUNT;
  RETURN CASE WHEN n = 0 THEN 'BLOQUEOU: nenhuma linha afetada (RLS)' ELSE 'PERMITIU' END;
EXCEPTION WHEN others THEN RETURN 'BLOQUEOU: ' || SQLERRM;
END $$;
GRANT EXECUTE ON FUNCTION public.tentar(text) TO authenticated;

-- 1º usuário vira admin; o 2º é funcionário (aprovado em seguida)
INSERT INTO auth.users (id, raw_user_meta_data) VALUES ('00000000-0000-0000-0000-00000000000a', '{"name":"Admin"}');
INSERT INTO auth.users (id, raw_user_meta_data) VALUES ('00000000-0000-0000-0000-00000000000f', '{"name":"Func"}');
-- O admin é definido explicitamente (cadastro novo é sempre usuário comum).
INSERT INTO public.user_roles (user_id, role) VALUES ('00000000-0000-0000-0000-00000000000a', 'admin') ON CONFLICT DO NOTHING;
UPDATE public.profiles SET approval_status = 'aprovado';
INSERT INTO public.tasks (id, title, points, assigned_to) VALUES ('00000000-0000-0000-0000-000000000071', 'Tarefa', 10, '00000000-0000-0000-0000-00000000000f');

-- daqui em diante, age como o funcionário logado
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000f', false);
\echo '--- Funcionário (atacando) ---'
SELECT 'Lançar ATESTADO hoje sozinho:          ' || public.tentar($q$INSERT INTO public.time_records (user_id, date, day_type) VALUES (auth.uid(), (now() AT TIME ZONE 'America/Manaus')::date, 'medical')$q$);
RESET ROLE; DELETE FROM public.time_records; SET ROLE authenticated;
SELECT 'Tipo de dia trocado (sábado x dia útil):' || public.tentar(format($q$INSERT INTO public.time_records (user_id, date, day_type, entry1) VALUES (auth.uid(), (now() AT TIME ZONE 'America/Manaus')::date, %L, '08:00')$q$, CASE WHEN extract(isodow FROM (now() AT TIME ZONE 'America/Manaus')::date) = 6 THEN 'work' ELSE 'saturday' END));
SELECT 'Mudar PONTOS da própria tarefa:        ' || public.tentar($q$UPDATE public.tasks SET points = 9999 WHERE id = '00000000-0000-0000-0000-000000000071'$q$);
SELECT 'Marcar própria tarefa como APROVADA:   ' || public.tentar($q$UPDATE public.tasks SET status = 'aprovada' WHERE id = '00000000-0000-0000-0000-000000000071'$q$);
-- Perfil: o trigger não dá erro, ele mantém o valor antigo. Por isso a tentativa e a
-- conferência são comandos separados (um comando só enxerga o banco de quando começou).
SELECT public.tentar($q$UPDATE public.profiles SET saturday_compensation = true, sector = 'analista_fiscal' WHERE user_id = auth.uid()$q$) \g /dev/null
SELECT 'Ativar compensação de sábado no perfil:' || CASE WHEN saturday_compensation THEN 'PERMITIU' ELSE 'BLOQUEOU: valor mantido' END,
       'Trocar o próprio setor:                ' || CASE WHEN sector = 'analista_fiscal' THEN 'PERMITIU' ELSE 'BLOQUEOU: valor mantido' END
  FROM public.profiles WHERE user_id = auth.uid() \gx
\echo '--- Funcionário (uso normal, deve PERMITIR) ---'
RESET ROLE; UPDATE public.tasks SET points = 10, status = 'pendente'; DELETE FROM public.time_records; SET ROLE authenticated;
SELECT 'Registrar 1ª batida de hoje (normal):  ' || public.tentar(format($q$INSERT INTO public.time_records (user_id, date, day_type, entry1) VALUES (auth.uid(), (now() AT TIME ZONE 'America/Manaus')::date, %L, to_char(now() AT TIME ZONE 'America/Manaus', 'HH24:MI'))$q$, CASE WHEN extract(isodow FROM (now() AT TIME ZONE 'America/Manaus')::date) = 6 THEN 'saturday' ELSE 'work' END));
SELECT 'Iniciar a própria tarefa:              ' || public.tentar($q$UPDATE public.tasks SET status = 'em_andamento' WHERE id = '00000000-0000-0000-0000-000000000071'$q$);
SELECT 'Mudar o próprio nome:                  ' || public.tentar($q$UPDATE public.profiles SET name = 'Novo Nome' WHERE user_id = auth.uid()$q$);
SELECT 'Concluir a própria tarefa:             ' || public.tentar($q$UPDATE public.tasks SET status = 'concluida', completed_at = now() WHERE id = '00000000-0000-0000-0000-000000000071'$q$);
\echo '--- Admin (deve PERMITIR) ---'
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
SELECT 'Admin lança atestado do funcionário:   ' || public.tentar($q$INSERT INTO public.time_records (user_id, date, day_type) VALUES ('00000000-0000-0000-0000-00000000000f', DATE '2026-12-10', 'medical')$q$);
SELECT 'Admin aprova e muda pontos da tarefa:  ' || public.tentar($q$UPDATE public.tasks SET status = 'aprovada', points = 20 WHERE id = '00000000-0000-0000-0000-000000000071'$q$);
RESET ROLE;
\echo '--- Storage ---'
SELECT 'Buckets privados:                      ' || string_agg(id || '=' || CASE WHEN public THEN 'PÚBLICO' ELSE 'privado' END, ', ' ORDER BY id) FROM storage.buckets;
