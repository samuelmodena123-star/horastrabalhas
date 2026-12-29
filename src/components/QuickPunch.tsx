import { useEffect, useState } from 'react';
import { Clock, Check } from 'lucide-react';
import { toast } from 'sonner';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { LiveClock } from './LiveClock';
import { useAuth } from '@/hooks/useAuth';
import { useScheduleDays } from '@/hooks/useScheduleDays';
import { useHolidays } from '@/hooks/useHolidays';
import { punchesOn } from '@/utils/schedule';
import { calculateWorkedMinutes, formatMinutesToTime, isSaturday } from '@/utils/timeUtils';
import { getPunchTime, getPunchToday, punchFields, PunchField, validatePunchSequence } from '@/utils/punchRules';
import { DAY_TYPE_LABELS, TimeRecord } from '@/types/timeRecord';
import { cn } from '@/lib/utils';

interface Props {
  /** Registro de hoje do próprio usuário (se já houver). */
  record?: TimeRecord;
  onSave: (record: Omit<TimeRecord, 'id' | 'totalMinutes'>) => unknown;
  onUpdate: (id: string, updates: Partial<TimeRecord>) => unknown;
  /** Leva para a aba Registrar (correções, outro dia, dia de folga trabalhado). */
  onOpenRegister: () => void;
}

// Nomes de cada batida pensando em quem lê, não no campo do banco.
const NAMES4: Record<PunchField, string> = { entry1: 'Entrada', exit1: 'Saída para intervalo', entry2: 'Volta do intervalo', exit2: 'Saída' };
const NAMES2: Record<PunchField, string> = { entry1: 'Entrada', exit1: 'Saída', entry2: '', exit2: '' };

/**
 * Bater o ponto direto do Início: relógio, a próxima batida num botão e a jornada de hoje
 * em linha do tempo (o que já foi batido e o horário previsto pela escala para o resto).
 * Usa as mesmas regras e o mesmo salvamento da aba Registrar; correções e outros dias continuam lá.
 */
export function QuickPunch({ record, onSave, onUpdate, onOpenRegister }: Props) {
  const { user } = useAuth();
  const [saving, setSaving] = useState(false);
  // "Hoje" no horário de Porto Velho; revisto a cada 30 s para virar o dia à meia-noite sem recarregar.
  const [today, setToday] = useState(() => getPunchToday());
  useEffect(() => {
    const timer = window.setInterval(() => setToday(getPunchToday()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const { forUser } = useScheduleDays(today, today);
  const schedule = forUser(user?.id);
  const day = schedule?.(today);
  const holiday = useHolidays(today, today).byDate.get(today);
  const dayType = record?.dayType ?? (isSaturday(today) ? 'saturday' : 'work');
  const fields = punchFields(dayType, punchesOn(today, schedule));
  const names = fields.length === 2 ? NAMES2 : NAMES4;
  const next = fields.find(field => !record?.[field]);
  const punched = fields.filter(field => record?.[field]);
  const last = punched[punched.length - 1];
  // Escala ainda carregando (day indefinido): mostra o botão; a regra do banco decide no fim.
  const workDay = day ? day.works : true;
  const worked = record ? calculateWorkedMinutes({ ...record, dayType }) : 0;
  const planned: Partial<Record<PunchField, string | null>> = day?.works
    ? { entry1: day.entry1, exit1: day.exit1, entry2: day.entry2, exit2: day.exit2 } : {};

  const punch = async () => {
    if (!next || saving) return;
    const values: Partial<TimeRecord> = { entry1: record?.entry1, exit1: record?.exit1, entry2: record?.entry2, exit2: record?.exit2, [next]: getPunchTime() };
    const error = validatePunchSequence(values, fields);
    if (error) return toast.error(error);
    const data = {
      date: today, dayType,
      entry1: values.entry1 || '', exit1: values.exit1 || '',
      entry2: fields.includes('entry2') ? values.entry2 || '' : '',
      exit2: fields.includes('exit2') ? values.exit2 || '' : '',
      observation: record?.observation || undefined,
    };
    setSaving(true);
    try {
      const result = record ? await onUpdate(record.id, data) : await onSave(data);
      if (result !== false && result !== undefined) toast.success(`${names[next]} registrada às ${values[next]}.`);
    } catch { toast.error('Não foi possível salvar. Tente novamente.'); }
    finally { setSaving(false); }
  };

  // Uma frase dizendo onde a pessoa está no dia.
  let status: string;
  if (fields.length === 0) status = `Hoje: ${DAY_TYPE_LABELS[dayType]}. Não precisa bater ponto.`;
  else if (!last && holiday && !workDay) status = `Feriado: ${holiday.name}. Hoje não precisa bater ponto.`;
  else if (!last && !workDay) status = 'Hoje é folga pela escala.';
  else if (!last) status = planned.entry1 ? `Sua jornada começa às ${planned.entry1}.` : 'Você ainda não registrou a entrada.';
  else if (!next) status = `Jornada encerrada às ${record?.[last]} · ${formatMinutesToTime(worked)} trabalhadas.`;
  else if (last === 'exit1') status = `Em intervalo desde ${record?.exit1}.`;
  else status = `Em jornada desde ${record?.[last]}.`;
  const working = !!last && !!next && last !== 'exit1';

  return (
    <Card className="shadow-card" aria-label="Bater ponto">
      <CardContent className="grid gap-6 pt-6 md:grid-cols-[minmax(0,1fr)_16rem] md:gap-10">
        <div className="space-y-4">
          <p className={cn('flex items-center gap-2 text-sm', working ? 'text-success' : 'text-muted-foreground')}>
            <span className={cn('h-2 w-2 rounded-full', working ? 'bg-success' : 'bg-muted-foreground/50')} aria-hidden />
            {status}
          </p>
          <LiveClock />
          {next && (workDay || last) ? (
            <Button size="lg" className="w-full gap-2 sm:w-auto" disabled={saving} onClick={() => void punch()}>
              <Clock className="h-4 w-4" />{saving ? 'Registrando…' : `Registrar ${names[next].toLowerCase()}`}
            </Button>
          ) : (
            <Button variant="link" className="h-auto p-0 text-sm" onClick={onOpenRegister}>
              {fields.length && !workDay ? 'Vai trabalhar hoje? Registre na aba Registrar' : 'Ver detalhes na aba Registrar'}
            </Button>
          )}
          {next && (workDay || last) && (
            <p className="text-xs text-muted-foreground">
              Errou um horário? Corrija na <button type="button" className="underline underline-offset-2" onClick={onOpenRegister}>aba Registrar</button>.
            </p>
          )}
        </div>

        {fields.length > 0 && (
          <div className="md:border-l md:pl-8">
            <h3 className="label-caps mb-3">Jornada de hoje</h3>
            <ol className="space-y-3">
              {fields.map(field => {
                const done = !!record?.[field];
                const current = field === next;
                return (
                  <li key={field} className="flex items-center gap-3 text-sm">
                    <span aria-hidden className={cn('flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2',
                      done ? 'border-success bg-success text-success-foreground' : current ? 'border-primary' : 'border-muted-foreground/40')}>
                      {done && <Check className="h-2.5 w-2.5" strokeWidth={4} />}
                    </span>
                    <span className={cn('flex-1', current && 'font-medium', !done && !current && 'text-muted-foreground')}>{names[field]}</span>
                    {done
                      ? <span className="num font-medium">{record?.[field]}</span>
                      : planned[field] ? <span className="num text-xs text-muted-foreground">prev. {planned[field]}</span> : null}
                  </li>
                );
              })}
            </ol>
            {last && <p className="mt-4 border-t pt-3 text-xs text-muted-foreground">Trabalhadas hoje: <strong className="num text-foreground">{formatMinutesToTime(worked)}</strong></p>}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
