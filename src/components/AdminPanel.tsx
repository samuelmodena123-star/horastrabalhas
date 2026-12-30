import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { TimeRecord } from '@/types/timeRecord';
import { useEmployees } from '@/hooks/useEmployees';
import { EmployeesManager } from './admin/EmployeesManager';
import { RecordsManager } from './admin/RecordsManager';
import { RewardsManager } from './admin/RewardsManager';
import { ReportsPanel } from './admin/ReportsPanel';
import { AnnouncementsManager } from './admin/AnnouncementsManager';
import { SettingsManager } from './admin/SettingsManager';
import { SchedulesManager } from './admin/SchedulesManager';
import { AdjustmentsManager } from './admin/AdjustmentsManager';
import { TodayPanel } from './admin/TodayPanel';
import { VacationsManager } from './admin/VacationsManager';
import { HolidaysManager } from './admin/HolidaysManager';
import { FunctionsManager } from './admin/FunctionsManager';
import { useAuth } from '@/hooks/useAuth';
import { loadSectors, useSectors } from '@/hooks/useSectors';
import { filterBySector, sectorFilterOptions, type SectorFilter } from '@/utils/sectorFilter';
import { inScope, isGeneralScope, scopeOf } from '@/utils/managerScope';
import { useAdjustments } from '@/hooks/useAdjustments';
import { useScheduleRequests } from '@/hooks/useScheduleRequests';
import { MedicalCertificates } from './MedicalCertificates';
import { usePayrollSettings } from '@/hooks/usePayrollSettings';
import { Users, ClipboardList, Award, BarChart3, Megaphone, Stethoscope, Settings, CalendarClock, MessageSquarePlus, Sun, Palmtree, CalendarDays, Briefcase } from 'lucide-react';

interface AdminPanelProps {
  records: TimeRecord[];
  onUpdate: (id: string, updates: Partial<TimeRecord>) => void;
  onDelete: (id: string) => void;
  onReload: () => void;
}

export function AdminPanel({ records, onUpdate, onDelete, onReload }: AdminPanelProps) {
  const { employees, error: employeesError, reload } = useEmployees();
  const { revision, modules } = usePayrollSettings();
  const { profile } = useAuth();
  // Lista de funções completa (no cadastro, sem login, só vinham as do cadastro).
  useSectors();
  useEffect(() => { loadSectors(true); }, []);
  const [tab, setTab] = useState('today');
  // Equipe: quem cuida de equipes ou pessoas específicas (0035) abre em "Minha equipe";
  // o quadro geral abre em Todos. Dá para trocar a qualquer hora.
  const myScope = scopeOf(profile);
  const scoped = !isGeneralScope(myScope);
  const MINE = '__minha_equipe';
  const [team, setTeam] = useState<SectorFilter>(scoped ? MINE : 'todos');
  const mine = employees.filter(e => inScope(myScope, e));
  const teamOptions = [
    ...(scoped ? [{ value: MINE, label: 'Minha equipe', count: mine.length }] : []),
    ...sectorFilterOptions(employees, team === 'todos' || team === MINE ? undefined : team),
  ];
  const teamEmployees = team === MINE ? mine : filterBySector(employees, team);
  // O filtro vale nas telas que listam pessoas; nas outras (pedidos, mensagens, configurações) mostra tudo.
  const teamTabs = ['today', 'employees', 'records', 'reports', 'schedules'];
  const showTeamBar = teamTabs.includes(tab) && teamOptions.length > 2;
  // Premiações dependem das tarefas: com o módulo de tarefas desligado, a aba some.
  const showRewards = modules?.tasks !== false;
  // Quantos pedidos de ajuste esperam resposta (aparece na aba).
  const pendingAdjustments = useAdjustments({ onlyPending: true }).query.data;
  const pendingCount = Array.isArray(pendingAdjustments) ? pendingAdjustments.length : 0;
  // Pedidos de folga e troca esperando resposta (aparece na aba Escalas).
  const pendingSchedule = useScheduleRequests({ onlyPending: true }).query.data;
  const pendingScheduleCount = Array.isArray(pendingSchedule) ? pendingSchedule.length : 0;

  // No computador as 10 abas viram um menu lateral (cabe tudo numa coluna e sobra largura
  // para as tabelas). No celular continua a grade de abas em cima, que é o que cabe na tela.
  const trigger = 'gap-1.5 text-xs sm:text-sm lg:justify-start lg:px-3 lg:py-2 lg:data-[state=active]:bg-muted lg:data-[state=active]:shadow-none';

  return (
    <section aria-label="Administração">
      <Tabs value={tab} onValueChange={setTab} orientation="vertical" className="space-y-4 lg:grid lg:grid-cols-[190px_minmax(0,1fr)] lg:items-start lg:gap-6 lg:space-y-0">
        <nav aria-label="Seções da administração" className="lg:self-stretch">
          <TabsList className="grid h-auto w-full grid-cols-3 gap-1 sm:grid-cols-5 lg:sticky lg:top-4 lg:flex lg:flex-col lg:items-stretch lg:bg-transparent lg:p-0">
            <TabsTrigger value="today" className={trigger}>
              <Sun className="h-4 w-4" /> Hoje
            </TabsTrigger>
            <TabsTrigger value="employees" className={trigger}>
              <Users className="h-4 w-4" /> Colaboradores
            </TabsTrigger>
            <TabsTrigger value="records" className={trigger}>
              <ClipboardList className="h-4 w-4" /> Ponto
            </TabsTrigger>
            <TabsTrigger value="adjustments" className={trigger}>
              <MessageSquarePlus className="h-4 w-4" /> Ajustes
              {pendingCount > 0 && <Badge className="h-5 px-1.5 text-[10px]">{pendingCount}</Badge>}
            </TabsTrigger>
            {showRewards && (
              <TabsTrigger value="rewards" className={trigger}>
                <Award className="h-4 w-4" /> Premiações
              </TabsTrigger>
            )}
            <TabsTrigger value="messages" className={trigger}>
              <Megaphone className="h-4 w-4" /> Mensagens
            </TabsTrigger>
            <TabsTrigger value="reports" className={trigger}>
              <BarChart3 className="h-4 w-4" /> Relatórios
            </TabsTrigger>
            <TabsTrigger value="certificates" className={trigger}>
              <Stethoscope className="h-4 w-4" /> Atestados
            </TabsTrigger>
            <TabsTrigger value="vacations" className={trigger}>
              <Palmtree className="h-4 w-4" /> Férias
            </TabsTrigger>
            <TabsTrigger value="holidays" className={trigger}>
              <CalendarDays className="h-4 w-4" /> Feriados
            </TabsTrigger>
            <TabsTrigger value="schedules" className={trigger}>
              <CalendarClock className="h-4 w-4" /> Escalas
              {pendingScheduleCount > 0 && <Badge className="h-5 px-1.5 text-[10px]">{pendingScheduleCount}</Badge>}
            </TabsTrigger>
            <TabsTrigger value="functions" className={trigger}>
              <Briefcase className="h-4 w-4" /> Funções
            </TabsTrigger>
            <TabsTrigger value="settings" className={trigger}>
              <Settings className="h-4 w-4" /> Configurações
            </TabsTrigger>
          </TabsList>
        </nav>
        <div className="min-w-0 rounded-lg border bg-card p-4 sm:p-6">
          {showTeamBar && (
            <div className="mb-4 flex flex-wrap items-center gap-1.5 border-b pb-3" role="group" aria-label="Equipe">
              <span className="label-caps mr-1">Equipe</span>
              {teamOptions.map(o => (
                <Button
                  key={o.value} size="sm" variant={team === o.value ? 'default' : 'outline'}
                  className="h-7 px-2.5 text-xs" aria-pressed={team === o.value} onClick={() => setTeam(o.value)}
                >
                  {o.label} <span className="num opacity-70">{o.count}</span>
                </Button>
              ))}
              {scoped && team !== MINE && (
                <button type="button" className="ml-1 text-xs text-muted-foreground underline" onClick={() => setTeam(MINE)}>
                  Voltar para a minha equipe
                </button>
              )}
            </div>
          )}
          <TabsContent value="today" className="mt-0">
            <TodayPanel employees={teamEmployees} />
          </TabsContent>
          <TabsContent value="employees" className="mt-0">
            <EmployeesManager employees={teamEmployees} allEmployees={employees} error={employeesError} reload={reload} />
          </TabsContent>
          <TabsContent value="records" className="mt-0">
            <RecordsManager
              key={revision}
              employees={teamEmployees}
              records={records}
              onUpdate={onUpdate}
              onDelete={onDelete}
              onReload={onReload}
            />
          </TabsContent>
          <TabsContent value="adjustments" className="mt-0">
            <AdjustmentsManager employees={employees} records={records} onReviewed={onReload} />
          </TabsContent>
          {showRewards && (
            <TabsContent value="rewards" className="mt-0">
              <RewardsManager employees={employees} />
            </TabsContent>
          )}
          <TabsContent value="messages" className="mt-0">
            <AnnouncementsManager employees={employees} />
          </TabsContent>
          <TabsContent value="reports" className="mt-0">
            <ReportsPanel key={revision} employees={teamEmployees} records={records} />
          </TabsContent>
          <TabsContent value="certificates" className="mt-0">
            <MedicalCertificates admin employees={employees} onApproved={onReload} embedded />
          </TabsContent>
          <TabsContent value="vacations" className="mt-0">
            <VacationsManager employees={employees} onRecordsChanged={onReload} />
          </TabsContent>
          <TabsContent value="holidays" className="mt-0">
            <HolidaysManager />
          </TabsContent>
          <TabsContent value="schedules" className="mt-0">
            <SchedulesManager employees={teamEmployees} reloadEmployees={reload} />
          </TabsContent>
          <TabsContent value="functions" className="mt-0">
            <FunctionsManager employees={employees} onChanged={reload} />
          </TabsContent>
          <TabsContent value="settings" className="mt-0">
            <SettingsManager />
          </TabsContent>
        </div>
      </Tabs>
    </section>
  );
}
