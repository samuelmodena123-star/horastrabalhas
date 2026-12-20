import { describe, expect, it } from 'vitest';
import { dayLabel } from './schedule';

// Semana de plantão de 21/12 a 27/12/2026 (Opção 2: folga na segunda, terça a sábado).
describe('MySchedule labels', () => {
  it('marks only the Saturday shift and the Monday off of a shift week', () => {
    expect(dayLabel({ date: '2026-12-21', works: false, source: 'semana' })).toBe('Folga do plantão');
    expect(dayLabel({ date: '2026-12-22', works: true, source: 'semana' })).toBeUndefined();
    expect(dayLabel({ date: '2026-12-25', works: true, source: 'semana' })).toBeUndefined();
    expect(dayLabel({ date: '2026-12-26', works: true, source: 'semana' })).toBe('Plantão');
    expect(dayLabel({ date: '2026-12-27', works: false, source: 'semana' })).toBeUndefined();
  });

  it('keeps day adjustments and leaves default and general days unlabeled', () => {
    expect(dayLabel({ date: '2026-12-29', works: true, source: 'ajuste' })).toBe('Ajuste do dia');
    expect(dayLabel({ date: '2026-12-29', works: true, source: 'padrao' })).toBeUndefined();
    expect(dayLabel({ date: '2026-12-29', works: true, source: 'regra_geral' })).toBeUndefined();
  });
});
