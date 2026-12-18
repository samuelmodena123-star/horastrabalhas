import { DayType, TimeRecord } from '@/types/timeRecord';
import { getPunchToday } from './punchRules';

export function parseTime(time: string): number {
  if (!time) return 0;
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

export function formatMinutesToTime(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${hours.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}`;
}

/**
 * Jornada padrão: 8h diárias de trabalho efetivo, com intervalo padrão de 2h.
 * Presença esperada (entrada1 → saída2) = 10h.
 * Intervalo mínimo descontado = 1h. Se o colaborador tirar apenas 1h de intervalo
 * em vez de 2h, ele trabalha 9h e gera +1h de saldo positivo.
 */
export const DEFAULT_BREAK_MINUTES = 2 * 60; // 2h padrão
export const MIN_BREAK_MINUTES = 60; // 1h mínimo

export function calculateWorkedMinutes(record: Partial<TimeRecord>): number {
  const { entry1, exit1, entry2, exit2, dayType } = record;

  if (dayType === 'holiday' || dayType === 'medical' || dayType === 'vacation' || dayType === 'compensation') {
    return 0;
  }

  // Sábado: jornada única (sem intervalo)
  if (dayType === 'saturday' || (dayType === 'holiday_work' && !(entry2 && exit2))) {
    if (entry1 && exit1) {
      return Math.max(0, parseTime(exit1) - parseTime(entry1));
    }
    return 0;
  }

  // Dia útil: trabalho efetivo = presença total − intervalo declarado (mínimo 1h)
  if (entry1 && exit1 && entry2 && exit2) {
    const presence = parseTime(exit2) - parseTime(entry1);
    const declaredBreak = parseTime(entry2) - parseTime(exit1);
    const effectiveBreak = Math.max(MIN_BREAK_MINUTES, declaredBreak);
    return Math.max(0, presence - effectiveBreak);
  }

  // Apenas um período registrado (parcial)
  if (entry1 && exit1) {
    return Math.max(0, parseTime(exit1) - parseTime(entry1));
  }

  return 0;
}

/**
 * Escala configurável pelo admin: carga semanal e horas de sábado.
 * Dia útil = (semanal − sábado) / 5. Com compensação de sábado: semanal / 5 e sábado livre.
 */
let weeklyMinutes = 44 * 60;
let saturdayMinutes = 4 * 60;
export function setWorkSchedule(weekly: number, saturday: number) {
  weeklyMinutes = Math.max(60, Math.round(weekly || 2640));
  saturdayMinutes = Math.min(weeklyMinutes, Math.max(0, Math.round(saturday ?? 240)));
}
export function getWorkSchedule() {
  return { weeklyMinutes, saturdayMinutes };
}
export const COMPENSATED_WORKDAY_MINUTES = 8 * 60 + 48;

export function getExpectedMinutesForDay(dayType: DayType, compensation = false): number {
  switch (dayType) {
    case 'work':
      return Math.round(compensation ? weeklyMinutes / 5 : (weeklyMinutes - saturdayMinutes) / 5);
    case 'saturday':
      return compensation ? 0 : saturdayMinutes;
    default:
      return 0;
  }
}

export function getDayOfWeek(dateString: string): number {
  const date = new Date(dateString + 'T00:00:00');
  return date.getDay();
}

export function isSaturday(dateString: string): boolean {
  return getDayOfWeek(dateString) === 6;
}

export function isSunday(dateString: string): boolean {
  return getDayOfWeek(dateString) === 0;
}

export function formatDate(dateString: string): string {
  const date = new Date(dateString + 'T00:00:00');
  return date.toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
  });
}

export function formatShortDate(dateString: string): string {
  const date = new Date(dateString + 'T00:00:00');
  return date.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
  });
}

export function getWeekBounds(dateString: string): { start: string; end: string } {
  const date = new Date(dateString + 'T00:00:00');
  const day = date.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  
  const monday = new Date(date);
  monday.setDate(date.getDate() + diffToMonday);
  
  const saturday = new Date(monday);
  saturday.setDate(monday.getDate() + 5);
  
  return {
    start: monday.toISOString().split('T')[0],
    end: saturday.toISOString().split('T')[0],
  };
}

export function generateId(): string {
  return Math.random().toString(36).substring(2, 9);
}

export function getTodayDate(): string {
  return getPunchToday();
}

/** 31 representa fechamento automático; 1–28 mantém suporte ao fechamento fixo. */
export const MONTH_END_CLOSING = 31;
let payrollClosingDay = 20;
export function setPayrollClosingDay(day: number) {
  payrollClosingDay = day === MONTH_END_CLOSING ? day : Math.min(28, Math.max(1, Math.round(day || 20)));
}
export function getPayrollClosingSetting(): number {
  return payrollClosingDay;
}
export function getPayrollClosingDay(year = new Date().getFullYear(), month = new Date().getMonth()): number {
  if (payrollClosingDay !== MONTH_END_CLOSING) return payrollClosingDay;
  // Fevereiro fecha sempre em 28, inclusive em anos bissextos.
  const date = new Date(year, month + 1, 0);
  return date.getMonth() === 1 ? 28 : date.getDate();
}

export function getPayrollPeriod(year: number, month: number): { start: string; end: string } {
  const previousMonth = new Date(year, month - 1, 1);
  const startDate = new Date(previousMonth.getFullYear(), previousMonth.getMonth(),
    getPayrollClosingDay(previousMonth.getFullYear(), previousMonth.getMonth()) + 1);
  const endDate = new Date(year, month, getPayrollClosingDay(year, month));
  const fmt = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return { start: fmt(startDate), end: fmt(endDate) };
}

/** Datas após o fechamento pertencem ao período seguinte, sem lacunas entre períodos. */
export function getPayrollPeriodForDate(dateString: string): { year: number; month: number } {
  const date = new Date(dateString + 'T00:00:00');
  let year = date.getFullYear();
  let month = date.getMonth();
  if (date.getDate() > getPayrollClosingDay(year, month)) {
    month += 1;
    if (month > 11) {
      month = 0;
      year += 1;
    }
  }
  return { year, month };
}

/**
 * Conta dias úteis (seg-sex) e sábados dentro de um intervalo (inclusive).
 */
export function countBusinessDaysInRange(start: string, end: string): { workDays: number; saturdays: number } {
  const startDate = new Date(start + 'T00:00:00');
  const endDate = new Date(end + 'T00:00:00');
  let workDays = 0;
  let saturdays = 0;
  const current = new Date(startDate);
  while (current <= endDate) {
    const dow = current.getDay();
    if (dow >= 1 && dow <= 5) workDays++;
    else if (dow === 6) saturdays++;
    current.setDate(current.getDate() + 1);
  }
  return { workDays, saturdays };
}

