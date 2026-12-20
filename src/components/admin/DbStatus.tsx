import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import { isPendingMigrationError, describeDbError } from '@/utils/dbErrors';
import { toast } from 'sonner';
import { migrationFile, missingMigrations, loadMigrationSql } from '@/utils/migrations';
import { Database, CheckCircle2, AlertTriangle, RefreshCw, Copy } from 'lucide-react';

type State = { kind: 'loading' } | { kind: 'ok'; missing: string[]; total: number } | { kind: 'no-0025' } | { kind: 'error'; message: string };

/**
 * Mostra quais migrações já estão no banco real. O Lovable publica o código sozinho, mas
 * o banco só muda quando alguém roda o SQL: esta tela diz o que falta e entrega o SQL.
 */
export function DbStatus() {
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [shown, setShown] = useState<{ key: string; sql: string } | null>(null);

  const load = useCallback(async () => {
    setState({ kind: 'loading' });
    const { data, error } = await supabase.rpc('db_status');
    if (error) {
      // A própria verificação vem na 0025: sem ela, é isso que falta.
      if (isPendingMigrationError(error)) return setState({ kind: 'no-0025' });
      return setState({ kind: 'error', message: describeDbError(error) });
    }
    const status = (data ?? {}) as Record<string, boolean>;
    setState({ kind: 'ok', missing: missingMigrations(status), total: Object.keys(status).length });
  }, []);

  useEffect(() => { void load(); }, [load]);

  const showSql = async (key: string) => {
    const file = migrationFile(key);
    if (!file) return toast.error('Arquivo da migração não encontrado');
    const sql = await loadMigrationSql(file.path);
    // O NOTIFY faz a API do Supabase enxergar as tabelas e funções novas na hora.
    setShown({ key, sql: `${sql.trim()}\n\nNOTIFY pgrst, 'reload schema';\n` });
  };

  const copy = async () => {
    if (!shown) return;
    try { await navigator.clipboard.writeText(shown.sql); toast.success('SQL copiado'); }
    catch { toast.error('Não deu para copiar: selecione o texto e copie à mão'); }
  };

  const missing = state.kind === 'ok' ? state.missing : state.kind === 'no-0025' ? ['0025'] : [];

  return (
    <div className="rounded-lg border bg-muted/30 p-4 space-y-3 md:col-span-2">
      <div className="flex items-center justify-between gap-2">
        <div className="font-medium flex items-center gap-2"><Database className="h-4 w-4" /> Status do banco</div>
        <Button variant="ghost" size="sm" className="gap-1" onClick={() => void load()}><RefreshCw className="h-4 w-4" /> Verificar</Button>
      </div>
      {state.kind === 'loading' && <p className="text-sm text-muted-foreground">Verificando…</p>}
      {state.kind === 'error' && <p className="text-sm text-destructive">{state.message}</p>}
      {state.kind === 'ok' && state.missing.length === 0 && (
        <p className="text-sm flex items-center gap-2 text-success"><CheckCircle2 className="h-4 w-4" /> Todas as {state.total} migrações verificadas estão aplicadas.</p>
      )}
      {state.kind === 'no-0025' && (
        <p className="text-sm text-muted-foreground">A migração 0025 ainda não foi aplicada (é ela que traz esta verificação). As anteriores não dá para conferir daqui até lá.</p>
      )}
      {missing.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm flex items-center gap-2 text-warning"><AlertTriangle className="h-4 w-4" /> Faltam no banco ({missing.length}). Aplique na ordem, no SQL editor do Lovable Cloud:</p>
          <ul className="space-y-1">
            {missing.map(key => (
              <li key={key} className="flex items-center justify-between gap-2 rounded border bg-background px-3 py-2 text-sm">
                <span><strong>{key}</strong> · {migrationFile(key)?.name ?? 'migração'}</span>
                <Button variant="outline" size="sm" onClick={() => void showSql(key)}>Ver SQL</Button>
              </li>
            ))}
          </ul>
          {missing.includes('0025') && (
            <p className="text-xs text-muted-foreground">Atenção: a 0025 apaga a tabela de punições. Se quiser guardar alguma, exporte antes.</p>
          )}
        </div>
      )}
      {shown && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium">SQL da migração {shown.key}</span>
            <Button size="sm" className="gap-1" onClick={() => void copy()}><Copy className="h-4 w-4" /> Copiar</Button>
          </div>
          <Textarea readOnly value={shown.sql} className="font-mono text-xs h-48" aria-label={`SQL da migração ${shown.key}`} />
        </div>
      )}
      <p className="text-xs text-muted-foreground">As migrações mais antigas (0000 a 0005 e 0008) não entram na verificação; elas vieram junto com a criação do app.</p>
    </div>
  );
}
