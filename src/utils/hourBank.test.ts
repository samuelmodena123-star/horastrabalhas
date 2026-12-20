import { describe, expect, it } from 'vitest';
import { parseBalance, fmtBalance } from './mirrorUtils';
import { calculatePayrollHours } from './payrollHours';
import type { DaySchedule, ScheduleLookup } from './schedule';
import type { TimeRecord } from '@/types/timeRecord';

describe('saldo do banco de horas', () => {
  it('lê o saldo digitado como no espelho do RH', () => {
    expect(parseBalance('-25:29')).toBe(-1529);
    expect(parseBalance('+3:00')).toBe(180);
    expect(parseBalance('12:30')).toBe(750);
    expect(parseBalance('00:00')).toBe(0);
    expect(parseBalance('3:75')).toBeNull();
    expect(parseBalance('abc')).toBeNull();
  });

  it('volta para o texto sem perder horas acima de 24', () => {
    expect(fmtBalance(-1529)).toBe('-25:29');
    expect(parseBalance(fmtBalance(-1529))).toBe(-1529);
  });

  it('conta a jornada do dia de compensação como hora compensada', () => {
    const day: DaySchedule = {
      userId: 'u', date: '2026-07-08', works: true, entry1: null, exit1: null, entry2: null, exit2: null,
      expectedMinutes: 480, punches: 4, source: 'regra_geral',
    };
    const schedule: ScheduleLookup = date => (date === '2026-07-08' ? day : { ...day, date, works: false, expectedMinutes: 0 });
    const rec = { id: '1', date: '2026-07-08', dayType: 'compensation', totalMinutes: 0 } as TimeRecord;
    const hours = calculatePayrollHours([rec], '2026-07-08', '2026-07-08', '2026-07-08', false, schedule);
    expect(hours.compensated).toBe(480);
  });
});
