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
