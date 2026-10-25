import { TimeRecord } from '@/types/timeRecord';
import { formatMinutesToTime } from '@/utils/timeUtils';
import { BarChart3, Calendar, Clock, TrendingUp } from 'lucide-react';

interface MonthlySummaryProps {
  records: TimeRecord[];
  totalMinutes: number;
}

export function MonthlySummary({ records, totalMinutes }: MonthlySummaryProps) {
  const workDays = records.filter(r => r.dayType === 'work' || r.dayType === 'saturday' || r.dayType === 'holiday_work').length;
  const holidays = records.filter(r => r.dayType === 'holiday' || r.dayType === 'holiday_work').length;
  const medicalDays = records.filter(r => r.dayType === 'medical').length;
  
  const averageMinutes = workDays > 0 ? Math.round(totalMinutes / workDays) : 0;

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
      <div className="bg-card rounded-xl p-4 shadow-card animate-fade-in">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-primary/10">
            <Clock className="h-5 w-5 text-primary" />
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Total do Período</p>
            <p className="text-xl font-bold text-foreground">
              {formatMinutesToTime(totalMinutes)}
            </p>
          </div>
        </div>
      </div>

      <div className="bg-card rounded-xl p-4 shadow-card animate-fade-in" style={{ animationDelay: '50ms' }}>
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-success/10">
            <Calendar className="h-5 w-5 text-success" />
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Dias Trabalhados</p>
            <p className="text-xl font-bold text-foreground">{workDays}</p>
          </div>
        </div>
      </div>

      <div className="bg-card rounded-xl p-4 shadow-card animate-fade-in" style={{ animationDelay: '100ms' }}>
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-accent/10">
            <BarChart3 className="h-5 w-5 text-accent" />
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Média Diária</p>
            <p className="text-xl font-bold text-foreground">
              {formatMinutesToTime(averageMinutes)}
            </p>
          </div>
        </div>
      </div>

      <div className="bg-card rounded-xl p-4 shadow-card animate-fade-in" style={{ animationDelay: '150ms' }}>
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-warning/10">
            <TrendingUp className="h-5 w-5 text-warning" />
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Feriados/Atestados</p>
            <p className="text-xl font-bold text-foreground">{holidays + medicalDays}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
