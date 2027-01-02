import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { TimeInput } from './TimeInput';
import { DayTypeSelector } from './DayTypeSelector';
import { DayType, TimeRecord, DAY_TYPE_LABELS } from '@/types/timeRecord';
import { formatDate, isSaturday, isSunday, calculateWorkedMinutes, formatMinutesToTime } from '@/utils/timeUtils';
import { expectedMinutesOn, punchesOn } from '@/utils/schedule';
import { useScheduleDays } from '@/hooks/useScheduleDays';
import { useHolidays } from '@/hooks/useHolidays';
import { useAuth } from '@/hooks/useAuth';
import { RecordHistory } from './RecordHistory';
import { AdjustmentRequest } from './AdjustmentRequest';
import { Calendar, Save, Trash2, Lock, Clock } from 'lucide-react';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { usePayrollSettings } from '@/hooks/usePayrollSettings';
import { canCorrectPunch, checkNewPunchesAreNow, getPunchTime, getPunchToday, punchFields, PunchField, validatePunchSequence } from '@/utils/punchRules';

interface TimeRecordFormProps {
  selectedDate: string;
  existingRecord?: TimeRecord;
  onSave: (record: Omit<TimeRecord, 'id' | 'totalMinutes'>) => unknown;
  onUpdate: (id: string, updates: Partial<TimeRecord>) => unknown;
  onDelete: (id: string) => void;
  isAdmin?: boolean;
  compensation?: boolean;
}
const labels: Record<PunchField, string> = { entry1: 'Entrada 1', exit1: 'Saída 1', entry2: 'Entrada 2', exit2: 'Saída 2' };

export function TimeRecordForm({ selectedDate, existingRecord, onSave, onUpdate, onDelete, isAdmin = false, compensation = false }: TimeRecordFormProps) {
  const { punchEditToleranceMinutes } = usePayrollSettings();
  const saturday = isSaturday(selectedDate);
  const [dayType, setDayType] = useState<DayType>(existingRecord?.dayType || (saturday ? 'saturday' : 'work'));
  const [values, setValues] = useState<Partial<TimeRecord>>({});
  const [observation, setObservation] = useState('');
  const [saving, setSaving] = useState(false);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    setDayType(existingRecord?.dayType || (saturday ? 'saturday' : 'work'));
    setValues({ entry1: existingRecord?.entry1 || '', exit1: existingRecord?.exit1 || '', entry2: existingRecord?.entry2 || '', exit2: existingRecord?.exit2 || '' });
    setObservation(existingRecord?.observation || '');
  }, [selectedDate, existingRecord, saturday]);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  // A escala do dia decide quantas batidas há (sábado de plantão = 4) e a meta de horas.
  const { user } = useAuth();
  const { forUser } = useScheduleDays(selectedDate, selectedDate);
  const schedule = forUser(user?.id);
  const daySchedule = schedule?.(selectedDate);
  const holiday = useHolidays(selectedDate, selectedDate).byDate.get(selectedDate);
  const fields = punchFields(dayType, punchesOn(selectedDate, schedule));
  const next = fields.find(field => !existingRecord?.[field]);
  const today = selectedDate === getPunchToday(new Date(now));
  const editable = (field: PunchField) => isAdmin || (today && (existingRecord?.[field] ? canCorrectPunch(existingRecord, field, punchEditToleranceMinutes, now) : field === next));
  const locked = !isAdmin && (!today || (existingRecord && !fields.some(editable)));
  // Dia de hoje com alguma batida já protegida (passaram os minutos de correção), mas ainda com
  // batida livre: a pessoa continua batendo normalmente e também pode pedir ajuste das protegidas.
  const partlyProtected = !isAdmin && today && !!existingRecord && fields.some(field => !!existingRecord[field] && !editable(field));
  const worked = calculateWorkedMinutes({ ...values, dayType });
  const expected = dayType === 'work' || dayType === 'saturday' ? expectedMinutesOn(selectedDate, compensation, schedule) : 0;
  const balance = worked - expected;
  const complete = fields.length > 0 && fields.every(field => !!values[field]);
  const hasChanges = fields.some(field => (values[field] || '') !== (existingRecord?.[field] || '')) || (isAdmin && (dayType !== existingRecord?.dayType || observation !== (existingRecord?.observation || '')));

  const persist = async (punches: Partial<TimeRecord>) => {
    if (saving || locked) return;
    // A gestão lança qualquer horário; o colaborador, batida nova só com a hora de agora (o banco confere o mesmo).
    const error = validatePunchSequence(punches, fields) ?? (isAdmin ? undefined : checkNewPunchesAreNow(punches, existingRecord, fields));
    if (error) return toast.error(error);
    if (fields.length && !fields.some(field => punches[field])) return toast.error('Informe a primeira batida.');
    const record = {
      date: selectedDate, dayType,
      entry1: fields.includes('entry1') ? punches.entry1 || '' : '',
      exit1: fields.includes('exit1') ? punches.exit1 || '' : '',
      entry2: fields.includes('entry2') ? punches.entry2 || '' : '',
      exit2: fields.includes('exit2') ? punches.exit2 || '' : '',
      observation: observation || undefined,
    };
    setSaving(true);
    try {
      const result = existingRecord ? await onUpdate(existingRecord.id, record) : await onSave(record);
      if (result !== false && result !== undefined) toast.success('Batida salva com sucesso!');
    } catch { toast.error('Não foi possível salvar. Tente novamente.'); }
    finally { setSaving(false); }
  };

  if (isSunday(selectedDate) && !isAdmin && !daySchedule?.works) return (
    <Card className="shadow-card"><CardContent className="py-12 text-center"><Calendar className="h-8 w-8 mx-auto mb-4 text-muted-foreground" /><h3 className="font-semibold">Domingo</h3><p className="text-muted-foreground">Dia de descanso - sem registro de ponto.</p></CardContent></Card>
  );

  return (
    <Card className="shadow-card animate-fade-in">
      <CardHeader className="pb-4">
        <CardTitle className="flex items-start gap-3 text-lg"><Calendar className="h-5 w-5 text-primary shrink-0 mt-1" /><div><span className="inline-block first-letter:uppercase">{formatDate(selectedDate)}</span>{today && <span className="ml-2 text-xs font-normal text-success">Hoje</span>}</div>{existingRecord && user && <div className="ml-auto"><RecordHistory userId={existingRecord.userId ?? user.id} date={selectedDate} /></div>}</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={e => { e.preventDefault(); void persist(values); }} className="space-y-5">
          {/* Só o admin escolhe o tipo do dia (atestado, feriado...). O banco também bloqueia isso para funcionários. */}
          {/* Para quem não é gestão o tipo do dia é só informação: uma linha, em vez dos botões. */}
          {isAdmin
            ? <div className="space-y-3"><Label>Tipo do Dia</Label><DayTypeSelector value={dayType} onChange={value => { setDayType(value); setValues({}); }} isSaturday={saturday} disabled={saving} /></div>
            : <p className="text-sm text-muted-foreground">Tipo do dia: <strong className="text-foreground">{DAY_TYPE_LABELS[dayType]}</strong>. Feriado, férias, atestado e compensação são lançados pela gestão.</p>}
          {holiday && (
            <p className="rounded-lg border border-accent/40 bg-accent/10 p-3 text-sm">
              <strong>Feriado: {holiday.name}.</strong>{' '}
              {daySchedule?.works ? 'Você está de plantão pela escala.' : 'Não precisa bater ponto. Se trabalhar, as horas contam como extra.'}
            </p>
          )}
          {!holiday && daySchedule && !daySchedule.works && (dayType === 'work' || dayType === 'saturday') && (
            <p className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm">Folga pela escala. Se você trabalhar hoje, as horas contam como extra.</p>
          )}
          {daySchedule?.works && daySchedule.entry1 && (
            <p className="text-xs text-muted-foreground">Escala do dia: {daySchedule.entry1}–{daySchedule.exit1}{daySchedule.entry2 ? ` · ${daySchedule.entry2}–${daySchedule.exit2}` : ''}</p>
          )}
          {fields.length > 0 ? <>
            <div className="rounded-lg bg-muted/40 p-3 text-sm space-y-1">
              <p>{next ? <>Próxima batida: <strong>{labels[next]}</strong></> : 'Todas as batidas do dia foram registradas.'}</p>
              {!isAdmin && <p className="text-xs text-muted-foreground">A batida nova usa a hora de agora. Correção por {punchEditToleranceMinutes} minutos após salvar cada batida; esqueceu de bater ou precisa de outro horário, use Solicitar ajuste. Horário: UTC−4.</p>}
            </div>
            {/* A ação do dia a dia logo abaixo de "Próxima batida", antes dos campos de horário. */}
            {next && !locked && <Button type="button" size="lg" className="w-full gap-2" disabled={saving} onClick={() => { const updated = { ...values, [next]: getPunchTime() }; setValues(updated); void persist(updated); }}><Clock className="h-4 w-4" />Registrar agora · {labels[next]}</Button>}
            <div className={cn('grid gap-4', fields.length === 4 ? 'grid-cols-2 md:grid-cols-4' : 'grid-cols-2')}>
              {fields.map(field => <div key={field} className="space-y-1"><TimeInput label={labels[field]} value={values[field] || ''} onChange={value => setValues(previous => ({ ...previous, [field]: value }))} disabled={saving || !editable(field)} />
                {existingRecord?.[field] && <p className={cn('text-xs', editable(field) ? 'text-primary' : 'text-muted-foreground')}>{editable(field) ? 'Correção liberada' : 'Horário protegido'}</p>}
              </div>)}
            </div>
            <div className="rounded-lg border p-4 space-y-2" aria-label="Saldo do dia">
              <div className="flex justify-between text-sm"><span>Horas trabalhadas</span><strong className="num">{formatMinutesToTime(worked)}</strong></div>
              <div className="flex justify-between text-sm text-muted-foreground"><span>Meta do dia</span><span className="num">{formatMinutesToTime(expected)}</span></div>
              <div className={cn('flex justify-between font-semibold', balance >= 0 ? 'text-success' : 'text-destructive')}><span>{dayType === 'holiday_work' ? 'Feriado trabalhado · 100%' : balance >= 0 ? 'Saldo positivo / extras' : 'Saldo negativo / faltantes'}</span><span className="num">{balance >= 0 ? '+' : '−'}{formatMinutesToTime(Math.abs(balance))}</span></div>
              {!complete && <p className="text-xs text-muted-foreground">Saldo parcial: considera somente os períodos encerrados, sem contar o tempo em andamento.</p>}
            </div>
          </> : <p className="rounded-lg bg-muted/50 p-4 text-sm text-muted-foreground">Não é necessário registrar horários para este tipo de dia.</p>}
          <div className="space-y-2"><Label htmlFor="record-observation">Observação (opcional)</Label><Textarea id="record-observation" value={observation} onChange={e => setObservation(e.target.value)} placeholder="Adicione uma observação se necessário..." rows={2} disabled={saving || (!isAdmin && (!!existingRecord || !today))} /></div>
          {locked ? <p className="flex items-center gap-2 text-sm text-muted-foreground"><Lock className="h-4 w-4" />{!today ? 'Somente o administrador pode alterar outros dias.' : 'Horários protegidos. Solicite alterações ao administrador.'}</p> : <Button type="submit" disabled={saving || (!!existingRecord && !hasChanges)} className="w-full gap-2"><Save className="h-4 w-4" />{saving ? 'Salvando...' : existingRecord ? 'Salvar batida / correção' : 'Salvar Registro'}</Button>}
          {/* 0036: batida nova só com a hora de agora, então quem esqueceu de bater hoje também precisa do pedido de ajuste. */}
          {!isAdmin && user && selectedDate <= getPunchToday(new Date(now)) && <AdjustmentRequest userId={user.id} date={selectedDate} record={existingRecord} fields={fields} />}
          {existingRecord && isAdmin && <Button type="button" variant="destructive" disabled={saving} onClick={() => onDelete(existingRecord.id)} className="gap-2"><Trash2 className="h-4 w-4" />Excluir</Button>}
        </form>
      </CardContent>
    </Card>
  );
}
