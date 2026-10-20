import { useEffect, useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { TimeRecord } from '@/types/timeRecord';
import { evaluatePeriod, getRankingInsights, GRADE_COLORS, GRADE_LABELS, STANDARD_ENTRY } from '@/utils/rankingUtils';
import {
  formatMinutesToTime,
  formatShortDate,
  getPayrollPeriod,
  getPayrollPeriodForDate,
  getTodayDate,
  getPayrollClosingDay,
} from '@/utils/timeUtils';
import {
  useAnnouncements,
  ANNOUNCEMENT_COLORS,
  ANNOUNCEMENT_LABELS,
} from '@/hooks/useAnnouncements';
import { useEmployees } from '@/hooks/useEmployees';
import {
  AlarmClock,
  CalendarClock,
  Megaphone,
  Medal,
  TrendingDown,
  TrendingUp,
  Trophy,
  Lightbulb,
} from 'lucide-react';

interface TaskRow {
  id: string;
  title: string;
  points: number;
  status: string;
  due_date: string | null;
  assigned_to: string | null;
}

interface Props {
  records: TimeRecord[];
}

export function Dashboard({ records }: Props) {
  const { user, profile, isAdmin } = useAuth();
  const { announcements } = useAnnouncements();
  const { employees } = useEmployees();
  const [tasks, setTasks] = useState<TaskRow[]>([]);

  const today = getTodayDate();
  const period = useMemo(() => getPayrollPeriodForDate(today), [today]);
  const { start, end } = useMemo(() => getPayrollPeriod(period.year, period.month), [period]);

  useEffect(() => {
    supabase
      .from('tasks')
      .select('id, title, points, status, due_date, assigned_to')
      .order('due_date', { ascending: true })
      .then(({ data }) => setTasks((data || []) as TaskRow[]));
  }, []);

  const myRecords = useMemo(
    () => records.filter(r => (r as any).userId === user?.id),
    [records, user],
  );

  const result = useMemo(
    () => evaluatePeriod(myRecords, start, end, today, { saturdayCompensation: profile?.saturday_compensation }),
    [myRecords, start, end, today, profile],
  );
  const insights = useMemo(() => getRankingInsights(result), [result]);

  const myTasks = tasks.filter(t => t.assigned_to === user?.id);
  const openTasks = myTasks.filter(t => t.status === 'pendente' || t.status === 'em_andamento');
  const doneTasks = myTasks.filter(t => t.status === 'concluida' || t.status === 'aprovada');
  const taskPoints = doneTasks.reduce((s, t) => s + (t.points || 0), 0);

  const scopedTasks = isAdmin ? tasks : myTasks;
  const taskSummary = {
    pendente: scopedTasks.filter(t => t.status === 'pendente').length,
    em_andamento: scopedTasks.filter(t => t.status === 'em_andamento').length,
    concluida: scopedTasks.filter(t => t.status === 'concluida').length,
    aprovada: scopedTasks.filter(t => t.status === 'aprovada').length,
  };
  const lateTasks = scopedTasks.filter(
    t => t.due_date && t.due_date < today && (t.status === 'pendente' || t.status === 'em_andamento'),
  ).length;

  const teamRanking = useMemo(() => {
    const names = new Map(employees.map(e => [e.user_id, e.name]));
    const comp = new Map(employees.map(e => [e.user_id, e.saturdayCompensation]));
    const ids = Array.from(new Set(records.map(r => (r as any).userId as string).filter(Boolean)));
    const list = ids.length > 0 ? ids : user ? [user.id] : [];
    return list
      .map(id => {
        const evaluation = evaluatePeriod(
          records.filter(r => (r as any).userId === id),
          start,
          end,
          today,
          { saturdayCompensation: comp.get(id) },
        );
        return {
          userId: id,
          name: names.get(id) || (id === user?.id ? profile?.name || 'Você' : 'Colaborador'),
          ...evaluation,
        };
      })
      .sort((a, b) => b.score - a.score);
  }, [records, employees, start, end, today, user, profile]);

  const positive = result.balanceMinutes >= 0;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-foreground">
          Olá, {profile?.name?.split(' ')[0] || 'colaborador'}!
        </h2>
        <p className="text-sm text-muted-foreground">
          Período de {formatShortDate(start)} a {formatShortDate(end)} · fechamento dia {getPayrollClosingDay()}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="shadow-card">
          <CardContent className="pt-6 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Classificação</span>
              <Medal className="h-4 w-4 text-muted-foreground" />
            </div>
            <div className="flex items-center gap-3">
              <div className={`h-12 w-12 rounded-xl border flex items-center justify-center text-xl font-bold ${GRADE_COLORS[result.grade]}`}>
                {result.grade}
              </div>
              <div>
                <p className="font-medium">{GRADE_LABELS[result.grade]}</p>
                <p className="text-xs text-muted-foreground">{result.score} pontos de 100</p>
              </div>
            </div>
            <Progress value={result.score} className="h-1.5" />
          </CardContent>
        </Card>

        <Card className="shadow-card">
          <CardContent className="pt-6 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Saldo do período</span>
              {positive ? (
                <TrendingUp className="h-4 w-4 text-success" />
              ) : (
                <TrendingDown className="h-4 w-4 text-destructive" />
              )}
            </div>
            <p className={`text-3xl font-bold ${positive ? 'text-success' : 'text-destructive'}`}>
              {positive ? '+' : '-'}{formatMinutesToTime(Math.abs(result.balanceMinutes))}
            </p>
            <p className="text-xs text-muted-foreground">
              Trabalhado {formatMinutesToTime(result.workedMinutes)} de {formatMinutesToTime(result.expectedMinutes)}
            </p>
          </CardContent>
        </Card>

        <Card className="shadow-card">
          <CardContent className="pt-6 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Atrasos</span>
              <AlarmClock className="h-4 w-4 text-muted-foreground" />
            </div>
            <p className={`text-3xl font-bold ${result.lateDays > 0 ? 'text-warning' : 'text-success'}`}>
              {result.lateDays}
            </p>
            <p className="text-xs text-muted-foreground">
              Entradas após {STANDARD_ENTRY} · {result.missingDays} dia(s) sem registro
            </p>
          </CardContent>
        </Card>

        <Card className="shadow-card">
          <CardContent className="pt-6 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Tarefas</span>
              <Trophy className="h-4 w-4 text-muted-foreground" />
            </div>
            <p className="text-3xl font-bold text-foreground">{openTasks.length}</p>
            <p className="text-xs text-muted-foreground">
              em aberto · {doneTasks.length} concluída(s) · {taskPoints} pts
            </p>
          </CardContent>
        </Card>
      </div>

      <Card className="shadow-card">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-3 text-lg">
            <div className="p-2 rounded-lg bg-warning/10">
              <Lightbulb className="h-5 w-5 text-warning" />
            </div>
            Por que minha nota está assim?
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {insights.map((i, idx) => (
            <div
              key={idx}
              className={`rounded-lg border px-3 py-2 text-sm ${
                i.level === 'bad' ? 'bg-destructive/10 border-destructive/30 text-destructive'
                : i.level === 'warn' ? 'bg-warning/10 border-warning/30 text-warning'
                : 'bg-success/10 border-success/30 text-success'
              }`}
            >
              {i.text}
            </div>
          ))}
          {profile?.saturday_compensation && (
            <p className="text-xs text-muted-foreground">Você compensa o sábado durante a semana (8h48 por dia, 1h de intervalo).</p>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="shadow-card">
          <CardHeader className="pb-4">
            <CardTitle className="flex items-center gap-3 text-lg">
              <div className="p-2 rounded-lg bg-primary/10">
                <Medal className="h-5 w-5 text-primary" />
              </div>
              Resumo do ranking
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {teamRanking.length === 0 && (
              <p className="text-sm text-muted-foreground py-4 text-center">Sem dados no período.</p>
            )}
            {teamRanking.slice(0, 5).map((r, i) => (
              <div
                key={r.userId}
                className={`flex items-center justify-between gap-3 rounded-lg border p-3 ${r.userId === user?.id ? 'border-primary/40 bg-primary/5' : 'border-border/60'}`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-sm font-semibold text-muted-foreground w-5">{i + 1}º</span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{r.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {r.score} pts · {r.lateDays} atraso(s) ·{' '}
                      {r.balanceMinutes >= 0 ? '+' : '-'}{formatMinutesToTime(Math.abs(r.balanceMinutes))}
                    </p>
                  </div>
                </div>
                <div className={`h-8 w-8 rounded-lg border flex items-center justify-center text-sm font-bold shrink-0 ${GRADE_COLORS[r.grade]}`}>
                  {r.grade}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="shadow-card">
          <CardHeader className="pb-4">
            <CardTitle className="flex items-center gap-3 text-lg">
              <div className="p-2 rounded-lg bg-warning/10">
                <Trophy className="h-5 w-5 text-warning" />
              </div>
              Resumo das tarefas
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: 'Pendentes', value: taskSummary.pendente },
                { label: 'Em andamento', value: taskSummary.em_andamento },
                { label: 'Concluídas', value: taskSummary.concluida },
                { label: 'Aprovadas', value: taskSummary.aprovada },
              ].map(s => (
                <div key={s.label} className="rounded-lg border border-border/60 p-3 text-center">
                  <p className="text-2xl font-bold">{s.value}</p>
                  <p className="text-xs text-muted-foreground">{s.label}</p>
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Tarefas atrasadas</span>
              <Badge variant={lateTasks > 0 ? 'destructive' : 'secondary'}>{lateTasks}</Badge>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Seus pontos em tarefas</span>
              <Badge variant="secondary">{taskPoints} pts</Badge>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="shadow-card">
          <CardHeader className="pb-4">
            <CardTitle className="flex items-center gap-3 text-lg">
              <div className="p-2 rounded-lg bg-primary/10">
                <Megaphone className="h-5 w-5 text-primary" />
              </div>
              Mural de avisos
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {announcements.length === 0 && (
              <p className="text-sm text-muted-foreground py-4 text-center">
                {isAdmin
                  ? 'Nenhum aviso publicado. Crie um em Administração > Mensagens.'
                  : 'Nenhum aviso no momento.'}
              </p>
            )}
            {announcements.slice(0, 6).map(a => (
              <div key={a.id} className="rounded-lg border border-border/60 p-3 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-sm">{a.title}</span>
                  <Badge variant="outline" className={`text-xs ${ANNOUNCEMENT_COLORS[a.type]}`}>
                    {ANNOUNCEMENT_LABELS[a.type]}
                  </Badge>
                  {a.pinned && <Badge variant="secondary" className="text-xs">Fixado</Badge>}
                </div>
                <p className="text-sm text-muted-foreground whitespace-pre-line">{a.message}</p>
                <p className="text-xs text-muted-foreground">{formatShortDate(a.starts_at)}</p>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="shadow-card">
          <CardHeader className="pb-4">
            <CardTitle className="flex items-center gap-3 text-lg">
              <div className="p-2 rounded-lg bg-accent/10">
                <CalendarClock className="h-5 w-5 text-accent" />
              </div>
              Minhas tarefas
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {openTasks.length === 0 && (
              <p className="text-sm text-muted-foreground py-4 text-center">Nenhuma tarefa em aberto.</p>
            )}
            {openTasks.slice(0, 6).map(t => {
              const late = t.due_date && t.due_date < today;
              return (
                <div key={t.id} className="flex items-center justify-between gap-3 rounded-lg border border-border/60 p-3">
                  <div>
                    <p className="text-sm font-medium">{t.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {t.due_date ? `Prazo ${formatShortDate(t.due_date)}` : 'Sem prazo'} · {t.points} pts
                    </p>
                  </div>
                  <Badge variant={late ? 'destructive' : 'secondary'} className="text-xs shrink-0">
                    {late ? 'Atrasada' : t.status === 'em_andamento' ? 'Em andamento' : 'Pendente'}
                  </Badge>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
