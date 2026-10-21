import { useEffect, useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { TimeRecord } from '@/types/timeRecord';
import { PayrollPeriodSelector } from './PayrollPeriodSelector';
import {
  formatMinutesToTime,
  getPayrollPeriod,
  getPayrollPeriodForDate,
  getTodayDate,
} from '@/utils/timeUtils';
import {
  evaluatePeriod,
  GRADE_COLORS,
  GRADE_LABELS,
  Grade,
  RankingResult,
} from '@/utils/rankingUtils';
import { Trophy, Clock, AlertTriangle, CalendarX, Sparkles } from 'lucide-react';

const sectorLabels: Record<string, string> = {
  assistente_administrativo: 'Assistente Administrativo',
  analista_fiscal: 'Analista Fiscal',
};

interface Employee {
  user_id: string;
  name: string;
  sector: string;
  active?: boolean;
  saturday_compensation?: boolean;
}

interface Row extends Employee {
  result: RankingResult;
  rewardPoints: number;
}

const GRADE_ORDER: Grade[] = ['S', 'A', 'B', 'C', 'D'];

export function RankingPanel({ records }: { records: TimeRecord[] }) {
  const { user } = useAuth();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [rewardPoints, setRewardPoints] = useState<Record<string, number>>({});
  const [period, setPeriod] = useState(() => getPayrollPeriodForDate(getTodayDate()));

  useEffect(() => {
    supabase.from('profiles').select('user_id, name, sector, active, saturday_compensation').then(({ data }) => {
      if (data) setEmployees(data as Employee[]);
    });
    supabase.from('rewards').select('user_id, points').then(({ data }) => {
      if (data) {
        const map: Record<string, number> = {};
        data.forEach((r: any) => { map[r.user_id] = (map[r.user_id] || 0) + (r.points || 0); });
        setRewardPoints(map);
      }
    });
  }, []);

  const { start, end } = getPayrollPeriod(period.year, period.month);
  const today = getTodayDate();

  const rows: Row[] = useMemo(() => {
    return employees
      .filter(e => e.active !== false)
      .map(e => {
        const own = records.filter(r => (r as any).userId === e.user_id);
        return {
          ...e,
          result: evaluatePeriod(own, start, end, today, { saturdayCompensation: e.saturday_compensation }),
          rewardPoints: rewardPoints[e.user_id] || 0,
        };
      })
      .sort((a, b) => b.result.score - a.result.score);
  }, [employees, records, start, end, today, rewardPoints]);

  const mine = rows.find(r => r.user_id === user?.id);

  return (
    <div className="space-y-6">
      <Card className="shadow-card">
        <CardHeader className="pb-4">
          <CardTitle className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-primary/10">
              <Trophy className="h-5 w-5 text-primary" />
            </div>
            <span>Classificação do Período</span>
          </CardTitle>
          <div className="pt-2">
            <PayrollPeriodSelector
              year={period.year}
              month={period.month}
              onChange={(year, month) => setPeriod({ year, month })}
            />
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {mine && (
            <div className={`rounded-xl border p-4 ${GRADE_COLORS[mine.result.grade]}`}>
              <div className="flex items-center justify-between gap-4 flex-wrap">
                <div>
                  <div className="text-xs uppercase tracking-wide opacity-80">Sua classificação</div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-4xl font-black">{mine.result.grade}</span>
                    <span className="text-sm font-medium">{GRADE_LABELS[mine.result.grade]}</span>
                  </div>
                </div>
                <div className="text-right text-sm">
                  <div className="font-semibold">{mine.result.score} / 100</div>
                  <div className="opacity-80">
                    Horas {mine.result.hoursScore} · Pontualidade {mine.result.punctualityScore}
                  </div>
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-3 mt-4 text-foreground">
                <div className="rounded-lg bg-card/70 border p-3">
                  <div className="text-xs text-muted-foreground flex items-center gap-1">
                    <Clock className="h-3 w-3" /> Trabalhado / Esperado
                  </div>
                  <div className="text-sm font-semibold">
                    {formatMinutesToTime(mine.result.workedMinutes)} / {formatMinutesToTime(mine.result.expectedMinutes)}
                  </div>
                </div>
                <div className="rounded-lg bg-card/70 border p-3">
                  <div className="text-xs text-muted-foreground flex items-center gap-1">
                    <CalendarX className="h-3 w-3" /> Dias sem registro
                  </div>
                  <div className="text-sm font-semibold">{mine.result.missingDays}</div>
                </div>
                <div className="rounded-lg bg-card/70 border p-3">
                  <div className="text-xs text-muted-foreground flex items-center gap-1">
                    <AlertTriangle className="h-3 w-3" /> Atrasos
                  </div>
                  <div className="text-sm font-semibold">{mine.result.lateDays}</div>
                </div>
              </div>

              <p className="text-xs mt-3 text-muted-foreground">
                A nota considera 70% o cumprimento das horas do período e 30% a pontualidade
                (dias sem registro e entradas após as 08:00).
              </p>
            </div>
          )}

          <div className="space-y-4">
            {GRADE_ORDER.map(grade => {
              const group = rows.filter(r => r.result.grade === grade);
              if (group.length === 0) return null;
              return (
                <div key={grade} className="space-y-2">
                  <div className="flex items-center gap-2">
                    <span className={`inline-flex h-7 w-7 items-center justify-center rounded-md border font-bold text-sm ${GRADE_COLORS[grade]}`}>
                      {grade}
                    </span>
                    <span className="text-sm font-medium">{GRADE_LABELS[grade]}</span>
                    <span className="text-xs text-muted-foreground">({group.length})</span>
                  </div>
                  {group.map(r => (
                    <div
                      key={r.user_id}
                      className={`flex items-center justify-between gap-3 p-3 rounded-lg border ${
                        r.user_id === user?.id ? 'bg-primary/5 border-primary/30' : 'bg-card'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium truncate">{r.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {sectorLabels[r.sector] || r.sector}
                        </div>
                      </div>
                      <div className="flex items-center gap-3 text-right">
                        {r.rewardPoints > 0 && (
                          <Badge variant="secondary" className="gap-1 text-xs">
                            <Sparkles className="h-3 w-3" />{r.rewardPoints} pts
                          </Badge>
                        )}
                        <div>
                          <div className="text-sm font-semibold">{formatMinutesToTime(r.result.workedMinutes)}</div>
                          <div className={`text-xs ${r.result.balanceMinutes >= 0 ? 'text-success' : 'text-destructive'}`}>
                            {r.result.balanceMinutes >= 0 ? '+' : '-'}
                            {formatMinutesToTime(Math.abs(r.result.balanceMinutes))}
                          </div>
                        </div>
                        <div className="w-10 text-sm font-bold">{r.result.score}</div>
                      </div>
                    </div>
                  ))}
                </div>
              );
            })}
            {rows.length === 0 && (
              <p className="text-center text-muted-foreground py-6 text-sm">
                Nenhum colaborador para classificar neste período.
              </p>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
