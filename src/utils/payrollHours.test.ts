import { afterEach, describe, expect, it } from 'vitest';
import { calculatePayrollHours } from './payrollHours';
import { calculateWorkedMinutes, setWorkSchedule, setWorkweekHistory } from './timeUtils';
import { TimeRecord } from '@/types/timeRecord';

afterEach(() => { setWorkSchedule(2640, 240); setWorkweekHistory([]); });
const record = (date: string, dayType: TimeRecord['dayType'], totalMinutes: number): TimeRecord => ({ id: date, date, dayType, totalMinutes });
describe('horas por categoria', () => {
  it('separa 8h normais e 1h extra num dia de 9h', () => {
    expect(calculatePayrollHours([record('2026-10-19', 'work', 540)], '2026-10-19', '2026-10-19', '2026-10-19')).toMatchObject({ normal: 480, overtime: 60 });
  });
  it('prevê DSR de 7h20 no domingo para escala de 44h', () => {
    expect(calculatePayrollHours([], '2026-10-25', '2026-10-25', '2026-10-25').rest).toBe(440);
  });
  it('feriado escalado tem adicional de 100% sem dobrar horas reais', () => {
    expect(calculatePayrollHours([record('2026-10-19', 'holiday_work', 480)], '2026-10-19', '2026-10-19', '2026-10-19')).toEqual({ normal: 0, overtime: 0, holiday100: 480, compensated: 0, rest: 480, holidayPayEquivalent: 960 });
  });
  it('conta os horários em feriado trabalhado com intervalo mínimo de 1h', () => {
    expect(calculateWorkedMinutes({ dayType: 'holiday_work', entry1: '08:00', exit1: '12:00', entry2: '13:00', exit2: '18:00' })).toBe(540);
  });
  it('sábado compensado não tem jornada normal e DSR segue a carga semanal', () => {
    expect(calculatePayrollHours([record('2026-10-24', 'saturday', 120)], '2026-10-24', '2026-10-25', '2026-10-25', true)).toMatchObject({ normal: 0, overtime: 120, rest: 440 });
  });
  it('domingo feriado não duplica DSR e dias futuros não são apurados', () => {
    expect(calculatePayrollHours([record('2026-10-25', 'holiday_work', 120), record('2026-10-26', 'work', 480)], '2026-10-25', '2026-10-26', '2026-10-25')).toMatchObject({ rest: 440, normal: 0, holiday100: 120 });
  });
  it('com 42h de segunda a sexta, o DSR é de 7h (divisor 210)', () => {
    setWorkSchedule(2520, 0);
    expect(calculatePayrollHours([], '2026-12-27', '2026-12-27', '2026-12-27').rest).toBe(420);
  });
  it('cada semana usa a jornada da data: 44h antes de 16/12/2026, 42h depois', () => {
    setWorkSchedule(2520, 0);
    setWorkweekHistory([{ validUntil: '2026-12-15', weeklyMinutes: 2640, saturdayMinutes: 240 }]);
    expect(calculatePayrollHours([], '2026-12-13', '2026-12-13', '2026-12-13').rest).toBe(440);
    expect(calculatePayrollHours([], '2026-12-27', '2026-12-27', '2026-12-27').rest).toBe(420);
  });
});
