import type { TeamDay } from '@/hooks/useTeamSchedule';

/** Soma dias a uma data AAAA-MM-DD (sem fuso: só calendário). */
export function addDays(date: string, days: number): string {
  const d = new Date(date + 'T00:00:00');
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Função escolhida no filtro ('todos' = sem filtro). Sem a 0027 não há função e tudo passa. */
const matchesSector = (d: TeamDay, sector: string) => sector === 'todos' || !d.sector || d.sector === sector;

/**
 * Quem está escalado de verdade num dia. Fica de fora quem só "trabalha" pela regra geral
 * (pessoa sem escala cadastrada): senão todo mundo sem escala apareceria em todo sábado.
 */
export function scheduledOn(days: TeamDay[], date: string, sector: string): TeamDay[] {
  return days.filter(d => d.date === date && d.works && d.source !== 'regra_geral' && matchesSector(d, sector));
}

/** Folgas e trocas (ajustes de um dia) entre duas datas, inclusive, já na ordem de data e nome. */
export function changesBetween(days: TeamDay[], from: string, to: string, sector: string): TeamDay[] {
  return days.filter(d => d.source === 'ajuste' && d.date >= from && d.date <= to && matchesSector(d, sector));
}

/** Pessoas distintas (uma linha por pessoa) com a função, para montar o filtro. */
export function peopleWithSector(days: TeamDay[]): { sector: string }[] {
  const seen = new Map<string, string>();
  for (const d of days) if (d.sector && !seen.has(d.userId)) seen.set(d.userId, d.sector);
  return [...seen.values()].map(sector => ({ sector }));
}
