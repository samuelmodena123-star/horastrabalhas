/** Dias corridos entre duas datas AAAA-MM-DD, contando as duas pontas (0 se o período é inválido). */
export function calendarDays(start: string, end: string): number {
  if (!start || !end || end < start) return 0;
  const ms = new Date(end + 'T00:00:00').getTime() - new Date(start + 'T00:00:00').getTime();
  return Math.round(ms / 86_400_000) + 1;
}
