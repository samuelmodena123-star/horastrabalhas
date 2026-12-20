import { describe, expect, it } from 'vitest';
import { earnsPoints, sumApprovedPoints } from './taskPoints';

describe('pontos de tarefa', () => {
  it('só a tarefa aprovada vale pontos', () => {
    expect(earnsPoints('aprovada')).toBe(true);
    expect(earnsPoints('concluida')).toBe(false);
    expect(earnsPoints('em_andamento')).toBe(false);
  });
  it('soma apenas os pontos das aprovadas', () => {
    expect(sumApprovedPoints([
      { status: 'aprovada', points: 10 },
      { status: 'concluida', points: 50 },
      { status: 'aprovada', points: null },
      { status: 'aprovada', points: 5 },
    ])).toBe(15);
  });
});
