import { DayType, DAY_TYPE_LABELS } from '@/types/timeRecord';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Briefcase, Sun, Heart, Stethoscope, Palmtree, Repeat } from 'lucide-react';

interface DayTypeSelectorProps {
  value: DayType;
  onChange: (value: DayType) => void;
  isSaturday?: boolean;
  disabled?: boolean;
  /** Colaborador vê só o tipo do dia; os demais são lançados pelo administrador. */
  readOnly?: boolean;
}

const DAY_TYPE_ICONS: Record<DayType, React.ReactNode> = {
  work: <Briefcase className="h-4 w-4" />,
  saturday: <Sun className="h-4 w-4" />,
  holiday: <Heart className="h-4 w-4" />,
  holiday_work: <Briefcase className="h-4 w-4" />,
  medical: <Stethoscope className="h-4 w-4" />,
  vacation: <Palmtree className="h-4 w-4" />,
  compensation: <Repeat className="h-4 w-4" />,
};

const DAY_TYPE_STYLES: Record<DayType, string> = {
  work: 'border-primary bg-primary text-primary-foreground',
  saturday: 'border-warning bg-warning text-warning-foreground',
  holiday: 'border-accent bg-accent text-accent-foreground',
  holiday_work: 'border-warning bg-warning text-warning-foreground',
  medical: 'border-destructive bg-destructive text-destructive-foreground',
  vacation: 'border-success bg-success text-success-foreground',
  compensation: 'border-secondary-foreground bg-secondary text-secondary-foreground',
};

const DAY_TYPE_INACTIVE: Record<DayType, string> = {
  work: 'border-primary/30 text-primary hover:bg-primary/10',
  saturday: 'border-warning/30 text-warning hover:bg-warning/10',
  holiday: 'border-accent/30 text-accent hover:bg-accent/10',
  holiday_work: 'border-warning/30 text-warning hover:bg-warning/10',
  medical: 'border-destructive/30 text-destructive hover:bg-destructive/10',
  vacation: 'border-success/30 text-success hover:bg-success/10',
  compensation: 'border-border text-foreground hover:bg-secondary',
};

export function DayTypeSelector({ value, onChange, isSaturday, disabled, readOnly }: DayTypeSelectorProps) {
  const dayTypes: DayType[] = readOnly
    ? [value]
    : isSaturday
    ? ['saturday', 'holiday', 'holiday_work', 'medical', 'compensation']
    : ['work', 'holiday', 'holiday_work', 'medical', 'vacation', 'compensation'];

  return (
    <div className="flex flex-wrap gap-2">
      {dayTypes.map((type) => (
        <Button variant="outline"
          key={type}
          type="button"
          onClick={() => !disabled && onChange(type)}
          disabled={disabled}
          className={cn(
            'inline-flex items-center gap-2 px-4 py-2 rounded-lg border-2 text-sm font-medium transition-all duration-200',
            value === type 
              ? DAY_TYPE_STYLES[type]
              : DAY_TYPE_INACTIVE[type]
          )}
        >
          {DAY_TYPE_ICONS[type]}
          {DAY_TYPE_LABELS[type]}
        </Button>
      ))}
    </div>
  );
}
