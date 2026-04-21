import { Progress } from '@/components/ui/progress';
import { formatMinutesToTime } from '@/utils/timeUtils';
import { Clock, TrendingUp, TrendingDown, CheckCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

interface WeeklyProgressProps {
  currentMinutes: number;
  targetMinutes?: number;
}

const WEEKLY_TARGET = 44 * 60; // 44 horas em minutos

export function WeeklyProgress({ currentMinutes, targetMinutes = WEEKLY_TARGET }: WeeklyProgressProps) {
  const percentage = Math.min(100, (currentMinutes / targetMinutes) * 100);
  const remaining = targetMinutes - currentMinutes;
  const isComplete = currentMinutes >= targetMinutes;
  const isOvertime = currentMinutes > targetMinutes;

  return (
    <div className="bg-card rounded-xl p-6 shadow-card animate-fade-in">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className={cn(
            "p-2 rounded-lg",
            isComplete ? "bg-success/10" : "bg-primary/10"
          )}>
            <Clock className={cn(
              "h-5 w-5",
              isComplete ? "text-success" : "text-primary"
            )} />
          </div>
          <div>
            <h3 className="font-semibold text-foreground">Jornada Semanal</h3>
            <p className="text-sm text-muted-foreground">Meta: 44h semanais (8h/dia + 4h sáb)</p>
          </div>
        </div>
        {isComplete ? (
          <div className="flex items-center gap-2 text-success">
            <CheckCircle className="h-5 w-5" />
            <span className="font-medium">Completa</span>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-muted-foreground">
            {remaining > 0 ? (
              <TrendingUp className="h-5 w-5" />
            ) : (
              <TrendingDown className="h-5 w-5" />
            )}
            <span className="font-medium">
              {remaining > 0 ? `Faltam ${formatMinutesToTime(remaining)}` : 'Em dia'}
            </span>
          </div>
        )}
      </div>

      <div className="space-y-3">
        <Progress 
          value={percentage} 
          className={cn(
            "h-3",
            isOvertime && "[&>div]:bg-warning"
          )}
        />
        
        <div className="flex justify-between text-sm">
          <span className="font-semibold text-foreground">
            {formatMinutesToTime(currentMinutes)}
          </span>
          <span className="text-muted-foreground">
            {formatMinutesToTime(targetMinutes)}
          </span>
        </div>
      </div>

      {isOvertime && (
        <div className="mt-4 p-3 bg-warning/10 rounded-lg">
          <p className="text-sm text-warning font-medium">
            ⚠️ Hora extra: {formatMinutesToTime(currentMinutes - targetMinutes)}
          </p>
        </div>
      )}
    </div>
  );
}
