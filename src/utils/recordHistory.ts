import { DAY_TYPE_LABELS, DayType } from '@/types/timeRecord';
import { formatMinutesToTime } from './timeUtils';

export interface HistoryEntry {
  id: number;
  action: 'criado' | 'alterado' | 'apagado';
  changedBy: string | null;
  changedAt: string;
  oldValues: Record<string, unknown> | null;
  newValues: Record<string, unknown> | null;
}

const FIELD_LABELS: Record<string, string> = {
  day_type: 'Tipo do dia',
  entry1: 'Entrada 1',
  exit1: 'Saída 1',
  entry2: 'Entrada 2',
  exit2: 'Saída 2',
  total_minutes: 'Total',
  observation: 'Observação',
  justification: 'Justificativa',
};
const ORDER = Object.keys(FIELD_LABELS);

function show(field: string, value: unknown): string {
  if (value === null || value === undefined || value === '') return 'vazio';
  if (field === 'day_type') return DAY_TYPE_LABELS[value as DayType] ?? String(value);
  if (field === 'total_minutes') return formatMinutesToTime(Number(value));
  // Horários vêm do banco como "08:00:00".
  if (/^(entry|exit)\d$/.test(field)) return String(value).slice(0, 5);
  return String(value);
}

/** Linhas legíveis de uma alteração, ex.: "Saída 1: 12:00 → 12:30". */
export function describeChange(entry: HistoryEntry): string[] {
  const before = entry.oldValues ?? {};
  const after = entry.newValues ?? {};
  const fields = ORDER.filter(f => f in before || f in after);
  if (entry.action === 'criado') {
    return fields.filter(f => after[f] !== null && after[f] !== '' && !(f === 'total_minutes' && after[f] === 0))
      .map(f => `${FIELD_LABELS[f]}: ${show(f, after[f])}`);
  }
  if (entry.action === 'apagado') return ['Registro do dia apagado'];
  return fields.map(f => `${FIELD_LABELS[f]}: ${show(f, before[f])} → ${show(f, after[f])}`);
}

/** Quem fez: a própria pessoa, a gestão, ou o sistema (sem usuário logado). */
export function whoChanged(entry: HistoryEntry, ownerId: string): string {
  if (!entry.changedBy) return 'Sistema';
  return entry.changedBy === ownerId ? 'Colaborador' : 'Gestão';
}
