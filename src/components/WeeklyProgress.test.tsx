import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { WeeklyProgress } from './WeeklyProgress';
import { setWorkSchedule, setWorkweekHistory } from '@/utils/timeUtils';

afterEach(() => { cleanup(); setWorkSchedule(2640, 240); setWorkweekHistory([]); });

describe('WeeklyProgress · meta da regra geral', () => {
  it('uma jornada cadastrada para o futuro não muda a meta da semana atual', () => {
    // Jornada mais recente: 40h a partir de 16/12/2027; até 15/12/2027 valem 42h sem sábado.
    setWorkSchedule(2400, 0);
    setWorkweekHistory([
      { validUntil: '2026-12-15', weeklyMinutes: 2640, saturdayMinutes: 240 },
      { validUntil: '2027-12-15', weeklyMinutes: 2520, saturdayMinutes: 0 },
    ]);
    render(<WeeklyProgress currentMinutes={0} weekDate="2027-01-04" />);
    expect(screen.getByText('Meta: 42:00 semanais (08:24/dia, sábado livre)')).toBeTruthy();
  });

  it('semana antiga mostra a jornada de 44h com sábado', () => {
    setWorkSchedule(2520, 0);
    setWorkweekHistory([{ validUntil: '2026-12-15', weeklyMinutes: 2640, saturdayMinutes: 240 }]);
    render(<WeeklyProgress currentMinutes={0} weekDate="2026-12-07" />);
    expect(screen.getByText('Meta: 44:00 semanais (08:00/dia + 04:00 sáb)')).toBeTruthy();
  });
});
