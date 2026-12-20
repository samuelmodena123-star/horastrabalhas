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

  // Com 4 batidas (dia útil, ou sábado de plantão pela escala):
  // trabalho efetivo = presença total − intervalo declarado (mínimo 1h).
  if (entry1 && exit1 && entry2 && exit2) {
    const presence = parseTime(exit2) - parseTime(entry1);
    const declaredBreak = parseTime(entry2) - parseTime(exit1);
    const effectiveBreak = Math.max(MIN_BREAK_MINUTES, declaredBreak);
    return Math.max(0, presence - effectiveBreak);
  }

  // Só 2 batidas: sábado curto (regra antiga) ou dia ainda incompleto.
  if (entry1 && exit1) {
    return Math.max(0, parseTime(exit1) - parseTime(entry1));
  }

  return 0;
}

/**
 * Jornada da regra geral (quem não tem escala), configurável pelo admin: carga semanal e horas de sábado.
 * Dia útil = (semanal − sábado) / 5. Com compensação de sábado: semanal / 5 e sábado livre.
 * `weeklyMinutes`/`saturdayMinutes` são a jornada mais recente; as antigas ficam em `workweekHistory`
 * (migração 0028), cada uma com o último dia em que valeu. As contas de uma data usam a daquela data.
 */
let weeklyMinutes = 44 * 60;
let saturdayMinutes = 4 * 60;
let workweekHistory: { validUntil: string; weeklyMinutes: number; saturdayMinutes: number }[] = [];
export function setWorkSchedule(weekly: number, saturday: number) {
  weeklyMinutes = Math.max(60, Math.round(weekly || 2640));
  saturdayMinutes = Math.min(weeklyMinutes, Math.max(0, Math.round(saturday ?? 240)));
}
/** Jornada mais recente (a que a tela de Configurações edita). */
export function getWorkSchedule() {
  return { weeklyMinutes, saturdayMinutes };
}
/** Guarda as jornadas antigas da regra geral (em qualquer ordem). */
export function setWorkweekHistory(history: { validUntil: string; weeklyMinutes: number; saturdayMinutes: number }[]) {
  workweekHistory = [...history].sort((a, b) => a.validUntil.localeCompare(b.validUntil));
}
/**
 * Jornada da regra geral que vale numa data: a primeira antiga que ainda valia nela, ou a mais
 * recente. Assim uma mudança cadastrada para o futuro (ex.: 40h em 16/12/2027) não muda a meta de hoje.
 */
export function getWorkScheduleOn(date: string) {
  const old = workweekHistory.find(h => h.validUntil >= date);
  return old ? { weeklyMinutes: old.weeklyMinutes, saturdayMinutes: old.saturdayMinutes } : getWorkSchedule();
}
export const COMPENSATED_WORKDAY_MINUTES = 8 * 60 + 48;

/** Minutos previstos de um dia pela regra geral. Sem `date`, usa a jornada que vale hoje. */
export function getExpectedMinutesForDay(dayType: DayType, compensation = false, date: string = getTodayDate()): number {
  const rule = getWorkScheduleOn(date);
  switch (dayType) {
    case 'work':
      return Math.round(compensation ? rule.weeklyMinutes / 5 : (rule.weeklyMinutes - rule.saturdayMinutes) / 5);
    case 'saturday':
      return compensation ? 0 : rule.saturdayMinutes;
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
  
  // Data local (toISOString converteria para UTC e poderia voltar um dia).
  const local = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return { start: local(monday), end: local(saturday) };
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

/**
 * Fechamentos definidos para um mês específico (chave "AAAA-MM" → data de fechamento "AAAA-MM-DD").
 * Servem para acompanhar a folha do RH quando ela não fecha sempre no mesmo dia.
 * O período de um mês vai do dia seguinte ao fechamento do mês anterior até o fechamento dele,
 * então os períodos continuam encostados, sem buraco e sem dia repetido.
 */
let closingOverrides: Record<string, string> = {};
export function setPayrollClosingOverrides(map: Record<string, string>) {
  closingOverrides = { ...map };
}
export function getPayrollClosingOverrides(): Record<string, string> {
  return { ...closingOverrides };
}
export const monthKey = (year: number, month: number) => {
  const d = new Date(year, month, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
const fmtIso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Data de fechamento do período do mês (o fechamento específico, se houver; senão o padrão). */
export function getPayrollClosingDate(year: number, month: number): string {
  const ref = new Date(year, month, 1);
  const custom = closingOverrides[monthKey(ref.getFullYear(), ref.getMonth())];
  if (custom) return custom;
  return fmtIso(new Date(ref.getFullYear(), ref.getMonth(), getPayrollClosingDay(ref.getFullYear(), ref.getMonth())));
}

export function getPayrollPeriod(year: number, month: number): { start: string; end: string } {
  const previousEnd = new Date(getPayrollClosingDate(year, month - 1) + 'T00:00:00');
  previousEnd.setDate(previousEnd.getDate() + 1);
  return { start: fmtIso(previousEnd), end: getPayrollClosingDate(year, month) };
}

/** Datas após o fechamento pertencem ao período seguinte, sem lacunas entre períodos. */
export function getPayrollPeriodForDate(dateString: string): { year: number; month: number } {
  const date = new Date(dateString + 'T00:00:00');
  let year = date.getFullYear();
  let month = date.getMonth();
  // Começa no mês do calendário e anda para frente ou para trás até achar o período que contém a data.
  for (let i = 0; i < 3; i++) {
    const { start, end } = getPayrollPeriod(year, month);
    if (dateString > end) month += 1;
    else if (dateString < start) month -= 1;
    else break;
    const d = new Date(year, month, 1);
    year = d.getFullYear();
    month = d.getMonth();
  }
  return { year, month };
}

/**
 * Confere um fechamento específico antes de salvar: ele precisa ficar depois do fechamento
 * do mês anterior e antes do fechamento do mês seguinte, senão algum período ficaria invertido.
 * Devolve a mensagem do problema, ou null se estiver tudo certo.
 */
export function checkClosingOverride(year: number, month: number, closingDate: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(closingDate)) return 'Informe a data de fechamento.';
  const before = getPayrollClosingDate(year, month - 1);
  const after = getPayrollClosingDate(year, month + 1);
  if (closingDate <= before) return `O fechamento precisa ser depois do fechamento do mês anterior (${before.split('-').reverse().join('/')}).`;
  if (closingDate >= after) return `O fechamento precisa ser antes do fechamento do mês seguinte (${after.split('-').reverse().join('/')}).`;
  return null;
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

