-- Nova função (setor) para a gestão: Gestor(a) / Supervisor(a).
-- Fica sozinha neste arquivo porque o Postgres não deixa usar um valor novo de enum
-- na mesma transação em que ele foi criado; o uso vem na migração 0014.
ALTER TYPE public.app_sector ADD VALUE IF NOT EXISTS 'gestor';
