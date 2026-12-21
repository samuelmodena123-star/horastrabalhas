import { useState } from 'react';
import { Palmtree, Trash2 } from 'lucide-react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { HelpTip } from '@/components/HelpTip';
import type { Employee } from '@/hooks/useEmployees';
import { useVacations, type Vacation } from '@/hooks/useVacations';
import { describeDbError } from '@/utils/dbErrors';
import { fmtDateBR } from '@/utils/mirrorUtils';
import { sendPush } from '@/utils/push';
import { getTodayDate } from '@/utils/timeUtils';
import { calendarDays } from '@/utils/vacations';
import { toast } from 'sonner';

const ddmm = (date: string) => fmtDateBR(date).slice(0, 5);

interface Props {
  employees: Employee[];
  /** Recarrega os registros de ponto (os dias de férias entram lá). */
  onRecordsChanged: () => void;
}

/**
 * Férias: a gestão escolhe a pessoa e o período, e o banco faz o resto numa vez só
 * (ponto como "Férias", folga na escala e mensagem de boas férias para a pessoa).
 */
export function VacationsManager({ employees, onRecordsChanged }: Props) {
  const today = getTodayDate();
  const { available, loading, vacations, register, cancel } = useVacations();
  const [userId, setUserId] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [note, setNote] = useState('');
  const [toCancel, setToCancel] = useState<Vacation | null>(null);

  const active = employees.filter(e => e.active && e.approvalStatus === 'aprovado');
  const names = new Map(employees.map(e => [e.user_id, e.name]));
  const days = calendarDays(start, end);
  const current = vacations.filter(v => v.end >= today).sort((a, b) => a.start.localeCompare(b.start));
  const past = vacations.filter(v => v.end < today).slice(0, 10);

  const submit = () => {
    if (!userId) return toast.error('Escolha o colaborador.');
    if (!start || !end) return toast.error('Informe o primeiro e o último dia das férias.');
    if (end < start) return toast.error('O último dia não pode vir antes do primeiro.');
    if (days > 60) return toast.error('Lance no máximo 60 dias de cada vez.');
    register.mutate({ userId, start, end, note }, {
      onSuccess: result => {
        const name = names.get(userId) ?? 'O colaborador';
        toast.success(`Férias lançadas: ${result.marked} dia(s) de trabalho marcados como férias.`
          + (result.announced ? ` ${name.split(' ')[0]} recebeu a mensagem de boas férias.` : ''));
        if (result.skipped.length) {
          toast.warning(`Não mexi em ${result.skipped.map(ddmm).join(', ')}: esses dias já tinham batida, atestado ou feriado.`, { duration: 10_000 });
        }
        // Notificação no celular de quem vai sair de férias (se ela ligou as notificações).
        if (result.announced) {
          sendPush({ userIds: [userId] }, 'Boas férias!', `Suas férias vão de ${ddmm(start)} a ${ddmm(end)}. Aproveite o descanso!`, '/');
        }
        onRecordsChanged();
        setStart(''); setEnd(''); setNote('');
      },
      onError: e => toast.error(describeDbError(e as { code?: string; message?: string })),
    });
  };

  const confirmCancel = () => {
    if (!toCancel) return;
    cancel.mutate(toCancel.id, {
      onSuccess: () => { toast.success('Férias canceladas: o ponto e a escala voltaram ao normal.'); onRecordsChanged(); },
      onError: e => toast.error(describeDbError(e as { code?: string; message?: string })),
      onSettled: () => setToCancel(null),
    });
  };

  if (!loading && !available) {
    return (
      <p className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm">
        Para lançar férias, aplique a migração 0029 no banco (arquivo <code>aplicar_migracao_0029.sql</code>).
      </p>
    );
  }

  const row = (v: Vacation) => (
    <div key={v.id} className="flex items-center justify-between gap-3 p-3 text-sm">
      <div className="min-w-0">
        <div className="font-medium">{names.get(v.userId) ?? 'Colaborador'}</div>
        <div className="text-muted-foreground">
          <span className="num">{fmtDateBR(v.start)} a {fmtDateBR(v.end)}</span> · {calendarDays(v.start, v.end)} dias
          {v.start <= today && v.end >= today && <span className="ml-2 rounded bg-primary px-1.5 py-0.5 text-xs font-medium text-primary-foreground">de férias agora</span>}
          {v.note && <> · {v.note}</>}
        </div>
      </div>
      <Button variant="ghost" size="sm" className="gap-1 text-destructive" onClick={() => setToCancel(v)}>
        <Trash2 className="h-4 w-4" />Cancelar
      </Button>
    </div>
  );

  return (
    <div className="space-y-6">
      <section className="space-y-3 rounded-lg border p-4">
        <h3 className="flex items-center gap-2 font-semibold">
          <Palmtree className="h-4 w-4" />Lançar férias
          <HelpTip>
            De uma vez só: os dias de trabalho do período viram "Férias" no ponto (não contam como falta nem
            deixam saldo negativo), a pessoa sai da escala e do plantão nesses dias e recebe uma mensagem de
            boas férias no mural e no celular. Dias que já têm batida, atestado ou feriado não são mexidos.
          </HelpTip>
        </h3>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1">
            <Label htmlFor="vac-user" className="text-xs">Colaborador</Label>
            <Select value={userId} onValueChange={setUserId}>
              <SelectTrigger id="vac-user"><SelectValue placeholder="Selecione" /></SelectTrigger>
              <SelectContent>{active.map(e => <SelectItem key={e.user_id} value={e.user_id}>{e.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="vac-start" className="text-xs">Primeiro dia</Label>
            <Input id="vac-start" type="date" value={start} onChange={e => setStart(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="vac-end" className="text-xs">Último dia</Label>
            <Input id="vac-end" type="date" value={end} min={start || undefined} onChange={e => setEnd(e.target.value)} />
          </div>
        </div>
        <div className="space-y-1">
          <Label htmlFor="vac-note" className="text-xs">Observação (opcional)</Label>
          <Input id="vac-note" value={note} maxLength={200} placeholder="Ex.: férias de janeiro" onChange={e => setNote(e.target.value)} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm text-muted-foreground">{days > 0 ? `${days} dias corridos` : 'Escolha o período'}</span>
          <Button onClick={submit} disabled={register.isPending}>
            <Palmtree className="mr-1 h-4 w-4" />{register.isPending ? 'Lançando…' : 'Lançar férias'}
          </Button>
        </div>
      </section>

      <section className="space-y-2">
        <h3 className="label-caps">Em férias e próximas</h3>
        {current.length === 0
          ? <p className="text-sm text-muted-foreground">Ninguém de férias agora nem com férias marcadas.</p>
          : <div className="divide-y rounded-lg border">{current.map(row)}</div>}
      </section>

      {past.length > 0 && (
        <section className="space-y-2">
          <h3 className="label-caps">Anteriores</h3>
          <div className="divide-y rounded-lg border">{past.map(row)}</div>
        </section>
      )}

      <AlertDialog open={!!toCancel} onOpenChange={open => !open && setToCancel(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancelar estas férias?</AlertDialogTitle>
            <AlertDialogDescription>
              {toCancel && <>{names.get(toCancel.userId) ?? 'O colaborador'}, de {fmtDateBR(toCancel.start)} a {fmtDateBR(toCancel.end)}. </>}
              Os dias voltam a ser de trabalho pela escala normal e a mensagem de boas férias sai do mural.
              Dias com batida não são apagados.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction onClick={confirmCancel} disabled={cancel.isPending}>Cancelar férias</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
