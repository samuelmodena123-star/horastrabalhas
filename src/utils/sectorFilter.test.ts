import { describe, expect, it } from 'vitest';
import { bulkShiftTargets, filterBySector, sectorFilterOptions } from './sectorFilter';

const people = [
  { user_id: 'a', sector: 'analista_fiscal' },
  { user_id: 'b', sector: 'assistente_administrativo' },
  { user_id: 'c', sector: 'assistente_administrativo' },
];

describe('filtro por função', () => {
  it('filtra e conta cada função, escondendo as vazias', () => {
    expect(filterBySector(people, 'assistente_administrativo').map(p => p.user_id)).toEqual(['b', 'c']);
    expect(filterBySector(people, 'todos')).toHaveLength(3);
    expect(sectorFilterOptions(people).map(o => `${o.label} ${o.count}`)).toEqual(['Todos 3', 'Analistas 1', 'Assistentes 2']);
  });

  it('plantão em grupo não mexe em quem já tem escala própria ou trabalha sábado', () => {
    const grid = [
      { user_id: 'livre', worksSaturdayByDefault: false, weekScheduleId: null },
      { user_id: 'plantao', worksSaturdayByDefault: false, weekScheduleId: 'op2' },
      { user_id: 'outra', worksSaturdayByDefault: false, weekScheduleId: 'op3' },
      { user_id: 'sabado', worksSaturdayByDefault: true, weekScheduleId: null },
    ];
    expect(bulkShiftTargets(grid, 'op2', true)).toEqual(['livre']);
    expect(bulkShiftTargets(grid, 'op2', false)).toEqual(['plantao']);
  });
});
