import { useState } from 'react';
import { toast } from 'sonner';
import { Check, X, CalendarPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Employee } from '@/hooks/useEmployees';
import { useScheduleRequests } from '@/hooks/useScheduleRequests';
import { describeRequest } from '@/utils/scheduleRequests';
import { describeDbError } from '@/utils/dbErrors';
import { sendPush } from '@/utils/push';

/**
 * Gestão: pedidos de folga e troca. Aprovar grava os ajustes da escala (o banco faz tudo de
 * uma vez e avisa as pessoas no mural); recusar guarda a resposta para o colaborador ver.
 */
export function ScheduleRequestsManager({ employees }: { employees: Employee[] }) {
  const { query, review } = useScheduleRequests();
  const [notes, setNotes] = useState<Record<string, string>>({});

  if (query.data === 'sem_migracao') {
    return <p className="text-xs text-muted-foreground">Pedidos de folga e troca ficam disponíveis depois que a migração 0026 for aplicada (veja Configurações → Status do banco).</p>;
  }
  const list = Array.isArray(query.data) ? query.data : [];
  const pending = list.filter(r => r.status === 'pendente');
  const answered = list.filter(r => r.status !== 'pendente').slice(-5).reverse();
  const nameOf = (id: string | null) => employees.find(e => e.user_id === id)?.name ?? 'Colaborador';

  const answer = (id: string, approve: boolean) => {
    const r = list.find(x => x.id === id)!;
    review.mutate({ id, approve, note: notes[id] }, {
      onSuccess: () => {
        toast.success(approve ? 'Pedido aprovado: a escala foi atualizada' : 'Pedido recusado');
        // A escala nova já gera aviso e notificação de "escala mudou"; aqui vai a resposta ao pedido.
        sendPush({ userIds: [r.userId, ...(r.swapWith ? [r.swapWith] : [])] },
          approve ? 'Pedido aprovado' : 'Pedido recusado', describeRequest(r, nameOf), '/?aba=register');
      },
      onError: e => toast.error(describeDbError(e as { code?: string; message?: string })),
    });
  };

  return (
    <div className="rounded-lg border bg-muted/30 p-3 space-y-3">
      <div className="font-medium flex items-center gap-2 text-sm"><CalendarPlus className="h-4 w-4" />Pedidos de folga e troca {pending.length > 0 && `(${pending.length})`}</div>
      {query.isLoading && <p className="text-xs text-muted-foreground">Carregando…</p>}
      {query.error && <p className="text-xs text-destructive">{describeDbError(query.error as { code?: string; message?: string })}</p>}
      {!query.isLoading && pending.length === 0 && <p className="text-xs text-muted-foreground">Nenhum pedido aguardando.</p>}
      {pending.map(r => (
        <div key={r.id} className="rounded-md border bg-background p-3 space-y-2 text-sm">
          <div><span className="font-medium">{nameOf(r.userId)}</span> · {describeRequest(r, nameOf)}</div>
          <p className="text-xs text-muted-foreground">Motivo: {r.reason}</p>
          <div className="flex gap-2 flex-wrap items-center">
            <Input className="h-8 max-w-xs text-xs" placeholder="Resposta (opcional)" maxLength={300}
              value={notes[r.id] ?? ''} onChange={e => setNotes(n => ({ ...n, [r.id]: e.target.value }))} />
            <Button size="sm" className="gap-1" disabled={review.isPending} onClick={() => answer(r.id, true)}><Check className="h-4 w-4" />Aprovar</Button>
            <Button size="sm" variant="outline" className="gap-1" disabled={review.isPending} onClick={() => answer(r.id, false)}><X className="h-4 w-4" />Recusar</Button>
          </div>
        </div>
      ))}
      {answered.length > 0 && (
        <div className="space-y-1">
          <div className="text-xs font-medium text-muted-foreground">Respondidos recentemente</div>
          {answered.map(r => (
            <p key={r.id} className="text-xs">
              {nameOf(r.userId)} · {describeRequest(r, nameOf)} · <span className={r.status === 'aprovado' ? 'text-success' : 'text-destructive'}>{r.status}</span>
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
