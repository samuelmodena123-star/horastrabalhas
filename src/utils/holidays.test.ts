import { describe, expect, it } from 'vitest';
import { countHolidayAndMedicalDays } from './holidays';

describe('countHolidayAndMedicalDays', () => {
  it('soma feriado automático da escala e lançamentos à mão, sem repetir o dia', () => {
    const records = [
      { date: '2099-12-01', dayType: 'work' },
      { date: '2099-12-02', dayType: 'medical' },
      { date: '2099-12-25', dayType: 'holiday_work' }, // plantão no feriado: mesmo dia do automático
    ];
    expect(countHolidayAndMedicalDays(records, ['2099-12-25', '2099-12-08'])).toBe(3);
  });

  it('sem feriados automáticos, conta como antes', () => {
    expect(countHolidayAndMedicalDays([{ date: '2099-01-01', dayType: 'holiday' }])).toBe(1);
    expect(countHolidayAndMedicalDays([])).toBe(0);
  });
});
