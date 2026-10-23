import { describe, it, expect, afterEach } from 'vitest';
import { setWorkSchedule, getExpectedMinutesForDay } from './timeUtils';

afterEach(() => setWorkSchedule(2640, 240));

describe('escala semanal configurável', () => {
  it('44h com 4h no sábado = 8h por dia útil', () => {
    setWorkSchedule(2640, 240);
    expect(getExpectedMinutesForDay('work')).toBe(480);
    expect(getExpectedMinutesForDay('saturday')).toBe(240);
  });
  it('40h sem sábado = 8h por dia útil e sábado livre', () => {
    setWorkSchedule(2400, 0);
    expect(getExpectedMinutesForDay('work')).toBe(480);
    expect(getExpectedMinutesForDay('saturday')).toBe(0);
  });
  it('compensação de sábado distribui a semana inteira nos dias úteis', () => {
    setWorkSchedule(2640, 240);
    expect(getExpectedMinutesForDay('work', true)).toBe(528);
  });
});
