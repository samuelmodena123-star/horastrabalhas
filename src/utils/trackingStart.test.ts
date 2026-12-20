import { describe, expect, it } from 'vitest';
import { buildMirrorRows, mirrorTotals, mirrorRowToCells } from './mirrorUtils';
import { calculatePayrollHours } from './payrollHours';
import type { DaySchedule, ScheduleLookup } from './schedule';
import type { TimeRecord } from '@/types/timeRecord';

// Conta criada na quarta 08/07/2026: segunda e terça ficam "antes do início".
const day = (date: string, source: DaySchedule['source'], expectedMinutes: number): DaySchedule => ({
  userId: 'u', date, works: expectedMinutes > 0, entry1: null, exit1: null, entry2: null, exit2: null,
  expectedMinutes, punches: 4, source,
});
const days: Record<string, DaySchedule> = {
  '2026-07-06': day('2026-07-06', 'antes_do_inicio', 0),
  '2026-07-07': day('2026-07-07', 'antes_do_inicio', 0),
  '2026-07-08': day('2026-07-08', 'regra_geral', 480),
  '2026-07-09': day('2026-07-09', 'regra_geral', 480),
};
const schedule: ScheduleLookup = date => days[date];
const record = (date: string, totalMinutes: number): TimeRecord => ({
  id: date, date, dayType: 'work', entry1: '08:00', exit1: '12:00', entry2: '13:00', exit2: '17:00', totalMinutes,
} as TimeRecord);

describe('início da contagem', () => {
  it('não cobra jornada nem soma horas antes da criação da conta', () => {
    // Um registro antigo (07/07) não vira hora extra; 08/07 cumpriu 8h; 09/07 ficou sem registro.
    const rows = buildMirrorRows([record('2026-07-07', 480), record('2026-07-08', 480)], '2026-07-06', '2026-07-09', '2026-07-09', false, schedule);
    expect(rows.map(r => r.beforeStart)).toEqual([true, true, false, false]);
    expect(mirrorTotals(rows)).toEqual({ worked: 480, expected: 960, balance: -480 });
    expect(mirrorRowToCells(rows[0])[1]).toBe('Antes do início');
  });

  it('deixa os dias anteriores fora das horas normais e extras', () => {
    const hours = calculatePayrollHours([record('2026-07-07', 600), record('2026-07-08', 540)], '2026-07-06', '2026-07-09', '2026-07-09', false, schedule);
    expect(hours.normal).toBe(480);
    expect(hours.overtime).toBe(60);
  });
});
