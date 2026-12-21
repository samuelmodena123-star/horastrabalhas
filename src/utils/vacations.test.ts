import { describe, expect, it } from 'vitest';
import { calendarDays } from './vacations';

describe('calendarDays', () => {
  it('conta as duas pontas', () => {
    expect(calendarDays('2027-01-04', '2027-01-17')).toBe(14);
    expect(calendarDays('2027-01-04', '2027-01-04')).toBe(1);
  });
  it('atravessa mês e ano', () => expect(calendarDays('2026-12-21', '2027-01-19')).toBe(30));
  it('período inválido ou incompleto dá 0', () => {
    expect(calendarDays('2027-01-10', '2027-01-04')).toBe(0);
    expect(calendarDays('', '2027-01-04')).toBe(0);
  });
});
