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
const LATE_TOLERANCE_MINUTES = 10;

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
}

export function scoreToGrade(score: number): Grade {
  if (score >= 90) return 'S';
  if (score >= 80) return 'A';
  if (score >= 70) return 'B';
  if (score >= 55) return 'C';
  return 'D';
}

/**
 * Avalia um colaborador em um período de folha.
 * Nota = 70% aderência de horas + 30% pontualidade.
 * Apenas dias já decorridos (até hoje) entram no cálculo.
 */
export function evaluatePeriod(
  records: TimeRecord[],
  periodStart: string,
  periodEnd: string,
  today: string,
): RankingResult {
  const effectiveEnd = today < periodEnd ? today : periodEnd;
  const inRange = records.filter(r => r.date >= periodStart && r.date <= effectiveEnd);

  const { workDays, saturdays } = countBusinessDaysInRange(periodStart, effectiveEnd);

  // Dias de folga justificada (feriado, atestado, férias) não são cobrados
  const excusedDays = inRange.filter(
    r => r.dayType === 'holiday' || r.dayType === 'medical' || r.dayType === 'vacation',
  ).length;

  const expectedDaysRaw = workDays + saturdays;
  const expectedDays = Math.max(0, expectedDaysRaw - excusedDays);

  const expectedMinutesRaw =
    workDays * getExpectedMinutesForDay('work') + saturdays * getExpectedMinutesForDay('saturday');
  const excusedMinutes = inRange.reduce((sum, r) => {
    if (r.dayType === 'holiday' || r.dayType === 'medical' || r.dayType === 'vacation') {
      return sum + getExpectedMinutesForDay(r.date && isSat(r.date) ? 'saturday' : 'work');
    }
    return sum;
  }, 0);
  const expectedMinutes = Math.max(0, expectedMinutesRaw - excusedMinutes);

  const workedMinutes = inRange.reduce((s, r) => s + r.totalMinutes, 0);
  const balanceMinutes = workedMinutes - expectedMinutes;

  // Aderência de horas: falta pesa o dobro de excesso
  let hoursScore = 100;
  if (expectedMinutes > 0) {
    const diff = workedMinutes - expectedMinutes;
    const penaltyBase = diff < 0 ? Math.abs(diff) : Math.abs(diff) * 0.5;
    hoursScore = Math.max(0, 100 - (penaltyBase / expectedMinutes) * 100);
  }

  // Pontualidade: dias sem registro e atrasos na primeira entrada
  const workedDaysRecords = inRange.filter(
    r => r.dayType === 'work' || r.dayType === 'saturday',
  );
  const registeredDays = workedDaysRecords.length;
  const missingDays = Math.max(0, expectedDays - registeredDays);
  const lateDays = workedDaysRecords.filter(
    r => r.entry1 && parseTime(r.entry1) > parseTime(STANDARD_ENTRY) + LATE_TOLERANCE_MINUTES,
  ).length;

  let punctualityScore = 100;
  if (expectedDays > 0) {
    const penalty = (missingDays * 100 + lateDays * 35) / expectedDays;
    punctualityScore = Math.max(0, 100 - penalty);
  }

  const score = Math.round(hoursScore * 0.7 + punctualityScore * 0.3);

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
  };
}

function isSat(dateString: string): boolean {
  return new Date(dateString + 'T00:00:00').getDay() === 6;
}
