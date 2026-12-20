/**
 * Os arquivos de migração entram no app como texto, mas só são baixados quando alguém
 * pede para ver o SQL (cada um vira um pedaço separado do bundle).
 */
const migrationFiles = import.meta.glob('/drizzle/migrations/*.sql', { query: '?raw', import: 'default' }) as Record<string, () => Promise<string>>;

/** "0025" → caminho do arquivo e nome legível ("internal control"). */
export function migrationFile(key: string): { path: string; name: string } | null {
  const path = Object.keys(migrationFiles).find(p => p.split('/').pop()!.startsWith(`${key}_`));
  if (!path) return null;
  const name = path.split('/').pop()!.replace(/^\d+_/, '').replace(/\.sql$/, '').replace(/_/g, ' ');
  return { path, name };
}

/** Migrações faltando, em ordem: precisam ser aplicadas da menor para a maior. */
export function missingMigrations(status: Record<string, boolean>): string[] {
  return Object.entries(status).filter(([, ok]) => !ok).map(([key]) => key).sort();
}

/** Texto do arquivo da migração (baixado só nesta hora). */
export function loadMigrationSql(path: string): Promise<string> {
  return migrationFiles[path]();
}
