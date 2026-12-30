/**
 * Tradução dos erros do banco para mensagens em português.
 *
 * O Lovable sincroniza o código sozinho, mas as migrações do banco são aplicadas à mão.
 * Quando o código chega antes da migração, o banco responde com erros técnicos como
 * "Could not find the function ... in the schema cache". Aqui eles viram uma mensagem
 * que diz o que fazer e, quando dá para saber, qual migração está faltando.
 */

export interface DbError {
  code?: string;
  message?: string;
}

/** Códigos que significam "isso ainda não existe no banco". */
const MISSING_OBJECT_CODES = new Set([
  'PGRST202', // função não encontrada (cache do PostgREST)
  'PGRST204', // coluna não encontrada (cache do PostgREST)
  'PGRST205', // tabela não encontrada (cache do PostgREST)
  '42883',    // função não existe (Postgres)
  '42P01',    // tabela não existe (Postgres)
  '42703',    // coluna não existe (Postgres)
]);

/** Pistas no texto do erro → migração que cria aquilo. */
const MIGRATION_HINTS: [RegExp, string][] = [
  [/holiday/, '0030'],
  [/birthday/, '0031'],
  [/manages_sectors|manages_users/, '0035'],
  [/sector_settings|create_sector|manages_sector|admin_user_emails/, '0034'],
  [/hour_tracking/, '0032'],
  [/vacation/, '0029'],
  [/module_ranking|module_tasks|db_status/, '0025'],
  [/admin_delete_employee/, '0015'],
  [/app_sector|gestor/, '0013 e 0014'],
  [/ranking_period/, '0012'],
  [/work_schedule|schedule_weeks|schedule_overrides|schedule_days|saturday_shift_schedule_id/, '0011'],
];

export function isPendingMigrationError(err: DbError | null | undefined): boolean {
  if (!err) return false;
  if (err.code && MISSING_OBJECT_CODES.has(err.code)) return true;
  const msg = err.message ?? '';
  // Valor novo de enum (ex.: função "gestor") antes da migração que o cria.
  if (err.code === '22P02' && /app_sector/.test(msg)) return true;
  return /schema cache|does not exist/i.test(msg);
}

export function pendingMigrationFor(err: DbError | null | undefined): string | null {
  const msg = err?.message ?? '';
  return MIGRATION_HINTS.find(([pattern]) => pattern.test(msg))?.[1] ?? null;
}

/** Mensagem para mostrar ao usuário. Erros comuns passam como vieram do banco. */
export function describeDbError(err: DbError | null | undefined, fallback = 'Não foi possível concluir a operação.'): string {
  if (!err) return fallback;
  if (isPendingMigrationError(err)) {
    const migration = pendingMigrationFor(err);
    return 'O banco de dados ainda não foi atualizado para esta função. '
      + (migration ? `Aplique a migração ${migration} ` : 'Aplique as migrações pendentes ')
      + 'no editor SQL do Lovable Cloud (veja a seção "Banco de dados e migrations" do README).';
  }
  return err.message || fallback;
}
