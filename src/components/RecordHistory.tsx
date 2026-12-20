import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { History, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { describeDbError, isPendingMigrationError } from '@/utils/dbErrors';
import { describeChange, HistoryEntry, whoChanged } from '@/utils/recordHistory';
import { fmtDateBR } from '@/utils/mirrorUtils';

const ACTION_LABEL = { criado: 'Criado', alterado: 'Alterado', apagado: 'Apagado' } as const;

/** Botão "Histórico" de um dia do ponto: lista quem criou/alterou/apagou e o que mudou. */
export function RecordHistory({ userId, date }: { userId: string; date: string }) {
  const [open, setOpen] = useState(false);
  const query = useQuery({
    queryKey: ['record-history', userId, date],
    enabled: open,
    retry: false,
    queryFn: async (): Promise<HistoryEntry[] | 'sem_migracao'> => {
      const { data, error } = await supabase.from('time_record_history')
        .select('id, action, changed_by, changed_at, old_values, new_values')
        .eq('user_id', userId).eq('date', date).order('id', { ascending: false });
      if (isPendingMigrationError(error)) return 'sem_migracao';
      if (error) throw error;
      return (data ?? []).map(r => ({
        id: r.id, action: r.action as HistoryEntry['action'], changedBy: r.changed_by, changedAt: r.changed_at,
        oldValues: r.old_values as HistoryEntry['oldValues'], newValues: r.new_values as HistoryEntry['newValues'],
      }));
    },
  });

  return (
    <>
      <Button type="button" variant="ghost" size="icon" className="h-8 w-8" title="Histórico de alterações" aria-label={`Histórico de ${date}`} onClick={() => setOpen(true)}>
        <History className="h-4 w-4" />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md max-h-[85vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Histórico de {fmtDateBR(date)}</DialogTitle></DialogHeader>
          {query.isLoading && <Loader2 className="h-5 w-5 animate-spin mx-auto" />}
          {query.isError && <p className="text-sm text-destructive">{describeDbError(query.error)}</p>}
          {query.data === 'sem_migracao' && <p className="text-sm text-muted-foreground">O histórico começa a ser gravado depois que a migração 0021 for aplicada no banco.</p>}
          {Array.isArray(query.data) && query.data.length === 0 && <p className="text-sm text-muted-foreground">Nenhuma alteração registrada para este dia.</p>}
          {Array.isArray(query.data) && (
            <ol className="space-y-3">
              {query.data.map(entry => (
                <li key={entry.id} className="rounded-md border p-2 text-sm">
                  <div className="flex justify-between gap-2 text-xs text-muted-foreground">
                    <span><b className="text-foreground">{ACTION_LABEL[entry.action]}</b> por {whoChanged(entry, userId)}</span>
                    <span className="tabular-nums">{format(new Date(entry.changedAt), 'dd/MM/yyyy HH:mm')}</span>
                  </div>
                  <ul className="mt-1 space-y-0.5">
                    {describeChange(entry).map(line => <li key={line}>{line}</li>)}
                  </ul>
                </li>
              ))}
            </ol>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
