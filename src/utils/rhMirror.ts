import type { MirrorRow } from './mirrorUtils';

/** Um dia do espelho do RH, como o colaborador revisou. */
export interface RhDay {
  date: string;
  punches: string[];
  /** Total do dia pelo RH. null = o espelho não traz o total; aí é calculado pelas batidas. */
  workedMinutes: number | null;
  note: string;
}

/** Espelho do RH (minutos; saldo negativo = devendo). null = não aparece no espelho. */
export interface RhMirror {
  periodStart: string;
  periodEnd: string;
  openingBalance: number | null;
  closingBalance: number | null;
  compensated: number | null;
  normal: number | null;
  overtime: number | null;
  days: RhDay[];
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]?\d|2[0-3]):([0-5]\d)$/;

const intOrNull = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : null);

/** Batidas em pares (entrada/saída). Uma batida sozinha no fim não soma nada. */
export function minutesFromPunches(punches: string[]): number {
  let total = 0;
  for (let i = 0; i + 1 < punches.length; i += 2) {
    const [a, b] = [punches[i], punches[i + 1]].map(t => {
      const [h, m] = t.split(':').map(Number);
      return h * 60 + m;
    });
    total += b >= a ? b - a : b + 1440 - a; // passou da meia-noite
  }
  return total;
}

/**
 * Confere o que a IA devolveu antes de mostrar na tela: a IA pode errar o formato,
 * então só passam datas e horários válidos, e os dias ficam em ordem e sem repetição.
 * Quando o período não vem legível, usa o período que está aberto no app.
 */
export function normalizeRhMirror(raw: unknown, fallback: { start: string; end: string }): RhMirror {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const periodStart = typeof r.period_start === 'string' && DATE.test(r.period_start) ? r.period_start : fallback.start;
  const periodEnd = typeof r.period_end === 'string' && DATE.test(r.period_end) && r.period_end >= periodStart ? r.period_end : fallback.end;
  const seen = new Set<string>();
  const days: RhDay[] = [];
  for (const item of Array.isArray(r.days) ? r.days : []) {
    const d = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    if (typeof d.date !== 'string' || !DATE.test(d.date) || seen.has(d.date)) continue;
    seen.add(d.date);
    const punches = (Array.isArray(d.punches) ? d.punches : [])
      .filter((p): p is string => typeof p === 'string' && TIME.test(p.trim()))
      .map(p => p.trim().padStart(5, '0'));
    const worked = intOrNull(d.worked_minutes);
    days.push({
      date: d.date,
      punches,
      workedMinutes: worked !== null && worked >= 0 ? worked : null,
      note: typeof d.note === 'string' ? d.note.slice(0, 60) : '',
    });
  }
  days.sort((a, b) => a.date.localeCompare(b.date));
  return {
    periodStart, periodEnd,
    openingBalance: intOrNull(r.opening_balance),
    closingBalance: intOrNull(r.closing_balance),
    compensated: intOrNull(r.compensated),
    normal: intOrNull(r.normal),
    overtime: intOrNull(r.overtime),
    days,
  };
}

export type CompareStatus = 'ok' | 'diferente' | 'so_app' | 'so_rh';

export interface CompareRow {
  date: string;
  app: number | null;
  rh: number | null;
  /** app − RH, em minutos. */
  diff: number;
  status: CompareStatus;
  rhPunches: string[];
}

/** Tolerância em minutos: arredondamentos do relógio do RH não contam como divergência. */
export const TOLERANCE = 5;

/** Compara, dia a dia, as horas trabalhadas no app com as do RH. */
export function compareWithRh(rows: MirrorRow[], rh: RhMirror, tolerance = TOLERANCE): CompareRow[] {
  const rhByDate = new Map(rh.days.map(d => [d.date, d]));
  const out: CompareRow[] = [];
  for (const row of rows) {
    if (row.isFuture) continue;
    const rhDay = rhByDate.get(row.date);
    const app = row.record ? row.worked : null;
    const rhWorked = rhDay ? rhDay.workedMinutes ?? minutesFromPunches(rhDay.punches) : null;
    if (app === null && (rhWorked === null || rhWorked === 0)) continue; // nenhum dos dois tem horas
    const diff = (app ?? 0) - (rhWorked ?? 0);
    const status: CompareStatus =
      app === null ? 'so_rh' : rhWorked === null ? 'so_app' : Math.abs(diff) <= tolerance ? 'ok' : 'diferente';
    out.push({ date: row.date, app, rh: rhWorked, diff, status, rhPunches: rhDay?.punches ?? [] });
  }
  return out;
}

/** Converte para o formato salvo no banco (colunas snake_case). */
export function rhMirrorToDb(m: RhMirror, userId: string) {
  return {
    user_id: userId,
    period_start: m.periodStart,
    period_end: m.periodEnd,
    opening_balance_minutes: m.openingBalance,
    closing_balance_minutes: m.closingBalance,
    compensated_minutes: m.compensated,
    normal_minutes: m.normal,
    overtime_minutes: m.overtime,
    days: m.days.map(d => ({ date: d.date, punches: d.punches, worked_minutes: d.workedMinutes, note: d.note })),
  };
}

/** Lê o que veio do banco (mesmo formato da IA, então reaproveita a validação). */
export function rhMirrorFromDb(row: Record<string, unknown>): RhMirror {
  return normalizeRhMirror({
    period_start: row.period_start, period_end: row.period_end,
    opening_balance: row.opening_balance_minutes, closing_balance: row.closing_balance_minutes,
    compensated: row.compensated_minutes, normal: row.normal_minutes, overtime: row.overtime_minutes,
    days: row.days,
  }, { start: String(row.period_start), end: String(row.period_end) });
}
