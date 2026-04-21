import { DayType, TimeRecord } from '@/types/timeRecord';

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

export function calculateWorkedMinutes(record: Partial<TimeRecord>): number {
  const { entry1, exit1, entry2, exit2, dayType } = record;
  
  if (dayType === 'holiday' || dayType === 'medical' || dayType === 'vacation') {
    return 0;
  }

  let total = 0;

  if (entry1 && exit1) {
    total += parseTime(exit1) - parseTime(entry1);
  }

  if (dayType !== 'saturday' && entry2 && exit2) {
    total += parseTime(exit2) - parseTime(entry2);
  }

  return Math.max(0, total);
}

export function getExpectedMinutesForDay(dayType: DayType): number {
  switch (dayType) {
    case 'work':
      return 8 * 60 + 48; // 8h48min (44h / 5 dias)
    case 'saturday':
      return 4 * 60; // 4h aos sábados
    case 'holiday':
    case 'medical':
    case 'vacation':
      return 0;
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
  return new Date().toISOString().split('T')[0];
}

/**
 * Período de fechamento da folha: do dia 21 do mês "anterior" ao dia 20 do mês de referência.
 * Ex.: período "Março/2026" = 21/02/2026 a 20/03/2026.
 * Recebe ano e mês (0-indexed) do mês de referência (mês de fechamento).
 */
export function getPayrollPeriod(year: number, month: number): { start: string; end: string } {
  const startDate = new Date(year, month - 1, 21);
  const endDate = new Date(year, month, 20);
  const fmt = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return { start: fmt(startDate), end: fmt(endDate) };
}

/**
 * Retorna o período de folha (ano/mês de fechamento) ao qual uma data pertence.
 * Datas do dia 21 em diante pertencem ao fechamento do mês seguinte.
 */
export function getPayrollPeriodForDate(dateString: string): { year: number; month: number } {
  const date = new Date(dateString + 'T00:00:00');
  const day = date.getDate();
  let year = date.getFullYear();
  let month = date.getMonth();
  if (day >= 21) {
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

