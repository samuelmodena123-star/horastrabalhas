export type DayType = 'work' | 'saturday' | 'holiday' | 'holiday_work' | 'medical' | 'vacation' | 'compensation';

export interface TimeRecord {
  id: string;
  date: string;
  dayType: DayType;
  entry1?: string;
  exit1?: string;
  entry2?: string;
  exit2?: string;
  punchRecordedAt?: Partial<Record<'entry1' | 'exit1' | 'entry2' | 'exit2', string>>;
  totalMinutes: number;
  observation?: string;
  justification?: string;
  userId?: string;
}

export interface WeeklySummary {
  weekStart: string;
  weekEnd: string;
  totalMinutes: number;
  targetMinutes: number;
  records: TimeRecord[];
}

export const DAY_TYPE_LABELS: Record<DayType, string> = {
  work: 'Dia Útil',
  saturday: 'Sábado',
  holiday: 'Feriado',
  holiday_work: 'Feriado trabalhado · 100%',
  medical: 'Atestado',
  vacation: 'Férias',
  compensation: 'Compensação',
};

export const DAY_TYPE_COLORS: Record<DayType, string> = {
  work: 'bg-primary/10 text-primary',
  saturday: 'bg-warning/10 text-warning',
  holiday: 'bg-accent/10 text-accent',
  holiday_work: 'bg-warning/10 text-warning',
  medical: 'bg-destructive/10 text-destructive',
  vacation: 'bg-success/10 text-success',
  compensation: 'bg-secondary text-secondary-foreground',
};
