import { lazy, Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Header } from '@/components/Header';
import { DatePicker } from '@/components/DatePicker';
import { TimeRecordForm } from '@/components/TimeRecordForm';
import { WeeklyProgress } from '@/components/WeeklyProgress';
import { RecordsList } from '@/components/RecordsList';
import { PayrollPeriodSelector } from '@/components/PayrollPeriodSelector';
import { MonthlySummary } from '@/components/MonthlySummary';
import { TimeMirror } from '@/components/TimeMirror';
import { useTimeRecords } from '@/hooks/useTimeRecords';
import { useAuth } from '@/hooks/useAuth';
import { getTodayDate, getPayrollPeriodForDate, getWeekBounds } from '@/utils/timeUtils';
import { useScheduleDays } from '@/hooks/useScheduleDays';
import { expectedMinutesOn } from '@/utils/schedule';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { ListChecks, ClipboardList, FileText, Shield, Trophy, Medal, LayoutDashboard } from 'lucide-react';
import { TasksPanel } from '@/components/TasksPanel';
import { RankingPanel } from '@/components/RankingPanel';
import { AnnouncementsBoard } from '@/components/AnnouncementsBoard';
import { Dashboard } from '@/components/Dashboard';
import { MedicalCertificates } from '@/components/MedicalCertificates';
import { MySchedule } from '@/components/MySchedule';
import { PunchReminders } from '@/components/PunchReminders';
import { usePunchReminders } from '@/hooks/usePunchReminders';
import { getPunchToday } from '@/utils/punchRules';
import { usePayrollSettings } from '@/hooks/usePayrollSettings';
import { PushToggle } from '@/components/PushToggle';
import { ScheduleRequestPanel } from '@/components/ScheduleRequestPanel';
import { TeamSchedule } from '@/components/TeamSchedule';

// O painel do admin só é baixado por quem é admin, e só quando abre a aba.
const AdminPanel = lazy(() => import('@/components/AdminPanel').then(m => ({ default: m.AdminPanel })));

const Index = () => {
  const today = getPunchToday();
  const [selectedDate, setSelectedDate] = useState(today);
  const [viewMonth, setViewMonth] = useState(() => getPayrollPeriodForDate(getTodayDate()));

  const { user, isAdmin, profile } = useAuth();
  // A aba aberta fica na URL (?aba=ranking). Assim ela sobrevive a um recarregamento
  // da página e dá para mandar o link de uma aba específica.
  const [searchParams, setSearchParams] = useSearchParams();
  // A gestão pode desligar Tarefas e Ranking (Configurações). Desligado, a aba some para todos.
  const { revision, modules } = usePayrollSettings();
  const showTasks = modules?.tasks !== false;
  const showRanking = modules?.ranking !== false;
  const validTabs = ['dashboard', 'register', 'mirror', ...(showTasks ? ['tasks'] : []), ...(showRanking ? ['ranking'] : []), ...(isAdmin ? ['admin'] : [])];
  // O Tailwind só gera classes escritas por extenso, por isso a tabela em vez de `sm:grid-cols-${n}`.
  const tabColumns: Record<number, string> = { 3: 'sm:grid-cols-3 max-w-2xl', 4: 'sm:grid-cols-4 max-w-3xl', 5: 'sm:grid-cols-5 max-w-4xl', 6: 'sm:grid-cols-6 max-w-5xl' };
  const requestedTab = searchParams.get('aba');
  const activeTab = requestedTab && validTabs.includes(requestedTab) ? requestedTab : 'dashboard';
  const changeTab = (tab: string) => {
    setSearchParams(tab === 'dashboard' ? {} : { aba: tab }, { replace: true });
  };
  useEffect(() => {
    setViewMonth(getPayrollPeriodForDate(getTodayDate()));
  }, [revision]);

  const {
    records,
    loading,
    addRecord,
    updateRecord,
    deleteRecord,
    getRecordByDateForCurrentUser,
    getRecordsForMonth,
    getWeeklyTotal,
    getMonthlyTotal,
    fetchRecords,
  } = useTimeRecords();

  // Lembretes ficam ativos em qualquer aba (o hook mora aqui, não dentro de uma aba).
  const reminders = usePunchReminders(records);
  const existingRecord = getRecordByDateForCurrentUser(selectedDate);
  const weeklyTotal = getWeeklyTotal(selectedDate, user?.id);
  // Meta da semana pela escala do colaborador (segunda a sábado da data escolhida).
  const week = getWeekBounds(selectedDate);
  const { forUser: weekScheduleFor } = useScheduleDays(week.start, week.end);
  const weekSchedule = weekScheduleFor(user?.id);
  const usesSchedule = !!weekSchedule?.(week.start) && weekSchedule(week.start)!.source !== 'regra_geral';
  const weeklyTarget = weekSchedule
    ? Array.from({ length: 6 }, (_, i) => {
        const d = new Date(week.start + 'T00:00:00');
        d.setDate(d.getDate() + i);
        const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        return expectedMinutesOn(iso, profile?.saturday_compensation || false, weekSchedule);
      }).reduce((a, b) => a + b, 0)
    : undefined;
  const monthRecords = getRecordsForMonth(viewMonth.year, viewMonth.month, user?.id);
  const monthlyTotal = getMonthlyTotal(viewMonth.year, viewMonth.month, user?.id);

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <div className="flex items-center justify-center py-20 text-muted-foreground">Carregando...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Header />
      
      <main className="container max-w-6xl mx-auto px-4 py-6 space-y-6">
        <Tabs value={activeTab} onValueChange={changeTab} className="space-y-6">
          <TabsList className={`grid h-auto w-full grid-cols-2 ${tabColumns[validTabs.length]}`}>
            <TabsTrigger value="dashboard" className="gap-2">
              <LayoutDashboard className="h-4 w-4" />
              Início
            </TabsTrigger>
            <TabsTrigger value="register" className="gap-2">
              <ClipboardList className="h-4 w-4" />
              Registrar
            </TabsTrigger>
            <TabsTrigger value="mirror" className="gap-2">
              <FileText className="h-4 w-4" />
              Espelho de Ponto
            </TabsTrigger>
            {showTasks && (
              <TabsTrigger value="tasks" className="gap-2">
                <Trophy className="h-4 w-4" />
                Tarefas
              </TabsTrigger>
            )}
            {showRanking && (
              <TabsTrigger value="ranking" className="gap-2">
                <Medal className="h-4 w-4" />
                Ranking
              </TabsTrigger>
            )}
            {isAdmin && (
              <TabsTrigger value="admin" className="gap-2">
                <Shield className="h-4 w-4" />
                Administração
              </TabsTrigger>
            )}
          </TabsList>

          <TabsContent value="dashboard" className="space-y-6 mt-0">
            <AnnouncementsBoard />
            <Dashboard key={revision} records={records} />
            {/* Quem trabalha nos sábados e as folgas/trocas da equipe: é o que todos consultam ao abrir o app. */}
            <TeamSchedule />
          </TabsContent>

          <TabsContent value="register" className="space-y-6 mt-0">
            <AnnouncementsBoard />
            <WeeklyProgress currentMinutes={weeklyTotal} targetMinutes={weeklyTarget} fromSchedule={usesSchedule} />
            <PunchReminders {...reminders} />
            <PushToggle />
            <MySchedule />
            <ScheduleRequestPanel />

            <div className="grid lg:grid-cols-2 gap-6">
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-muted-foreground mb-2">
                    Selecionar Data
                  </label>
                  <DatePicker date={selectedDate} onSelect={setSelectedDate} />
                </div>

                <TimeRecordForm
                  selectedDate={selectedDate}
                  existingRecord={existingRecord}
                  onSave={addRecord}
                  onUpdate={updateRecord}
                  onDelete={deleteRecord}
                  isAdmin={isAdmin}
                  compensation={profile?.saturday_compensation || false}
                />
              </div>

              <div className="space-y-4">
                <Card className="shadow-card">
                  <CardHeader className="pb-4">
                    <div className="flex items-center justify-between">
                      <CardTitle className="flex items-center gap-3">
                        <div className="p-2 rounded-lg bg-accent/10">
                          <ListChecks className="h-5 w-5 text-accent" />
                        </div>
                        <span>Registros do Período</span>
                      </CardTitle>
                    </div>
                    <PayrollPeriodSelector
                      year={viewMonth.year}
                      month={viewMonth.month}
                      onChange={(year, month) => setViewMonth({ year, month })}
                    />
                  </CardHeader>
                  <CardContent>
                    <MonthlySummary records={monthRecords} totalMinutes={monthlyTotal} />
                    <div className="mt-6">
                      <RecordsList
                        records={monthRecords}
                        onSelectDate={setSelectedDate}
                        selectedDate={selectedDate}
                      />
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
            <MedicalCertificates />
          </TabsContent>

          <TabsContent value="mirror" className="mt-0">
            <TimeMirror
              key={revision}
              records={records.filter(r => r.userId === user?.id)}
              initialPeriod={viewMonth}
              employeeName={profile?.name || user?.email || undefined}
              compensation={profile?.saturday_compensation || false}
            />
          </TabsContent>

          {showTasks && (
            <TabsContent value="tasks" className="mt-0">
              <TasksPanel />
            </TabsContent>
          )}

          {showRanking && (
            <TabsContent value="ranking" className="mt-0">
              <RankingPanel key={revision} />
            </TabsContent>
          )}

          {isAdmin && (
            <TabsContent value="admin" className="mt-0">
              <Suspense fallback={<p className="py-8 text-center text-sm text-muted-foreground">Carregando painel…</p>}>
                <AdminPanel
                  records={records}
                  onUpdate={updateRecord}
                  onDelete={deleteRecord}
                  onReload={fetchRecords}
                />
              </Suspense>
            </TabsContent>
          )}
        </Tabs>
      </main>
    </div>
  );
};

export default Index;
