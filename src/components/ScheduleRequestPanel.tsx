import { useMemo, useState } from 'react';
import { HelpTip } from '@/components/HelpTip';
import { toast } from 'sonner';
import { CalendarPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAuth } from '@/hooks/useAuth';
import { ScheduleRequest, ScheduleRequestKind, useScheduleRequests } from '@/hooks/useScheduleRequests';
import { useTeamSchedule } from '@/hooks/useTeamSchedule';
import { getPunchToday } from '@/utils/punchRules';
import { fmtDateBR } from '@/utils/mirrorUtils';
import { describeDbError } from '@/utils/dbErrors';
import { describeRequest } from '@/utils/scheduleRequests';

const STATUS: Record<ScheduleRequest['status'], { label: string; className: string }> = {
  pendente: { label: 'Aguardando a gestão', className: 'text-warning' },
  aprovado: { label: 'Aprovado', className: 'text-success' },
  recusado: { label: 'Recusado', className: 'text-destructive' },
};

/**
 * Colaborador: pede folga ou troca de plantão. A gestão aprova e a escala muda sozinha.
 * Também mostra as trocas que um colega combinou com você.
 */
export function ScheduleRequestPanel() {
  const { user } = useAuth();
  const { query, request, cancel } = useScheduleRequests();
  const today = getPunchToday();
  const end = useMemo(() => {
    const d = new Date(today + 'T00:00:00');
    d.setDate(d.getDate() + 60);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }, [today]);
  // A lista de colegas vem da escala da equipe (o colaborador não lê o cadastro dos outros).
  const team = useTeamSchedule(today, today);
  const colleagues = useMemo(() => {
    const days = Array.isArray(team.data) ? team.data : [];
    return days.filter(d => d.userId !== user?.id).map(d => ({ id: d.userId, name: d.name })).sort((a, b) => a.name.localeCompare(b.name));
  }, [team.data, user?.id]);
  const nameOf = (id: string | null) => colleagues.find(c => c.id === id)?.name ?? 'colega';

  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<ScheduleRequestKind>('folga');
  const [date, setDate] = useState('');
  const [swapWith, setSwapWith] = useState('');
  const [swapDate, setSwapDate] = useState('');
  const [reason, setReason] = useState('');

  if (query.data === 'sem_migracao' || !user) return null;
  const list = Array.isArray(query.data) ? query.data : [];
  const mine = list.filter(r => r.userId === user.id && (r.status === 'pendente' || r.date >= today)).slice(-6);
  const withMe = list.filter(r => r.swapWith === user.id && r.status === 'pendente');

  const start = () => { setKind('folga'); setDate(''); setSwapWith(''); setSwapDate(''); setReason(''); setOpen(true); };
  const valid = date >= today && reason.trim().length >= 3 && (kind === 'folga' || (!!swapWith && (!swapDate || (swapDate >= today && swapDate !== date))));
  const send = () => request.mutate(
    { userId: user.id, kind, date, swapWith: swapWith || null, swapDate: swapDate || null, reason },
    {
      onSuccess: () => { setOpen(false); toast.success('Pedido enviado para a gestão'); },
      onError: e => toast.error(describeDbError(e as { code?: string; message?: string })),
    },
  );

  return (
    <div className="rounded-lg border p-3 space-y-2 text-sm">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div>
          <div className="flex items-center gap-1 font-medium">
            Folga e troca de plantão
            <HelpTip>Peça pelo app: a gestão aprova e a sua escala muda sozinha.</HelpTip>
          </div>
        </div>
        <Button size="sm" variant="outline" className="gap-1" onClick={start}><CalendarPlus className="h-4 w-4" />Pedir folga ou troca</Button>
      </div>
      {query.error && <p className="text-xs text-destructive">{describeDbError(query.error as { code?: string; message?: string })}</p>}
      {withMe.map(r => (
        <p key={r.id} className="rounded-md bg-primary/5 border border-primary/20 px-2 py-1 text-xs">
          {nameOf(r.userId)} pediu uma troca com você: {fmtDateBR(r.date)}{r.swapDate ? ` ↔ ${fmtDateBR(r.swapDate)}` : ''}. Aguardando a gestão.
        </p>
      ))}
      {mine.length > 0 && (
        <ul className="space-y-1">
          {mine.map(r => (
            <li key={r.id} className="flex items-center justify-between gap-2 text-xs flex-wrap">
              <span>
                {describeRequest(r, nameOf)} · <span className={STATUS[r.status].className}>{STATUS[r.status].label}</span>
                {r.reviewNote && <span className="text-muted-foreground"> · “{r.reviewNote}”</span>}
              </span>
              {r.status === 'pendente' && (
                <Button size="sm" variant="ghost" className="h-7" disabled={cancel.isPending}
                  onClick={() => cancel.mutate(r.id, { onError: e => toast.error(describeDbError(e as { code?: string; message?: string })) })}>Cancelar</Button>
              )}
            </li>
          ))}
        </ul>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Pedir folga ou troca</DialogTitle>
            <DialogDescription>A gestão recebe o pedido e responde por aqui.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <Button type="button" variant={kind === 'folga' ? 'default' : 'outline'} onClick={() => setKind('folga')}>Folga</Button>
              <Button type="button" variant={kind === 'troca' ? 'default' : 'outline'} onClick={() => setKind('troca')}>Troca com colega</Button>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="req-date">{kind === 'folga' ? 'Dia da folga' : 'Seu dia que o colega assume'}</Label>
              <Input id="req-date" type="date" min={today} max={end} value={date} onChange={e => setDate(e.target.value)} />
            </div>
            {kind === 'troca' && (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="req-colleague">Colega</Label>
                  {/* Select nativo: no celular abre a lista do próprio sistema, mais fácil de tocar. */}
                  <select id="req-colleague" className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={swapWith} onChange={e => setSwapWith(e.target.value)}>
                    <option value="">Escolha…</option>
                    {colleagues.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="req-swap-date">Dia do colega que você assume (opcional)</Label>
                  <Input id="req-swap-date" type="date" min={today} max={end} value={swapDate} onChange={e => setSwapDate(e.target.value)} />
                  <p className="text-xs text-muted-foreground">Deixe em branco se o colega só cobre o seu dia.</p>
                </div>
              </>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="req-reason">Motivo</Label>
              <Textarea id="req-reason" maxLength={300} value={reason} onChange={e => setReason(e.target.value)}
                placeholder={kind === 'folga' ? 'Ex.: consulta médica' : 'Ex.: combinado com a colega'} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button disabled={!valid || request.isPending} onClick={send}>Enviar pedido</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
