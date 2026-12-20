import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Employee } from '@/hooks/useEmployees';
import { useAdjustments } from '@/hooks/useAdjustments';
import { describeDbError } from '@/utils/dbErrors';
import { fmtDateBR } from '@/utils/mirrorUtils';
import { TimeRecord } from '@/types/timeRecord';
import { Check, X } from 'lucide-react';

const punches = (p: { entry1?: string | null; exit1?: string | null; entry2?: string | null; exit2?: string | null } | undefined) =>
  p ? [p.entry1, p.exit1, p.entry2, p.exit2].map(v => v || '--').join(' · ') : 'sem registro';

/** Gestão: pedidos de ajuste pendentes, com o ponto atual ao lado do pedido. */
export function AdjustmentsManager({ employees, records, onReviewed }: { employees: Employee[]; records: TimeRecord[]; onReviewed: () => void }) {
  const { query, review } = useAdjustments({ onlyPending: true });
  const [notes, setNotes] = useState<Record<string, string>>({});

  if (query.data === 'sem_migracao') {
    return <p className="text-sm text-muted-foreground">Pedidos de ajuste ficam disponíveis depois que a migração 0022 for aplicada no banco.</p>;
  }
  if (query.isError) return <p className="text-sm text-destructive">{describeDbError(query.error)}</p>;
  const list = query.data ?? [];
  if (list.length === 0) return <p className="text-sm text-muted-foreground text-center py-6">Nenhum pedido de ajuste pendente.</p>;

  const name = (id: string) => employees.find(e => e.user_id === id)?.name ?? 'Colaborador';
  const answer = (id: string, approve: boolean) => review.mutate({ id, approve, note: notes[id] }, {
    onSuccess: () => { toast.success(approve ? 'Ajuste aprovado e ponto corrigido' : 'Pedido recusado'); if (approve) onReviewed(); },
    onError: e => toast.error(describeDbError(e)),
  });

  return (
    <div className="space-y-3">
      {list.map(a => {
        const current = records.find(r => r.userId === a.userId && r.date === a.date);
        return (
          <div key={a.id} className="rounded-lg border p-3 space-y-2 text-sm">
            <div className="flex justify-between gap-2 flex-wrap">
              <span className="font-medium">{name(a.userId)} · {fmtDateBR(a.date)}</span>
              <Badge variant="outline">Pendente</Badge>
            </div>
            <div className="grid sm:grid-cols-2 gap-1 text-xs tabular-nums">
              <span className="text-muted-foreground">Hoje no ponto: {punches(current)}</span>
              <span>Pedido: <b>{punches(a)}</b></span>
            </div>
            <p className="text-xs">Motivo: {a.reason}</p>
            <div className="flex gap-2 flex-wrap items-center">
              <Input className="h-8 flex-1 min-w-[10rem]" placeholder="Resposta (opcional)" maxLength={500}
                value={notes[a.id] ?? ''} onChange={e => setNotes({ ...notes, [a.id]: e.target.value })} />
              <Button size="sm" className="gap-1" disabled={review.isPending} onClick={() => answer(a.id, true)}><Check className="h-4 w-4" />Aprovar</Button>
              <Button size="sm" variant="outline" className="gap-1" disabled={review.isPending} onClick={() => answer(a.id, false)}><X className="h-4 w-4" />Recusar</Button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
