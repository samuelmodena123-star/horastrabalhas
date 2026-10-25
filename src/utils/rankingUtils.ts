import { TimeRecord } from '@/types/timeRecord';
import {
  countBusinessDaysInRange,
  getExpectedMinutesForDay,
  parseTime,
} from '@/utils/timeUtils';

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

/** Horário padrão de entrada — depois disso conta como atraso. */
export const STANDARD_ENTRY = '08:00';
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
  /** Colaborador compensa as 4h do sábado durante a semana. */
  saturdayCompensation?: boolean;
}

export function scoreToGrade(score: number): Grade {
  if (score >= 90) return 'S';
  if (score >= 80) return 'A';
  if (score >= 70) return 'B';
  if (score >= 55) return 'C';
  return 'D';
}

export function isLate(r: TimeRecord): boolean {
  return !!r.entry1 && parseTime(r.entry1) > parseTime(STANDARD_ENTRY) + LATE_TOLERANCE_MINUTES;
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
  const effectiveEnd = today < periodEnd ? today : periodEnd;
  const inRange = records.filter(r => r.date >= periodStart && r.date <= effectiveEnd);

  const { workDays, saturdays: rawSaturdays } = countBusinessDaysInRange(periodStart, effectiveEnd);
  const saturdays = comp ? 0 : rawSaturdays;

  const isExcused = (r: TimeRecord) =>
    r.dayType === 'holiday' || r.dayType === 'holiday_work' || r.dayType === 'medical' || r.dayType === 'vacation';
  const excusedRecords = inRange.filter(r => isExcused(r) && !(comp && isSat(r.date)));

  const expectedDays = Math.max(0, workDays + saturdays - excusedRecords.length);

  const expectedMinutesRaw =
    workDays * getExpectedMinutesForDay('work', comp) +
    saturdays * getExpectedMinutesForDay('saturday', comp);
  const excusedMinutes = excusedRecords.reduce(
    (sum, r) => sum + getExpectedMinutesForDay(isSat(r.date) ? 'saturday' : 'work', comp),
    0,
  );
  const expectedMinutes = Math.max(0, expectedMinutesRaw - excusedMinutes);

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
  const registeredDays = workedDaysRecords.length;
  const missingDays = Math.max(0, expectedDays - registeredDays);
  const lateDays = workedDaysRecords.filter(r => !r.justification?.trim() && isLate(r)).length;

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
      text: `${r.lateDays} atraso(s) após ${STANDARD_ENTRY} (+${LATE_TOLERANCE_MINUTES} min). A partir de ${MULTIPLE_LATE_THRESHOLD} atrasos a nota cai mais.`,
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

function isSat(dateString: string): boolean {
  return new Date(dateString + 'T00:00:00').getDay() === 6;
}
