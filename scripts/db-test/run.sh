#!/usr/bin/env bash
# Testa as regras do banco num Postgres local, sem tocar no banco de produção.
#
# Para cada arquivo de teste (*.test.sql nesta pasta):
#   1. cria um banco descartável;
#   2. aplica supabase-shim.sql (imita o mínimo do Supabase: auth.uid(), papéis, storage);
#   3. aplica todas as migrations do projeto, na ordem;
#   4. roda o teste, que imprime uma linha por verificação.
#
# Uso: PGHOST=... PGPORT=... PGUSER=... scripts/db-test/run.sh
# Nos testes de permissão: BLOQUEOU nos ataques e PERMITIU no uso normal.
# Nos testes de escala: cada linha termina em OK ou FALHOU.
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=${TEST_DB:-ponto_teste}
P="psql -v ON_ERROR_STOP=1 -q"
for test in scripts/db-test/*.test.sql; do
  echo "=== $(basename "$test")"
  $P -d postgres -c "DROP DATABASE IF EXISTS $DB" -c "CREATE DATABASE $DB" 2>/dev/null
  $P -d "$DB" -f scripts/db-test/supabase-shim.sql
  for f in supabase/migrations/*.sql $(ls drizzle/migrations/*.sql | sort); do
    $P -d "$DB" -f "$f" >/dev/null 2>&1 || { echo "Falhou ao aplicar $f:"; $P -d "$DB" -f "$f" 2>&1 | grep ERROR; exit 1; }
  done
  psql -q -d "$DB" -f "$test" 2>&1 | grep -v '^$' | grep -v '^ 0000' | sed -E 's/^-\[ RECORD.*//; s/^\?column\? +\| / /' | grep -v '^$'
done
