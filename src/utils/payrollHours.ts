import { TimeRecord } from '@/types/timeRecord';
import { getDayOfWeek } from './timeUtils';
import { expectedMinutesOn, isBeforeTrackingStart, regularMinutesOn, ScheduleLookup } from './schedule';

const isoDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Carga da semana que termina no domingo informado (segunda a sábado anteriores). */
function weekMinutesBefore(sunday: string, compensation: boolean, schedule?: ScheduleLookup): number {
  const day = new Date(sunday + 'T00:00:00');
  let total = 0;
  for (let i = 6; i >= 1; i--) {
    const d = new Date(day);
    d.setDate(day.getDate() - i);
    // Feriado na semana não diminui o DSR: conta a jornada que o dia teria.
    total += regularMinutesOn(isoDate(d), compensation, schedule);
  }
  return total;
}

/**
 * DSR previsto pela escala: carga da semana ÷ 6; feriados usam a jornada da data.
 * O ÷ 6 vale também na semana de 5 dias: é a mesma conta do divisor da hora (42h ÷ 6 × 30 = 210;
 * 44h ÷ 6 × 30 = 220; 40h ÷ 6 × 30 = 200). Com 42h, o DSR é de 7h; com 44h, 7h20.
 * Sem escala, cada dia da semana usa a jornada da regra geral daquela data.
 * Não calcula valores monetários, reflexos de extras ou descontos legais por faltas.
 * Com `schedule`, a jornada de cada dia vem da escala do colaborador.
 */
export function calculatePayrollHours(records: TimeRecord[], start: string, end: string, today: string, compensation = false, schedule?: ScheduleLookup) {
  let normal = 0;
  let overtime = 0;
  let holiday100 = 0;
  let rest = 0;
  // Hora compensada (como no espelho do RH): jornada de um dia de "Compensação", que sai do banco de horas.
  let compensated = 0;
  const cursor = new Date(start + 'T00:00:00');
  const last = new Date((today < end ? today : end) + 'T00:00:00');
  while (cursor <= last) {
    const date = isoDate(cursor);
    // Antes do início da contagem nada entra: nem horas, nem DSR, nem feriado.
    if (isBeforeTrackingStart(date, schedule)) { cursor.setDate(cursor.getDate() + 1); continue; }
    const weekday = getDayOfWeek(date);
    const record = records.find(r => r.date === date);
    const expected = expectedMinutesOn(date, compensation, schedule);
    // Feriado marcado no ponto ou feriado do calendário (0030), que a escala já trata como folga.
    const holiday = record?.dayType === 'holiday' || record?.dayType === 'holiday_work' || schedule?.(date)?.source === 'feriado';
    // Domingo e feriado na mesma data não duplicam o descanso.
    if (weekday === 0) rest += weekMinutesBefore(date, compensation, schedule) / 6;
    else if (holiday) rest += regularMinutesOn(date, compensation, schedule);
    const worked = Math.max(0, record?.totalMinutes || 0);
    if (record?.dayType === 'compensation') compensated += expected;
    if (record?.dayType === 'holiday_work') holiday100 += worked;
    else if (record?.dayType === 'work' || record?.dayType === 'saturday') {
      normal += Math.min(worked, expected);
      overtime += Math.max(0, worked - expected);
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  return { normal, overtime, holiday100, compensated, rest: Math.round(rest), holidayPayEquivalent: holiday100 * 2 };
}