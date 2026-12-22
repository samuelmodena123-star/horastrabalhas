import { describe, expect, it } from 'vitest';
import { clockParts, handAngles, longDate } from './clock';

describe('relógio', () => {
  it('usa o horário de Porto Velho (UTC−4), seja qual for o fuso do aparelho', () => {
    // 22/12/2026 15:30:45 em UTC = 11:30:45 em Porto Velho.
    expect(clockParts(new Date('2026-12-22T15:30:45Z'))).toEqual({ hours: 11, minutes: 30, seconds: 45 });
  });

  it('meia-noite vira 0 h, não 24', () => {
    expect(clockParts(new Date('2026-12-23T04:00:00Z')).hours).toBe(0);
  });

  it('ponteiros: 3h em ponto deixa o das horas em 90°', () => {
    expect(handAngles({ hours: 15, minutes: 0, seconds: 0 })).toEqual({ hour: 90, minute: 0, second: 0 });
  });

  it('o ponteiro das horas anda com os minutos (11h30 = entre o 11 e o 12)', () => {
    expect(handAngles({ hours: 11, minutes: 30, seconds: 0 }).hour).toBe(345);
  });

  it('data por extenso em português', () => {
    expect(longDate(new Date('2026-12-22T15:00:00Z'))).toBe('terça-feira, 22 de dezembro');
  });
});
