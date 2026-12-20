import type { TimeRecord } from '@/types/timeRecord';
import type { DaySchedule } from './schedule';
import type { PunchField } from './punchRules';

const LABELS: Record<PunchField, string> = { entry1: 'entrada', exit1: 'saída para o intervalo', entry2: 'volta do intervalo', exit2: 'saída' };

const toMin = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};

export interface Reminder {
  field: PunchField;
  /** Minutos do dia em que o lembrete deve aparecer. */
  atMinutes: number;
  message: string;
}

/**
 * Próximo lembrete de batida do dia: a primeira batida que falta, alguns minutos depois
 * do horário da escala. Sem escala com horários, folga, ausência ou se já passou
 * mais de uma hora (lembrete velho não ajuda), não lembra.
 */
export function nextReminder(day: DaySchedule | undefined, record: TimeRecord | undefined, nowMinutes: number, delay = 5): Reminder | null {
  if (!day || !day.works || day.source === 'antes_do_inicio') return null;
  if (record && !['work', 'saturday', 'holiday_work'].includes(record.dayType)) return null;
  const fields: PunchField[] = day.punches === 2 ? ['entry1', 'exit1'] : ['entry1', 'exit1', 'entry2', 'exit2'];
  const planned: Record<PunchField, string | null> = {
    entry1: day.entry1, exit1: day.exit1, entry2: day.entry2, exit2: day.exit2,
  };
  const field = fields.find(f => !record?.[f]);
  if (!field || !planned[field]) return null;
  const atMinutes = toMin(planned[field]!) + delay;
  if (nowMinutes > atMinutes + 60) return null;
  return { field, atMinutes, message: `Não esqueça de registrar a ${LABELS[field]} (previsto ${planned[field]}).` };
}
