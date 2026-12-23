import { TimeRecord, DAY_TYPE_LABELS, DAY_TYPE_COLORS } from '@/types/timeRecord';
import { formatShortDate, formatMinutesToTime, getDayOfWeek } from '@/utils/timeUtils';
import { cn } from '@/lib/utils';
import { Clock, ChevronRight } from 'lucide-react';

interface RecordsListProps {
  records: TimeRecord[];
  onSelectDate: (date: string) => void;
  selectedDate: string;
}

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export function RecordsList({ records, onSelectDate, selectedDate }: RecordsListProps) {
  if (records.length === 0) {
    return (
      <div className="text-center py-12">
        <Clock className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
        <p className="text-muted-foreground">Nenhum registro encontrado.</p>
        <p className="text-sm text-muted-foreground/70">Selecione uma data para adicionar.</p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {records.map((record, index) => (
        <button
          key={record.id}
          onClick={() => onSelectDate(record.date)}
          className={cn(
            "w-full p-4 lg:py-2.5 rounded-lg border transition-all duration-200 text-left",
            "hover:shadow-card-hover hover:border-primary/30",
            selectedDate === record.date 
              ? "border-primary bg-primary/5 shadow-card" 
              : "border-border bg-card",
            "animate-slide-in"
          )}
          style={{ animationDelay: `${index * 50}ms` }}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="text-center min-w-[50px]">
                <div className="text-xs text-muted-foreground uppercase font-medium">
                  {WEEKDAYS[getDayOfWeek(record.date)]}
                </div>
                <div className="text-lg lg:text-base font-bold text-foreground">
                  {formatShortDate(record.date)}
                </div>
              </div>

              <div className="h-10 w-px bg-border" />

              <div>
                <span className={cn(
                  "inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium",
                  DAY_TYPE_COLORS[record.dayType]
                )}>
                  {DAY_TYPE_LABELS[record.dayType]}
                </span>
                
                {record.totalMinutes > 0 && (
                  <div className="mt-1 text-sm text-muted-foreground">
                    {record.entry1 && record.exit1 && (
                      <span>{record.entry1} - {record.exit1}</span>
                    )}
                    {record.entry2 && record.exit2 && (
                      <span className="ml-2">| {record.entry2} - {record.exit2}</span>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-3">
              {record.totalMinutes > 0 && (
                <div className="text-right">
                  <div className="num text-lg font-semibold text-foreground">
                    {formatMinutesToTime(record.totalMinutes)}
                  </div>
                </div>
              )}
              <ChevronRight className="h-5 w-5 text-muted-foreground" />
            </div>
          </div>

          {record.observation && (
            <div className="mt-3 pt-3 border-t border-border">
              <p className="text-sm text-muted-foreground italic">
                "{record.observation}"
              </p>
            </div>
          )}
        </button>
      ))}
    </div>
  );
}
