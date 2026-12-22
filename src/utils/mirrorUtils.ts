import { TimeRecord, DAY_TYPE_LABELS } from '@/types/timeRecord';
import { formatMinutesToTime } from '@/utils/timeUtils';
import { expectedMinutesOn, isBeforeTrackingStart, ScheduleLookup } from '@/utils/schedule';

export const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export interface MirrorRow {
  date: string;
  weekday: number;
  record?: TimeRecord;
  expected: number;
  worked: number;
  balance: number;
  isFuture: boolean;
  /** Antes do início da contagem (criação da conta): aparece, mas não entra nos totais. */
  beforeStart: boolean;
  /** Feriado do calendário que a escala tratou como folga (0030). */
  holiday?: boolean;
}

const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function buildMirrorRows(
  records: TimeRecord[], start: string, end: string, today: string, compensation = false, schedule?: ScheduleLookup,
): MirrorRow[] {
  const list: MirrorRow[] = [];
  const cursor = new Date(start + 'T00:00:00');
  const endD = new Date(end + 'T00:00:00');
  while (cursor <= endD) {
    const date = iso(cursor);
    const weekday = cursor.getDay();
    const record = records.find(r => r.date === date);
    // Atestado, feriado, férias e feriado trabalhado não têm jornada a cumprir.
    const owesHours = !record || record.dayType === 'work' || record.dayType === 'saturday' || record.dayType === 'compensation';
    const expected = owesHours ? expectedMinutesOn(date, compensation, schedule) : 0;
    const worked = record?.totalMinutes || 0;
    const isFuture = date > today;
    const beforeStart = isBeforeTrackingStart(date, schedule);
    const holiday = schedule?.(date)?.source === 'feriado';
    list.push({
      date, weekday, record, expected: beforeStart ? 0 : expected, worked,
      balance: isFuture || beforeStart ? 0 : worked - expected, isFuture, beforeStart, holiday,
    });
    cursor.setDate(cursor.getDate() + 1);
  }
  return list;
}

export function mirrorTotals(rows: MirrorRow[]) {
  const counted = rows.filter(r => !r.beforeStart);
  const worked = counted.reduce((s, r) => s + r.worked, 0);
  const expected = counted.filter(r => !r.isFuture).reduce((s, r) => s + r.expected, 0);
  return { worked, expected, balance: worked - expected };
}

export function fmtBalance(mins: number) {
  if (mins === 0) return '00:00';
  return `${mins > 0 ? '+' : '-'}${formatMinutesToTime(Math.abs(mins))}`;
}

/** Lê um saldo digitado como "-25:29", "+3:00" ou "12:30". Devolve minutos, ou null se inválido. */
export function parseBalance(text: string): number | null {
  const m = text.trim().match(/^([+-]?)(\d{1,4}):([0-5]\d)$/);
  if (!m) return null;
  const minutes = Number(m[2]) * 60 + Number(m[3]);
  return m[1] === '-' ? -minutes : minutes;
}

export function fmtDateBR(d: string) {
  const [y, m, day] = d.split('-');
  return `${day}/${m}/${y}`;
}

/** Linha "plana" para tabelas de PDF/Excel. */
export function mirrorRowToCells(r: MirrorRow): string[] {
  const rec = r.record;
  const tipo = rec ? DAY_TYPE_LABELS[rec.dayType]
    : r.beforeStart ? 'Antes do início' : r.holiday ? 'Feriado' : r.isFuture ? '' : r.expected === 0 ? 'Folga' : 'Sem registro';
  return [
    `${WEEKDAYS[r.weekday]} ${fmtDateBR(r.date).slice(0, 5)}`,
    tipo,
    rec?.entry1 || '', rec?.exit1 || '', rec?.entry2 || '', rec?.exit2 || '',
    r.worked ? formatMinutesToTime(r.worked) : '',
    r.isFuture || r.beforeStart ? '' : fmtBalance(r.balance),
    [rec?.justification ? `Justificativa: ${rec.justification}` : '', rec?.observation || ''].filter(Boolean).join(' | '),
  ];
}

export const MIRROR_HEADER = ['Data', 'Tipo', 'Entrada 1', 'Saída 1', 'Entrada 2', 'Saída 2', 'Horas', 'Saldo', 'Justificativa / Obs.'];
