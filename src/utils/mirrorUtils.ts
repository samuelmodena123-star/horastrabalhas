import { TimeRecord, DAY_TYPE_LABELS } from '@/types/timeRecord';
import { getExpectedMinutesForDay, formatMinutesToTime } from '@/utils/timeUtils';

export const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export interface MirrorRow {
  date: string;
  weekday: number;
  record?: TimeRecord;
  expected: number;
  worked: number;
  balance: number;
  isFuture: boolean;
}

const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function buildMirrorRows(
  records: TimeRecord[], start: string, end: string, today: string, compensation = false,
): MirrorRow[] {
  const list: MirrorRow[] = [];
  const cursor = new Date(start + 'T00:00:00');
  const endD = new Date(end + 'T00:00:00');
  while (cursor <= endD) {
    const date = iso(cursor);
    const weekday = cursor.getDay();
    const record = records.find(r => r.date === date);
    let expected = 0;
    if (record) {
      expected = record.dayType === 'work' || record.dayType === 'saturday' || record.dayType === 'compensation'
        ? (weekday === 0 ? 0 : getExpectedMinutesForDay(weekday === 6 ? 'saturday' : 'work', compensation))
        : 0;
    } else if (weekday >= 1 && weekday <= 5) expected = getExpectedMinutesForDay('work', compensation);
    else if (weekday === 6) expected = getExpectedMinutesForDay('saturday', compensation);
    const worked = record?.totalMinutes || 0;
    const isFuture = date > today;
    list.push({ date, weekday, record, expected, worked, balance: isFuture ? 0 : worked - expected, isFuture });
    cursor.setDate(cursor.getDate() + 1);
  }
  return list;
}

export function mirrorTotals(rows: MirrorRow[]) {
  const worked = rows.reduce((s, r) => s + r.worked, 0);
  const expected = rows.filter(r => !r.isFuture).reduce((s, r) => s + r.expected, 0);
  return { worked, expected, balance: worked - expected };
}

export function fmtBalance(mins: number) {
  if (mins === 0) return '00:00';
  return `${mins > 0 ? '+' : '-'}${formatMinutesToTime(Math.abs(mins))}`;
}

export function fmtDateBR(d: string) {
  const [y, m, day] = d.split('-');
  return `${day}/${m}/${y}`;
}

/** Linha "plana" para tabelas de PDF/Excel. */
export function mirrorRowToCells(r: MirrorRow): string[] {
  const rec = r.record;
  const tipo = rec ? DAY_TYPE_LABELS[rec.dayType]
    : r.isFuture ? '' : r.weekday === 0 || (r.weekday === 6 && r.expected === 0) ? 'Folga' : 'Sem registro';
  return [
    `${WEEKDAYS[r.weekday]} ${fmtDateBR(r.date).slice(0, 5)}`,
    tipo,
    rec?.entry1 || '', rec?.exit1 || '', rec?.entry2 || '', rec?.exit2 || '',
    r.worked ? formatMinutesToTime(r.worked) : '',
    r.isFuture ? '' : fmtBalance(r.balance),
    [rec?.justification ? `Justificativa: ${rec.justification}` : '', rec?.observation || ''].filter(Boolean).join(' | '),
  ];
}

export const MIRROR_HEADER = ['Data', 'Tipo', 'Entrada 1', 'Saída 1', 'Entrada 2', 'Saída 2', 'Horas', 'Saldo', 'Justificativa / Obs.'];
