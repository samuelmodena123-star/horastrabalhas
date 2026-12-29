/** Aniversário mostrado como "dia 03/01" (sem ano: a idade não aparece). */
export function birthdayLabel(isoDate: string): string {
  const [, m, d] = isoDate.split('-');
  return `${d}/${m}`;
}

/** Dias entre hoje e o aniversário (0 = hoje). As duas datas no formato AAAA-MM-DD. */
export function daysUntil(today: string, isoDate: string): number {
  return Math.round((Date.parse(isoDate + 'T00:00:00Z') - Date.parse(today + 'T00:00:00Z')) / 86_400_000);
}

/** "hoje", "amanhã", "em 5 dias". */
export function whenLabel(days: number): string {
  if (days <= 0) return 'hoje';
  if (days === 1) return 'amanhã';
  return `em ${days} dias`;
}

/** Data válida de nascimento: entre 1900 e hoje. */
export function isValidBirthDate(value: string, today: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && value >= '1900-01-01' && value <= today && !Number.isNaN(Date.parse(value));
}
