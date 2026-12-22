import { getDayOfWeek, getExpectedMinutesForDay, parseTime } from './timeUtils';

/** Jornada prevista de um colaborador numa data, como a função schedule_days do banco devolve. */
export interface DaySchedule {
  userId: string;
  date: string;
  works: boolean;
  entry1: string | null;
  exit1: string | null;
  entry2: string | null;
  exit2: string | null;
  expectedMinutes: number;
  /** Quantas batidas o dia tem: 2 (sem almoço) ou 4. */
  punches: 2 | 4;
  /**
   * De onde veio: ajuste do dia, escala da semana, escala padrão, regra antiga (sem escala)
   * ou "antes do início da contagem" (dia anterior à criação da conta: não conta horas).
   * "feriado": seria dia de trabalho, mas é feriado ligado (0030); os horários da escala continuam
   * na linha só para o cálculo do repouso remunerado.
   */
  source: 'ajuste' | 'semana' | 'padrao' | 'regra_geral' | 'antes_do_inicio' | 'feriado';
}

/**
 * Pergunta "qual a escala nesta data?" para um colaborador.
 * Os cálculos recebem essa função em vez da lista, para não depender de como ela foi buscada.
 */
export type ScheduleLookup = (date: string) => DaySchedule | undefined;

/** Horário de entrada usado quando não há escala (regra antiga). */
export const STANDARD_ENTRY = '08:00';

/**
 * Minutos esperados numa data. Com escala, vem do banco (já resolvida).
 * Sem escala, segue a regra antiga: segunda a sexta + sábado curto, domingo livre.
 */
export function expectedMinutesOn(date: string, compensation = false, schedule?: ScheduleLookup): number {
  const day = schedule?.(date);
  if (day) return day.expectedMinutes;
  const weekday = getDayOfWeek(date);
  if (weekday === 0) return 0;
  return getExpectedMinutesForDay(weekday === 6 ? 'saturday' : 'work', compensation, date);
}

/**
 * Jornada "de costume" da data, ignorando o feriado: num feriado o banco devolve 0 esperado,
 * mas o repouso remunerado do feriado (e o DSR da semana) usa a jornada que o dia teria.
 * Com escala, vem dos horários do dia; sem escala (regra geral), da jornada geral da data.
 */
export function regularMinutesOn(date: string, compensation = false, schedule?: ScheduleLookup): number {
  const day = schedule?.(date);
  if (day?.source !== 'feriado') return expectedMinutesOn(date, compensation, schedule);
  if (day.entry1) return scheduledDayMinutes({ ...day, works: true });
  const weekday = getDayOfWeek(date);
  if (weekday === 0) return 0;
  return getExpectedMinutesForDay(weekday === 6 ? 'saturday' : 'work', compensation, date);
}

/** Entrada prevista para medir atraso. Na regra antiga é sempre 08:00. */
export function scheduledEntry(date: string, schedule?: ScheduleLookup): string {
  return schedule?.(date)?.entry1 || STANDARD_ENTRY;
}

/**
 * Quantas batidas o colaborador registra na data.
 * Com escala, vem do modelo do dia. Sem escala, 4 batidas em todos os dias, sábado
 * inclusive (escala 5x2): entrada, saída para o intervalo, volta e saída.
 */
export function punchesOn(date: string, schedule?: ScheduleLookup): 2 | 4 {
  const day = schedule?.(date);
  if (day) return day.punches;
  return 4;
}

/** Folga pela escala: o colaborador não precisa registrar ponto. */
export function isScheduledDayOff(date: string, schedule?: ScheduleLookup): boolean {
  const day = schedule?.(date);
  if (day) return !day.works;
  return getDayOfWeek(date) === 0;
}

/** Converte as linhas da função do banco (snake_case) para o formato do app. */
export function toDaySchedule(row: {
  user_id: string; date: string; works: boolean;
  entry1: string | null; exit1: string | null; entry2: string | null; exit2: string | null;
  expected_minutes: number; punches: number; source: string;
}): DaySchedule {
  return {
    userId: row.user_id,
    date: row.date,
    works: row.works,
    entry1: row.entry1, exit1: row.exit1, entry2: row.entry2, exit2: row.exit2,
    expectedMinutes: row.expected_minutes,
    punches: row.punches === 2 ? 2 : 4,
    source: (['ajuste', 'semana', 'padrao', 'regra_geral', 'antes_do_inicio', 'feriado'] as const).find(s => s === row.source) ?? 'regra_geral',
  };
}

/** Monta uma ScheduleLookup por colaborador a partir da lista devolvida pelo banco. */
export function buildScheduleLookups(days: DaySchedule[]): (userId: string) => ScheduleLookup | undefined {
  const byUser = new Map<string, Map<string, DaySchedule>>();
  for (const day of days) {
    if (!byUser.has(day.userId)) byUser.set(day.userId, new Map());
    byUser.get(day.userId)!.set(day.date, day);
  }
  return userId => {
    const map = byUser.get(userId);
    return map ? (date: string) => map.get(date) : undefined;
  };
}

/** Jornada prevista de um dia de modelo, em minutos (mesma conta do banco). */
export function scheduledDayMinutes(day: { works: boolean; entry1?: string | null; exit1?: string | null; entry2?: string | null; exit2?: string | null }): number {
  if (!day.works || !day.entry1 || !day.exit1) return 0;
  if (!day.entry2 || !day.exit2) return Math.max(0, parseTime(day.exit1) - parseTime(day.entry1));
  return Math.max(0, parseTime(day.exit2) - parseTime(day.entry1) - (parseTime(day.entry2) - parseTime(day.exit1)));
}

const localIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Sábados de um mês (month: 0 = janeiro), para a grade de plantão. */
export function saturdaysOfMonth(year: number, month: number): string[] {
  const list: string[] = [];
  const d = new Date(year, month, 1);
  while (d.getDay() !== 6) d.setDate(d.getDate() + 1);
  while (d.getMonth() === month) {
    list.push(localIso(d));
    d.setDate(d.getDate() + 7);
  }
  return list;
}

/** Segunda-feira da semana da data (a semana vai de segunda a domingo). É a chave de schedule_weeks. */
export function mondayOf(date: string): string {
  const d = new Date(date + 'T00:00:00');
  const weekday = d.getDay();
  d.setDate(d.getDate() + (weekday === 0 ? -6 : 1 - weekday));
  return localIso(d);
}

/**
 * Etiqueta de cada dia. O plantão vale para a semana inteira (segunda a domingo segue o
 * modelo de plantão), mas o que a pessoa precisa enxergar é o sábado de plantão e a folga
 * que ele gera, não "Plantão" em todos os dias da semana.
 */
export function dayLabel(day: { date: string; works: boolean; source: string }): string | undefined {
  if (day.source === 'ajuste') return 'Ajuste do dia';
  if (day.source === 'antes_do_inicio') return 'Antes do início';
  if (day.source === 'feriado') return 'Feriado';
  if (day.source !== 'semana') return undefined;
  const weekday = new Date(day.date + 'T00:00:00').getDay();
  if (weekday === 6 && day.works) return 'Plantão';
  if (weekday !== 0 && !day.works) return 'Folga do plantão';
  return undefined;
}

/** Dia anterior ao início da contagem do colaborador: não cobra jornada nem soma horas. */
export function isBeforeTrackingStart(date: string, schedule?: ScheduleLookup): boolean {
  return schedule?.(date)?.source === 'antes_do_inicio';
}
