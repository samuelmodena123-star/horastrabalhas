import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { getPayrollClosingDay, getPayrollPeriod, getPayrollPeriodForDate, MONTH_END_CLOSING, setPayrollClosingDay } from './timeUtils';

beforeEach(() => setPayrollClosingDay(MONTH_END_CLOSING));
afterEach(() => setPayrollClosingDay(20));

describe('fechamento automático mensal', () => {
  it.each([0, 2, 4, 6, 7, 9, 11])('fecha mês %i no dia 31', month => {
    expect(getPayrollClosingDay(2026, month)).toBe(31);
    expect(getPayrollPeriod(2026, month).end).toBe(`2026-${String(month + 1).padStart(2, '0')}-31`);
  });
  it.each([3, 5, 8, 10])('fecha mês %i no dia 30', month => {
    expect(getPayrollClosingDay(2026, month)).toBe(30);
    expect(getPayrollPeriod(2026, month).start).toBe(`2026-${String(month + 1).padStart(2, '0')}-01`);
  });
  it.each([2026, 2028])('fecha fevereiro de %i no dia 28', year => {
    expect(getPayrollPeriod(year, 1)).toEqual({ start: `${year}-02-01`, end: `${year}-02-28` });
  });
  it('não perde nem duplica 29 de fevereiro quando fevereiro fecha no dia 28', () => {
    expect(getPayrollPeriod(2028, 2)).toEqual({ start: '2028-02-29', end: '2028-03-31' });
    expect(getPayrollPeriodForDate('2028-02-28')).toEqual({ year: 2028, month: 1 });
    expect(getPayrollPeriodForDate('2028-02-29')).toEqual({ year: 2028, month: 2 });
  });
  it('mantém o dia do fechamento no mês certo e passa ao seguinte no dia 1', () => {
    expect(getPayrollPeriodForDate('2026-04-30')).toEqual({ year: 2026, month: 3 });
    expect(getPayrollPeriodForDate('2026-05-01')).toEqual({ year: 2026, month: 4 });
    expect(getPayrollPeriod(2027, 0)).toEqual({ start: '2027-01-01', end: '2027-01-31' });
    expect(getPayrollPeriodForDate('2026-12-31')).toEqual({ year: 2026, month: 11 });
  });
  it('mantém compatibilidade com fechamento fixo salvo anteriormente', () => {
    setPayrollClosingDay(21);
    expect(getPayrollPeriod(2026, 9)).toEqual({ start: '2026-09-22', end: '2026-10-21' });
  });
});