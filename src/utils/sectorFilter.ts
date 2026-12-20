import { MANAGER_SECTOR } from '@/hooks/useEmployees';

/** Filtro da tela de escalas: todos, ou só uma função (analista, assistente, gestão). */
export type SectorFilter = 'todos' | string;

export const SECTOR_FILTER_LABELS: Record<string, string> = {
  todos: 'Todos',
  analista_fiscal: 'Analistas',
  assistente_administrativo: 'Assistentes',
  [MANAGER_SECTOR]: 'Gestão',
};

export function filterBySector<T extends { sector: string }>(people: T[], filter: SectorFilter): T[] {
  return filter === 'todos' ? people : people.filter(p => p.sector === filter);
}

/** Opções do filtro com a quantidade de cada função; funções sem ninguém não aparecem. */
export function sectorFilterOptions(people: { sector: string }[]): { value: SectorFilter; label: string; count: number }[] {
  const options = Object.keys(SECTOR_FILTER_LABELS).map(value => ({
    value, label: SECTOR_FILTER_LABELS[value], count: filterBySector(people, value).length,
  }));
  return options.filter(o => o.value === 'todos' || o.count > 0);
}

/**
 * Quem muda ao marcar ou desmarcar o plantão de um sábado para todo o grupo filtrado.
 * - Marcar: só quem está sem escala própria na semana e não trabalha sábado pela escala padrão.
 * - Desmarcar: só quem está no modelo de plantão (semanas com outra escala ficam como estão).
 */
export function bulkShiftTargets(
  people: { user_id: string; worksSaturdayByDefault: boolean; weekScheduleId: string | null }[],
  shiftTemplateId: string,
  mark: boolean,
): string[] {
  return people
    .filter(p => mark
      ? !p.weekScheduleId && !p.worksSaturdayByDefault
      : p.weekScheduleId === shiftTemplateId)
    .map(p => p.user_id);
}
