import { useState } from 'react';
import { toast } from 'sonner';
import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAuth } from '@/hooks/useAuth';
import { BankAdjustmentKind, describeAdjustment, useBankAdjustments, useHourBankAt } from '@/hooks/useHourBank';
import { describeDbError } from '@/utils/dbErrors';
import { fmtBalance, fmtDateBR, parseBalance } from '@/utils/mirrorUtils';
import { getPunchToday } from '@/utils/punchRules';

/**
 * Gestão: acertos do banco de horas de um colaborador (extras pagas, banco zerado pelo RH...).
 * Lançamento soma/tira horas numa data; "Definir saldo" faz o banco recomeçar do valor informado.
 */
export function HourBankAdjustments({ userId }: { userId: string }) {
  const { user } = useAuth();
  const today = getPunchToday();
  const { query, add, remove } = useBankAdjustments(userId);
  const bankToday = useHourBankAt(userId, today);
  const [kind, setKind] = useState<BankAdjustmentKind>('lancamento');
  const [date, setDate] = useState(today);
  const [value, setValue] = useState('');
  const [note, setNote] = useState('');

  if (query.data === 'sem_migracao' || query.data === undefined) return null;
  const minutes = parseBalance(value);
  const valid = !!date && minutes !== null && (kind === 'definir' || minutes !== 0) && note.trim().length >= 3;

  const save = () => {
    if (!user || minutes === null) return;
    add.mutate({ date, kind, minutes, note, createdBy: user.id }, {
      onSuccess: () => { setValue(''); setNote(''); toast.success('Acerto lançado no banco de horas'); },
      onError: e => toast.error(describeDbError(e)),
    });
  };

  return (
    <div className="space-y-2 rounded-lg border p-3">
      <div className="flex items-center justify-between gap-2">
        <Label className="text-sm">Acertos do banco de horas</Label>
        {typeof bankToday.data === 'number' && (
          <span className="text-xs text-muted-foreground">Saldo hoje: <b className="tabular-nums">{fmtBalance(bankToday.data)}</b></span>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        Use quando o RH pagar horas extras (lançamento negativo, ex.: -12:30) ou zerar o banco (definir saldo 00:00).
      </p>
      <div className="grid grid-cols-2 gap-2">
        <Select value={kind} onValueChange={v => setKind(v as BankAdjustmentKind)}>
          <SelectTrigger className="h-8" aria-label="Tipo de acerto"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="lancamento">Lançar horas (+/−)</SelectItem>
            <SelectItem value="definir">Definir saldo</SelectItem>
          </SelectContent>
        </Select>
        <Input type="date" className="h-8" aria-label="Data do acerto" value={date} max={today} onChange={e => setDate(e.target.value)} />
        <Input className="h-8 tabular-nums" aria-label="Valor" placeholder={kind === 'definir' ? '00:00' : '-12:30'} value={value} onChange={e => setValue(e.target.value)} />
        <Input className="h-8" aria-label="Motivo" placeholder="Motivo (ex.: extras pagas)" maxLength={300} value={note} onChange={e => setNote(e.target.value)} />
      </div>
      {value.trim() !== '' && minutes === null && <p className="text-xs text-destructive">Use o formato hh:mm, com sinal se for negativo (ex.: -12:30).</p>}
      <p className="text-xs text-muted-foreground">
        {kind === 'definir'
          ? 'No fim desse dia o saldo passa a ser exatamente esse valor; o que veio antes deixa de contar.'
          : 'O valor entra no banco a partir dessa data.'}
      </p>
      <div className="flex justify-end">
        <Button type="button" size="sm" disabled={!valid || add.isPending} onClick={save}>Lançar acerto</Button>
      </div>
      {query.data.length > 0 && (
        <ul className="divide-y rounded-md border text-xs">
          {query.data.map(a => (
            <li key={a.id} className="flex items-center justify-between gap-2 p-2">
              <span className="min-w-0">
                <b className="tabular-nums">{fmtDateBR(a.date)}</b> · {describeAdjustment(a, fmtBalance)}
                <span className="block text-muted-foreground truncate">{a.note}</span>
              </span>
              <Button type="button" size="icon" variant="ghost" className="h-7 w-7 shrink-0" aria-label={`Apagar acerto de ${fmtDateBR(a.date)}`}
                disabled={remove.isPending} onClick={() => remove.mutate(a.id, { onError: e => toast.error(describeDbError(e)) })}>
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
