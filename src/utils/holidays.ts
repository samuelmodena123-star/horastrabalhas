/** Feriado como o banco guarda (tabela holidays, migração 0030). */
export interface Holiday {
  date: string;
  name: string;
  /** nacional | estadual (Rondônia) | municipal (Porto Velho) | facultativo | extra (acrescentado pela gestão) */
  scope: string;
  active: boolean;
}

export const SCOPE_LABELS: Record<string, string> = {
  nacional: 'Nacional',
  estadual: 'Rondônia',
  municipal: 'Porto Velho',
  facultativo: 'Ponto facultativo',
  extra: 'Acrescentado',
};

/** Só os ligados, por data: é o que vira folga na escala. */
export function activeByDate(list: Holiday[]): Map<string, Holiday> {
  return new Map(list.filter(h => h.active).map(h => [h.date, h]));
}

/** Os ligados de um período, em ordem: para "próximos feriados". */
export function holidaysBetween(list: Holiday[], from: string, to: string): Holiday[] {
  return list.filter(h => h.active && h.date >= from && h.date <= to).sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Dias de "feriados e atestados" de um período, sem contar o mesmo dia duas vezes.
 * Soma os dias lançados à mão (feriado, feriado trabalhado, atestado) e os feriados
 * automáticos da escala (`holidayDates`: dias que seriam de trabalho mas caem em feriado).
 */
export function countHolidayAndMedicalDays(
  records: { date: string; dayType: string }[],
  holidayDates: string[] = [],
): number {
  const days = new Set(holidayDates);
  for (const r of records) {
    if (r.dayType === 'holiday' || r.dayType === 'holiday_work' || r.dayType === 'medical') days.add(r.date);
  }
  return days.size;
}
