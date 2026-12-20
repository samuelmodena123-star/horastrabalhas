import { DayType, TimeRecord } from '@/types/timeRecord';

export const PUNCH_FIELDS = ['entry1', 'exit1', 'entry2', 'exit2'] as const;
export type PunchField = typeof PUNCH_FIELDS[number];
/**
 * Batidas do dia. `punches` vem da escala do colaborador (ver punchesOn em schedule.ts):
 * 2 para jornada sem almoço, 4 com almoço. Atestado, feriado etc. não têm batidas.
 */
export function punchFields(dayType: DayType, punches: 2 | 4): readonly PunchField[] {
  if (dayType !== 'work' && dayType !== 'saturday' && dayType !== 'holiday_work') return [];
  return punches === 2 ? PUNCH_FIELDS.slice(0, 2) : PUNCH_FIELDS;
}
export function canCorrectPunch(record: TimeRecord | undefined, field: PunchField, tolerance: number, now = Date.now()): boolean {
  const stamp = record?.punchRecordedAt?.[field];
  return !!stamp && tolerance > 0 && now < Date.parse(stamp) + tolerance * 60000;
}
export function validatePunchSequence(values: Partial<TimeRecord>, fields: readonly PunchField[]): string | undefined {
  let empty = false;
  let last = -1;
  for (const field of fields) {
    const value = values[field];
    if (!value) { empty = true; continue; }
    if (empty || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return 'Preencha as batidas em ordem, com horários válidos.';
    const [h, m] = value.split(':').map(Number);
    if (h * 60 + m < last) return 'Os horários devem estar em ordem cronológica.';
    last = h * 60 + m;
  }
}
export function getPunchToday(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Manaus', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}
export function getPunchTime(now = new Date()): string {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Manaus', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now);
}
