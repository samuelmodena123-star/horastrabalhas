-- Documenta o tipo app_role, que foi criado direto no banco e não estava em nenhuma migration.
-- Sem ele, recriar o banco do zero falhava na migration seguinte (user_roles usa app_role).
-- Idempotente: no banco atual, onde o tipo já existe, não faz nada.
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'app_role' AND n.nspname = 'public'
  ) THEN
    CREATE TYPE public.app_role AS ENUM ('admin', 'user');
  END IF;
END $$;
