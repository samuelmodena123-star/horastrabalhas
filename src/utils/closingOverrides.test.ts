import { afterEach, describe, expect, it } from 'vitest';
import {
  checkClosingOverride, getPayrollPeriod, getPayrollPeriodForDate, setPayrollClosingDay, setPayrollClosingOverrides, MONTH_END_CLOSING,
} from './timeUtils';

afterEach(() => { setPayrollClosingOverrides({}); setPayrollClosingDay(20); });

describe('fechamento de um mês específico', () => {
  it('muda o fim do mês e o começo do seguinte, sem buraco', () => {
    setPayrollClosingDay(MONTH_END_CLOSING);
    setPayrollClosingOverrides({ '2026-11': '2026-11-25' });
    expect(getPayrollPeriod(2026, 10)).toEqual({ start: '2026-11-01', end: '2026-11-25' });
    expect(getPayrollPeriod(2026, 11)).toEqual({ start: '2026-11-26', end: '2026-12-31' });
    expect(getPayrollPeriod(2026, 9)).toEqual({ start: '2026-10-01', end: '2026-10-31' });
  });

  it('acha o período certo de cada data', () => {
    setPayrollClosingDay(25);
    setPayrollClosingOverrides({ '2026-11': '2026-11-20' });
    expect(getPayrollPeriodForDate('2026-11-20')).toEqual({ year: 2026, month: 10 });
    expect(getPayrollPeriodForDate('2026-11-21')).toEqual({ year: 2026, month: 11 });
    expect(getPayrollPeriodForDate('2026-10-26')).toEqual({ year: 2026, month: 10 });
    expect(getPayrollPeriodForDate('2026-12-26')).toEqual({ year: 2027, month: 0 });
  });

  it('fechamento no começo do mês seguinte também funciona', () => {
    setPayrollClosingDay(MONTH_END_CLOSING);
    setPayrollClosingOverrides({ '2026-11': '2026-12-03' });
    expect(getPayrollPeriodForDate('2026-12-02')).toEqual({ year: 2026, month: 10 });
    expect(getPayrollPeriod(2026, 11)).toEqual({ start: '2026-12-04', end: '2026-12-31' });
  });

  it('recusa fechamento que inverteria um período', () => {
    setPayrollClosingDay(25);
    expect(checkClosingOverride(2026, 10, '2026-11-20')).toBeNull();
    expect(checkClosingOverride(2026, 10, '2026-10-25')).toMatch('mês anterior (25/10/2026)');
    expect(checkClosingOverride(2026, 10, '2026-12-26')).toMatch('mês seguinte (25/12/2026)');
    expect(checkClosingOverride(2026, 10, '')).toBe('Informe a data de fechamento.');
  });
});
