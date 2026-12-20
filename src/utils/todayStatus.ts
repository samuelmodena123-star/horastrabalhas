import type { TimeRecord } from '@/types/timeRecord';
import type { DaySchedule } from './schedule';
import { STANDARD_ENTRY } from './schedule';

export type TodayStatus =
  | 'antes_do_inicio' | 'ausencia' | 'folga' | 'aguardando' | 'atrasado' | 'sem_entrada'
  | 'trabalhando' | 'intervalo' | 'encerrou';

export const TODAY_LABELS: Record<TodayStatus, string> = {
  antes_do_inicio: 'Antes do início',
  ausencia: 'Ausência justificada',
  folga: 'Folga',
  aguardando: 'Aguardando entrada',
  atrasado: 'Atrasado',
  sem_entrada: 'Sem entrada',
  trabalhando: 'Trabalhando',
  intervalo: 'Intervalo',
  encerrou: 'Encerrou o dia',
};

const toMin = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};

/**
 * Situação de um colaborador agora, pelo ponto de hoje e pela escala.
 * - Atrasado: passou a tolerância da entrada prevista e não bateu.
 * - Sem entrada: já passou do horário de saída previsto e nada foi registrado.
 */
export function todayStatus(day: DaySchedule | undefined, record: TimeRecord | undefined, now: string, tolerance = 10): TodayStatus {
  if (day?.source === 'antes_do_inicio') return 'antes_do_inicio';
  if (record && ['medical', 'vacation', 'holiday', 'compensation'].includes(record.dayType)) return 'ausencia';
  const works = day ? day.works : true;
  if (!record?.entry1) {
    if (!works) return 'folga';
    const entry = day?.entry1 || STANDARD_ENTRY;
    const end = (day?.punches === 2 ? day.exit1 : day?.exit2) || null;
    if (end && toMin(now) >= toMin(end)) return 'sem_entrada';
    return toMin(now) > toMin(entry) + tolerance ? 'atrasado' : 'aguardando';
  }
  const punches = day?.punches ?? 4;
  if (punches === 2) return record.exit1 ? 'encerrou' : 'trabalhando';
  if (record.exit2) return 'encerrou';
  if (record.exit1 && !record.entry2) return 'intervalo';
  return 'trabalhando';
}
