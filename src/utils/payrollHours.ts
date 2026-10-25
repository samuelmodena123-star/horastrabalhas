import { TimeRecord } from '@/types/timeRecord';
import { getDayOfWeek, getExpectedMinutesForDay, getWorkSchedule } from './timeUtils';

/** DSR previsto pela escala: referência semanal / 6; feriados usam a jornada da data.
 * Não calcula valores monetários, reflexos de extras ou descontos legais por faltas.
 */
export function calculatePayrollHours(records: TimeRecord[], start: string, end: string, today: string, compensation = false) {
  let normal = 0;
  let overtime = 0;
  let holiday100 = 0;
  let rest = 0;
  const cursor = new Date(start + 'T00:00:00');
  const last = new Date((today < end ? today : end) + 'T00:00:00');
  while (cursor <= last) {
    const date = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(cursor.getDate()).padStart(2, '0')}`;
    const weekday = getDayOfWeek(date);
    const record = records.find(r => r.date === date);
    const expected = weekday === 0 ? 0 : getExpectedMinutesForDay(weekday === 6 ? 'saturday' : 'work', compensation);
    const holiday = record?.dayType === 'holiday' || record?.dayType === 'holiday_work';
    // Domingo e feriado na mesma data não duplicam o descanso.
    if (weekday === 0) rest += getWorkSchedule().weeklyMinutes / 6;
    else if (holiday) rest += expected;
    const worked = Math.max(0, record?.totalMinutes || 0);
    if (record?.dayType === 'holiday_work') holiday100 += worked;
    else if (record?.dayType === 'work' || record?.dayType === 'saturday') {
      normal += Math.min(worked, expected);
      overtime += Math.max(0, worked - expected);
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  return { normal, overtime, holiday100, rest: Math.round(rest), holidayPayEquivalent: holiday100 * 2 };
}