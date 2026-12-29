import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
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
import { getTodayDate, getPayrollPeriod, getPayrollPeriodForDate, getWeekBounds } from '@/utils/timeUtils';
import { useScheduleDays } from '@/hooks/useScheduleDays';
import { expectedMinutesOn } from '@/utils/schedule';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { ClipboardList, FileText, Shield, Trophy, Medal, LayoutDashboard } from 'lucide-react';
import { TasksPanel } from '@/components/TasksPanel';
import { RankingPanel } from '@/components/RankingPanel';
import { AnnouncementsBoard } from '@/components/AnnouncementsBoard';
import { Dashboard } from '@/components/Dashboard';
import { QuickPunch } from '@/components/QuickPunch';
import { BirthdayPrompt } from '@/components/birthdays/BirthdayPrompt';
import { usePublishBirthdayNotices } from '@/hooks/useBirthdays';
import { MedicalCertificates } from '@/components/MedicalCertificates';
import { MySchedule } from '@/components/MySchedule';
import { LiveClock } from '@/components/LiveClock';
import { PunchReminders } from '@/components/PunchReminders';
import { usePunchReminders } from '@/hooks/usePunchReminders';
import { getPunchToday } from '@/utils/punchRules';
import { usePayrollSettings } from '@/hooks/usePayrollSettings';
import { PushToggle } from '@/components/PushToggle';
import { ScheduleRequestPanel } from '@/components/ScheduleRequestPanel';
import { cn } from '@/lib/utils';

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
  // Ponto livre (0032): a gestão dispensou a pessoa de bater ponto; Registrar e Espelho saem do menu.
  const free = profile?.hour_tracking === false;
  const validTabs = ['dashboard', ...(free ? [] : ['register', 'mirror']), ...(showTasks ? ['tasks'] : []), ...(showRanking ? ['ranking'] : []), ...(isAdmin ? ['admin'] : [])];
  // O Tailwind só gera classes escritas por extenso, por isso a tabela em vez de `sm:grid-cols-${n}`.
  const tabColumns: Record<number, string> = { 3: 'sm:grid-cols-3 max-w-2xl', 4: 'sm:grid-cols-4 max-w-3xl', 5: 'sm:grid-cols-5 max-w-4xl', 6: 'sm:grid-cols-6 max-w-5xl' };
  // Itens do menu, na ordem em que aparecem (Tarefas e Ranking só se a gestão deixou ligados).
  const navItems = [
    { value: 'dashboard', label: 'Início', Icon: LayoutDashboard },
    ...(free ? [] : [
      { value: 'register', label: 'Registrar', Icon: ClipboardList },
      { value: 'mirror', label: 'Espelho de Ponto', Icon: FileText },
    ]),
    ...(showTasks ? [{ value: 'tasks', label: 'Tarefas', Icon: Trophy }] : []),
    ...(showRanking ? [{ value: 'ranking', label: 'Ranking', Icon: Medal }] : []),
    ...(isAdmin ? [{ value: 'admin', label: 'Administração', Icon: Shield }] : []),
  ];
  // No menu lateral: texto alinhado à esquerda; o item aberto ganha fundo cinza e uma faixa amarela.
  const navTrigger = 'gap-2 lg:justify-start lg:rounded-md lg:border-l-2 lg:border-transparent lg:px-3 lg:py-2 lg:data-[state=active]:border-primary lg:data-[state=active]:bg-muted lg:data-[state=active]:shadow-none';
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

  // Avisos de aniversário do dia: o banco cria na primeira abertura do app (não repete).
  usePublishBirthdayNotices();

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
  // Feriados automáticos do período escolhido: a escala do banco marca como "feriado" o dia
  // que seria de trabalho (folga e dias antes do início da contagem não entram).
  const viewPeriod = getPayrollPeriod(viewMonth.year, viewMonth.month);
  const { days: viewDays } = useScheduleDays(viewPeriod.start, viewPeriod.end);
  const viewHolidayDates = useMemo(() => viewDays
    .filter(d => d.source === 'feriado' && d.date >= viewPeriod.start && d.date <= viewPeriod.end)
    .map(d => d.date), [viewDays, viewPeriod.start, viewPeriod.end]);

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
      {/* Quem já tinha conta antes dos aniversários informa a data uma vez. */}
      <BirthdayPrompt />

      <main className="container max-w-6xl 2xl:max-w-[1400px] mx-auto px-4 py-6 space-y-6">
        {/*
          No PC (lg+), as abas viram um menu lateral fixo à esquerda; no celular continuam em cima.
          É o mesmo componente de abas: só muda o layout por CSS, então nada de navegação muda.
          Na Administração, que já tem o próprio menu, o lateral encolhe para só os ícones
          (em monitor grande, a partir de 1536 px, há espaço para os dois com texto).
        */}
        <Tabs
          value={activeTab}
          onValueChange={changeTab}
          className={cn(
            'space-y-6 lg:grid lg:items-start lg:gap-8 lg:space-y-0',
            activeTab === 'admin' ? 'lg:grid-cols-[3.25rem_minmax(0,1fr)] 2xl:grid-cols-[12rem_minmax(0,1fr)]' : 'lg:grid-cols-[12rem_minmax(0,1fr)]',
          )}
        >
          <nav aria-label="Menu principal" className="lg:sticky lg:top-28">
          <TabsList className={`grid h-auto w-full grid-cols-2 ${tabColumns[validTabs.length]} lg:flex lg:max-w-none lg:flex-col lg:items-stretch lg:gap-1 lg:bg-transparent lg:p-0`}>
            {navItems.map(({ value, label, Icon }) => (
              <TabsTrigger key={value} value={value} title={label} className={navTrigger}>
                <Icon className="h-4 w-4 shrink-0" />
                <span className={activeTab === 'admin' ? 'lg:sr-only 2xl:not-sr-only' : undefined}>{label}</span>
              </TabsTrigger>
            ))}
          </TabsList>
          </nav>

          {/* min-w-0: sem isso uma tabela larga empurraria a coluna do conteúdo para fora da tela. */}
          <div className="min-w-0">
          <TabsContent value="dashboard" className="space-y-6 mt-0">
            {/* Início: batida logo abaixo do "Olá"; o mural vem depois de saldo e atrasos (o Dashboard decide a posição). */}
            <Dashboard
              key={revision}
              records={records}
              board={<AnnouncementsBoard />}
              punch={free ? undefined : <QuickPunch record={getRecordByDateForCurrentUser(today)} onSave={addRecord} onUpdate={updateRecord} onOpenRegister={() => { setSelectedDate(today); changeTab('register'); }} />}
            />
          </TabsContent>

          <TabsContent value="register" className="space-y-6 mt-0">
            {/*
              Ordem pensada para quem abre a aba para bater ponto:
              1. relógio, data e batida (o que se faz todo dia) logo no topo;
              2. ao lado (no celular, logo abaixo): meta da semana, escala e pedidos de folga;
              3. depois o histórico do mês e os atestados;
              4. por último, as preferências de aviso no celular, que se ligam uma vez só.
              O mural não aparece aqui: está no Início, e o sininho avisa de qualquer tela.
            */}
            <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
              <section className="space-y-4" aria-label="Registrar ponto">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  {/* Mesmo horário que o "Registrar agora" grava. */}
                  <LiveClock compact />
                  <div className="min-w-[14rem] flex-1 sm:max-w-xs">
                    <label className="block text-sm font-medium text-muted-foreground mb-2">
                      Selecionar data
                    </label>
                    <DatePicker date={selectedDate} onSelect={setSelectedDate} />
                  </div>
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
              </section>

              <div className="space-y-6">
                <WeeklyProgress currentMinutes={weeklyTotal} targetMinutes={weeklyTarget} fromSchedule={usesSchedule} weekDate={week.start} />
                <MySchedule narrow />
                <ScheduleRequestPanel />
              </div>
            </div>

            <Card className="shadow-card">
              <CardHeader className="pb-4">
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-3">
                    <span>Registros do período</span>
                  </CardTitle>
                </div>
                <PayrollPeriodSelector
                  year={viewMonth.year}
                  month={viewMonth.month}
                  onChange={(year, month) => setViewMonth({ year, month })}
                />
              </CardHeader>
              <CardContent>
                <MonthlySummary records={monthRecords} totalMinutes={monthlyTotal} holidayDates={viewHolidayDates} />
                <div className="mt-6">
                  <RecordsList
                    records={monthRecords}
                    onSelectDate={date => { setSelectedDate(date); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                    selectedDate={selectedDate}
                  />
                </div>
              </CardContent>
            </Card>
            <MedicalCertificates />

            <section className="space-y-2" aria-label="Avisos no celular">
              <h3 className="label-caps">Avisos no celular</h3>
              <div className="grid gap-3 md:grid-cols-2">
                <PunchReminders {...reminders} />
                <PushToggle />
              </div>
            </section>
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
          </div>
        </Tabs>
      </main>
    </div>
  );
};

export default Index;
