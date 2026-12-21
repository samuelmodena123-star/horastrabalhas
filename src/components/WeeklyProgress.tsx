import { Progress } from '@/components/ui/progress';
import { formatMinutesToTime, getWorkScheduleOn, getExpectedMinutesForDay, getTodayDate } from '@/utils/timeUtils';
import { Clock, TrendingUp, TrendingDown, CheckCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

interface WeeklyProgressProps {
  currentMinutes: number;
  targetMinutes?: number;
  /** A meta veio da escala do colaborador (e não da regra geral). */
  fromSchedule?: boolean;
  /** Um dia da semana mostrada (AAAA-MM-DD): a meta usa a jornada que valia nela. Padrão: hoje. */
  weekDate?: string;
}

export function WeeklyProgress({ currentMinutes, targetMinutes, fromSchedule = false, weekDate = getTodayDate() }: WeeklyProgressProps) {
  // Jornada da regra geral que vale na semana mostrada (não a mais recente cadastrada).
  const rule = getWorkScheduleOn(weekDate);
  const { saturdayMinutes } = rule;
  const target = targetMinutes ?? rule.weeklyMinutes;
  const percentage = Math.min(100, (currentMinutes / target) * 100);
  const remaining = target - currentMinutes;
  const isComplete = currentMinutes >= target;
  const isOvertime = currentMinutes > target;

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
            <p className="text-sm text-muted-foreground">
              {fromSchedule
                ? <>Meta: {formatMinutesToTime(target)} nesta semana, pela sua escala</>
                : <>Meta: {formatMinutesToTime(target)} semanais ({formatMinutesToTime(getExpectedMinutesForDay('work', false, weekDate))}/dia{saturdayMinutes > 0 ? ` + ${formatMinutesToTime(saturdayMinutes)} sáb` : ', sábado livre'})</>}
            </p>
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
          <span className="num font-semibold text-foreground">
            {formatMinutesToTime(currentMinutes)}
          </span>
          <span className="num text-muted-foreground">
            {formatMinutesToTime(target)}
          </span>
        </div>
      </div>

      {isOvertime && (
        <div className="mt-4 p-3 bg-warning/10 rounded-lg">
          <p className="text-sm text-warning font-medium">
            Hora extra: {formatMinutesToTime(currentMinutes - target)}
          </p>
        </div>
      )}
    </div>
  );
}
