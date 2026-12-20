#!/usr/bin/env bash
# Testa as regras de permissão do banco num Postgres local, sem tocar no banco de produção.
#
# O que faz:
#   1. cria um banco descartável;
#   2. aplica supabase-shim.sql (imita o mínimo do Supabase: auth.uid(), papéis, storage);
#   3. aplica todas as migrations do projeto, na ordem;
#   4. roda permissoes.sql, que tenta ações como funcionário e como admin.
#
# Uso: PGHOST=... PGPORT=... PGUSER=... scripts/db-test/run.sh
# Cada linha deve mostrar BLOQUEOU nos ataques e PERMITIU no uso normal.
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=${TEST_DB:-ponto_teste}
P="psql -v ON_ERROR_STOP=1 -q"
$P -d postgres -c "DROP DATABASE IF EXISTS $DB" -c "CREATE DATABASE $DB" 2>/dev/null
$P -d "$DB" -f scripts/db-test/supabase-shim.sql
for f in supabase/migrations/*.sql $(ls drizzle/migrations/*.sql | sort); do
  $P -d "$DB" -f "$f" >/dev/null 2>&1 || { echo "Falhou ao aplicar $f:"; $P -d "$DB" -f "$f" 2>&1 | grep ERROR; exit 1; }
done
psql -q -d "$DB" -f scripts/db-test/permissoes.sql 2>&1 | grep -v '^$' | grep -v '^ 0000' | sed -E 's/^-\[ RECORD.*//; s/^\?column\? +\| / /' | grep -v '^$'
