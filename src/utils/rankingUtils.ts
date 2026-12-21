import { TimeRecord } from '@/types/timeRecord';
import { parseTime } from '@/utils/timeUtils';
import { expectedMinutesOn, scheduledEntry, ScheduleLookup, STANDARD_ENTRY } from '@/utils/schedule';

export type Grade = 'S' | 'A' | 'B' | 'C' | 'D';

export const GRADE_LABELS: Record<Grade, string> = {
  S: 'Excelente',
  A: 'Ótimo',
  B: 'Bom',
  C: 'Atenção',
  D: 'Péssimo',
};

export const GRADE_COLORS: Record<Grade, string> = {
  S: 'bg-primary/15 text-primary border-primary/30',
  A: 'bg-success/15 text-success border-success/30',
  B: 'bg-accent/15 text-accent border-accent/30',
  C: 'bg-warning/15 text-warning border-warning/30',
  D: 'bg-destructive/15 text-destructive border-destructive/30',
};

/** Sem escala, a entrada prevista é 08:00; com escala, vem do horário do dia. */
export { STANDARD_ENTRY };
export const LATE_TOLERANCE_MINUTES = 10;
/** A partir deste número de atrasos no período, cada atraso extra tira pontos direto da nota. */
export const MULTIPLE_LATE_THRESHOLD = 3;
export const MULTIPLE_LATE_PENALTY_PER_DAY = 5;

export interface RankingResult {
  score: number;
  grade: Grade;
  hoursScore: number;
  punctualityScore: number;
  workedMinutes: number;
  expectedMinutes: number;
  balanceMinutes: number;
  expectedDays: number;
  registeredDays: number;
  missingDays: number;
  lateDays: number;
  justifiedDays: number;
  multipleLatePenalty: number;
}

export interface EvaluateOptions {
  /** Colaborador compensa as 4h do sábado durante a semana (regra antiga, sem escala). */
  saturdayCompensation?: boolean;
  /** Escala do colaborador. Sem ela, vale a regra geral (jornada vigente). */
  schedule?: ScheduleLookup;
}

export function scoreToGrade(score: number): Grade {
  if (score >= 90) return 'S';
  if (score >= 80) return 'A';
  if (score >= 70) return 'B';
  if (score >= 55) return 'C';
  return 'D';
}

/**
 * Atraso: entrada depois do horário previsto + tolerância.
 * `late` vem pronto quando o dado chega do ranking geral, que não traz os horários de outros colaboradores.
 */
export function isLate(r: TimeRecord & { late?: boolean }, expectedEntry: string = STANDARD_ENTRY): boolean {
  if (r.late !== undefined) return r.late;
  return !!r.entry1 && parseTime(r.entry1) > parseTime(expectedEntry) + LATE_TOLERANCE_MINUTES;
}

function* eachDate(start: string, end: string) {
  const cursor = new Date(start + 'T00:00:00');
  const last = new Date(end + 'T00:00:00');
  while (cursor <= last) {
    yield `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(cursor.getDate()).padStart(2, '0')}`;
    cursor.setDate(cursor.getDate() + 1);
  }
}

/** Penalidade extra por atrasos repetidos: 3 atrasos = -5, 4 = -10, ... */
export function multipleLatePenalty(lateDays: number): number {
  if (lateDays < MULTIPLE_LATE_THRESHOLD) return 0;
  return (lateDays - MULTIPLE_LATE_THRESHOLD + 1) * MULTIPLE_LATE_PENALTY_PER_DAY;
}

/**
 * Avalia um colaborador em um período de folha.
 * Nota = 70% aderência de horas + 30% pontualidade − penalidade por atrasos repetidos.
 * Dias com justificativa do administrador não contam como atraso/falta.
 */
export function evaluatePeriod(
  records: TimeRecord[],
  periodStart: string,
  periodEnd: string,
  today: string,
  options: EvaluateOptions = {},
): RankingResult {
  const comp = !!options.saturdayCompensation;
  const schedule = options.schedule;
  const effectiveEnd = today < periodEnd ? today : periodEnd;
  const inRange = records.filter(r => r.date >= periodStart && r.date <= effectiveEnd);
  const byDate = new Map(inRange.map(r => [r.date, r]));

  const isExcused = (r: TimeRecord) =>
    r.dayType === 'holiday' || r.dayType === 'holiday_work' || r.dayType === 'medical' || r.dayType === 'vacation';

  // Percorre o período dia a dia: a escala diz quanto era esperado em cada data.
  // Dias abonados (feriado, atestado, férias) saem do esperado.
  let expectedDays = 0;
  let expectedMinutes = 0;
  for (const date of eachDate(periodStart, effectiveEnd)) {
    const expected = expectedMinutesOn(date, comp, schedule);
    if (expected === 0) continue;
    const record = byDate.get(date);
    if (record && isExcused(record)) continue;
    expectedDays++;
    expectedMinutes += expected;
  }

  const workedMinutes = inRange.reduce((s, r) => s + r.totalMinutes, 0);
  const balanceMinutes = workedMinutes - expectedMinutes;

  let hoursScore = 100;
  if (expectedMinutes > 0) {
    const holidayWorked = inRange.filter(r => r.dayType === 'holiday_work').reduce((s, r) => s + r.totalMinutes, 0);
    const diff = workedMinutes - holidayWorked - expectedMinutes;
    const penaltyBase = diff < 0 ? Math.abs(diff) : Math.abs(diff) * 0.5;
    hoursScore = Math.max(0, 100 - (penaltyBase / expectedMinutes) * 100);
  }

  const workedDaysRecords = inRange.filter(r => r.dayType === 'work' || r.dayType === 'saturday' || r.dayType === 'compensation');
  const justifiedDays = workedDaysRecords.filter(r => !!r.justification?.trim()).length;
  const registeredDays = workedDaysRecords.filter(r => expectedMinutesOn(r.date, comp, schedule) > 0).length;
  const missingDays = Math.max(0, expectedDays - registeredDays);
  const lateDays = workedDaysRecords.filter(r => !r.justification?.trim() && isLate(r, scheduledEntry(r.date, schedule))).length;

  let punctualityScore = 100;
  if (expectedDays > 0) {
    const penalty = (missingDays * 100 + lateDays * 35) / expectedDays;
    punctualityScore = Math.max(0, 100 - penalty);
  }

  const extra = multipleLatePenalty(lateDays);
  const score = Math.max(0, Math.round(hoursScore * 0.7 + punctualityScore * 0.3) - extra);

  return {
    score,
    grade: scoreToGrade(score),
    hoursScore: Math.round(hoursScore),
    punctualityScore: Math.round(punctualityScore),
    workedMinutes,
    expectedMinutes,
    balanceMinutes,
    expectedDays,
    registeredDays,
    missingDays,
    lateDays,
    justifiedDays,
    multipleLatePenalty: extra,
  };
}

export interface RankingInsight {
  level: 'bad' | 'warn' | 'good';
  text: string;
}

const fmtH = (m: number) => `${Math.floor(Math.abs(m) / 60)}h${String(Math.abs(m) % 60).padStart(2, '0')}`;

/** Explica, em linguagem simples, por que a nota caiu (ou que está tudo bem). */
export function getRankingInsights(r: RankingResult): RankingInsight[] {
  const list: RankingInsight[] = [];
  if (r.multipleLatePenalty > 0) {
    list.push({
      level: 'bad',
      text: `${r.lateDays} atrasos no período: perdeu ${r.multipleLatePenalty} pontos extras por atrasos repetidos.`,
    });
  } else if (r.lateDays > 0) {
    list.push({
      level: 'warn',
      text: `${r.lateDays} atraso(s) após o horário de entrada previsto (+${LATE_TOLERANCE_MINUTES} min). A partir de ${MULTIPLE_LATE_THRESHOLD} atrasos a nota cai mais.`,
    });
  }
  if (r.missingDays > 0) {
    list.push({ level: 'bad', text: `${r.missingDays} dia(s) sem registro de ponto reduziram a pontualidade.` });
  }
  if (r.balanceMinutes < 0) {
    list.push({ level: 'bad', text: `Faltam ${fmtH(r.balanceMinutes)} para cumprir a carga esperada.` });
  } else if (r.expectedMinutes > 0 && r.balanceMinutes > r.expectedMinutes * 0.1) {
    list.push({ level: 'warn', text: `Excesso de ${fmtH(r.balanceMinutes)} acima da carga — horas extras em excesso também reduzem a nota.` });
  }
  if (r.justifiedDays > 0) {
    list.push({ level: 'good', text: `${r.justifiedDays} dia(s) com justificativa do administrador não foram penalizados.` });
  }
  if (list.filter(i => i.level !== 'good').length === 0) {
    list.push({ level: 'good', text: 'Sem perdas de pontuação no período. Continue assim!' });
  }
  return list;
}

/** Uma linha da função ranking_period do banco: um colaborador num dia. */
export interface RankingDayRow {
  user_id: string;
  name: string;
  sector: string;
  saturday_compensation: boolean;
  date: string;
  expected_minutes: number;
  day_type: string | null;
  total_minutes: number;
  late: boolean;
  justified: boolean;
  reward_points: number;
}

export interface RankingPerson {
  user_id: string;
  name: string;
  sector: string;
  rewardPoints: number;
  result: RankingResult;
}

/**
 * Monta o ranking a partir das linhas do banco.
 * O banco já resolveu a escala (minutos previstos) e o atraso de cada dia, e não manda
 * os horários das batidas. Aqui as linhas viram "registros" e uma escala para o evaluatePeriod,
 * assim a regra da nota continua num lugar só.
 */
export function buildRanking(rows: RankingDayRow[], periodStart: string, periodEnd: string, today: string): RankingPerson[] {
  const byUser = new Map<string, RankingDayRow[]>();
  for (const row of rows) {
    const list = byUser.get(row.user_id) ?? [];
    list.push(row);
    byUser.set(row.user_id, list);
  }
  return [...byUser.values()].map(days => {
    const first = days[0];
    const expected = new Map(days.map(d => [d.date, d.expected_minutes]));
    const schedule: ScheduleLookup = date => {
      const minutes = expected.get(date);
      return minutes === undefined ? undefined : {
        userId: first.user_id, date, works: minutes > 0, expectedMinutes: minutes, punches: 4, source: 'padrao',
        entry1: null, exit1: null, entry2: null, exit2: null,
      };
    };
    const records = days.filter(d => d.day_type).map(d => ({
      id: `${d.user_id}-${d.date}`,
      userId: d.user_id,
      date: d.date,
      dayType: d.day_type as TimeRecord['dayType'],
      totalMinutes: d.total_minutes,
      justification: d.justified ? 'justificado' : undefined,
      late: d.late,
    }));
    return {
      user_id: first.user_id,
      name: first.name,
      sector: first.sector,
      rewardPoints: first.reward_points,
      result: evaluatePeriod(records, periodStart, periodEnd, today, { saturdayCompensation: first.saturday_compensation, schedule }),
    };
  }).sort((a, b) => b.result.score - a.result.score);
}
