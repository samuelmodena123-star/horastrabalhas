import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { TimeInput } from './TimeInput';
import { useAdjustments } from '@/hooks/useAdjustments';
import { describeDbError } from '@/utils/dbErrors';
import { fmtDateBR } from '@/utils/mirrorUtils';
import type { TimeRecord } from '@/types/timeRecord';
import type { PunchField } from '@/utils/punchRules';
import { MessageSquarePlus } from 'lucide-react';

const LABELS: Record<PunchField, string> = { entry1: 'Entrada', exit1: 'Saída almoço', entry2: 'Volta almoço', exit2: 'Saída' };
const ALL: PunchField[] = ['entry1', 'exit1', 'entry2', 'exit2'];

/**
 * Colaborador: pede à gestão a correção de um dia que ele não pode mais alterar.
 * Mostra o andamento do último pedido do dia (aguardando, aprovado ou recusado com a resposta).
 */
export function AdjustmentRequest({ userId, date, record, fields }: { userId: string; date: string; record?: TimeRecord; fields: readonly PunchField[] }) {
  const { query, request, cancel } = useAdjustments({ date });
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<Partial<Record<PunchField, string>>>({});
  const [reason, setReason] = useState('');

  if (query.data === 'sem_migracao' || query.data === undefined) return null;
  const last = query.data.find(a => a.userId === userId);
  const shown: readonly PunchField[] = fields.length > 0 ? fields : ALL;

  const start = () => {
    setValues(Object.fromEntries(ALL.map(f => [f, record?.[f] ?? ''])));
    setReason('');
    setOpen(true);
  };
  const send = () => request.mutate(
    {
      userId, date, reason,
      entry1: values.entry1 || null, exit1: values.exit1 || null, entry2: values.entry2 || null, exit2: values.exit2 || null,
    },
    {
      onSuccess: () => { setOpen(false); toast.success('Pedido enviado para a gestão'); },
      onError: e => toast.error(describeDbError(e)),
    },
  );

  return (
    <div className="rounded-lg border p-3 space-y-2 text-sm">
      {last?.status === 'pendente' ? (
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span>Pedido de ajuste enviado. <span className="text-muted-foreground">Aguardando a gestão.</span></span>
          <Button type="button" size="sm" variant="ghost" disabled={cancel.isPending}
            onClick={() => cancel.mutate(last.id, { onError: e => toast.error(describeDbError(e)) })}>Cancelar pedido</Button>
        </div>
      ) : (
        <>
          {last && (
            <p className={last.status === 'aprovado' ? 'text-success' : 'text-destructive'}>
              Último pedido {last.status === 'aprovado' ? 'aprovado' : 'recusado'}{last.reviewNote ? `: “${last.reviewNote}”` : '.'}
            </p>
          )}
          <Button type="button" size="sm" variant="outline" className="gap-2" onClick={start}>
            <MessageSquarePlus className="h-4 w-4" />Pedir ajuste deste dia
          </Button>
        </>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Pedir ajuste · {fmtDateBR(date)}</DialogTitle></DialogHeader>
          <p className="text-xs text-muted-foreground">Informe os horários corretos. A gestão confere e, se aprovar, o ponto é corrigido automaticamente. Horário deixado em branco fica como está no ponto (a batida que você ainda vai fazer não se perde).</p>
          <div className="grid grid-cols-2 gap-3">
            {shown.map(f => (
              <TimeInput key={f} label={LABELS[f]} value={values[f] ?? ''} onChange={v => setValues(prev => ({ ...prev, [f]: v }))} />
            ))}
          </div>
          <div className="space-y-1">
            <Label htmlFor="adjust-reason">Motivo</Label>
            <Textarea id="adjust-reason" rows={2} maxLength={500} value={reason} onChange={e => setReason(e.target.value)} placeholder="Ex.: esqueci de registrar a saída" />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button type="button" disabled={request.isPending || reason.trim().length < 3} onClick={send}>Enviar pedido</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
