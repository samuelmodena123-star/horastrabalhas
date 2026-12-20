import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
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
import { useAdjustments } from '@/hooks/useAdjustments';
import { useScheduleRequests } from '@/hooks/useScheduleRequests';
import { MedicalCertificates } from './MedicalCertificates';
import { usePayrollSettings } from '@/hooks/usePayrollSettings';
import { Shield, Users, ClipboardList, Award, BarChart3, Megaphone, Stethoscope, Settings, CalendarClock, MessageSquarePlus, Sun } from 'lucide-react';

interface AdminPanelProps {
  records: TimeRecord[];
  onUpdate: (id: string, updates: Partial<TimeRecord>) => void;
  onDelete: (id: string) => void;
  onReload: () => void;
}

export function AdminPanel({ records, onUpdate, onDelete, onReload }: AdminPanelProps) {
  const { employees, error: employeesError, reload } = useEmployees();
  const { revision, modules } = usePayrollSettings();
  // Premiações dependem das tarefas: com o módulo de tarefas desligado, a aba some.
  const showRewards = modules?.tasks !== false;
  // Quantos pedidos de ajuste esperam resposta (aparece na aba).
  const pendingAdjustments = useAdjustments({ onlyPending: true }).query.data;
  const pendingCount = Array.isArray(pendingAdjustments) ? pendingAdjustments.length : 0;
  // Pedidos de folga e troca esperando resposta (aparece na aba Escalas).
  const pendingSchedule = useScheduleRequests({ onlyPending: true }).query.data;
  const pendingScheduleCount = Array.isArray(pendingSchedule) ? pendingSchedule.length : 0;

  return (
    <Card className="shadow-card border-primary/20">
      <CardHeader className="pb-4">
        <CardTitle className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-primary/10">
            <Shield className="h-5 w-5 text-primary" />
          </div>
          <span>Painel Administrativo</span>
          <Badge variant="outline" className="text-xs">Admin</Badge>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="today" className="space-y-4">
          <TabsList className="grid h-auto w-full grid-cols-3 gap-1 sm:grid-cols-5">
            <TabsTrigger value="today" className="gap-1.5 text-xs sm:text-sm">
              <Sun className="h-4 w-4" /> Hoje
            </TabsTrigger>
            <TabsTrigger value="employees" className="gap-1.5 text-xs sm:text-sm">
              <Users className="h-4 w-4" /> Colaboradores
            </TabsTrigger>
            <TabsTrigger value="records" className="gap-1.5 text-xs sm:text-sm">
              <ClipboardList className="h-4 w-4" /> Ponto
            </TabsTrigger>
            <TabsTrigger value="adjustments" className="gap-1.5 text-xs sm:text-sm">
              <MessageSquarePlus className="h-4 w-4" /> Ajustes
              {pendingCount > 0 && <Badge className="h-5 px-1.5 text-[10px]">{pendingCount}</Badge>}
            </TabsTrigger>
            {showRewards && (
              <TabsTrigger value="rewards" className="gap-1.5 text-xs sm:text-sm">
                <Award className="h-4 w-4" /> Premiações
              </TabsTrigger>
            )}
            <TabsTrigger value="messages" className="gap-1.5 text-xs sm:text-sm">
              <Megaphone className="h-4 w-4" /> Mensagens
            </TabsTrigger>
            <TabsTrigger value="reports" className="gap-1.5 text-xs sm:text-sm">
              <BarChart3 className="h-4 w-4" /> Relatórios
            </TabsTrigger>
            <TabsTrigger value="certificates" className="gap-1.5 text-xs sm:text-sm">
              <Stethoscope className="h-4 w-4" /> Atestados
            </TabsTrigger>
            <TabsTrigger value="schedules" className="gap-1.5 text-xs sm:text-sm">
              <CalendarClock className="h-4 w-4" /> Escalas
              {pendingScheduleCount > 0 && <Badge className="h-5 px-1.5 text-[10px]">{pendingScheduleCount}</Badge>}
            </TabsTrigger>
            <TabsTrigger value="settings" className="gap-1.5 text-xs sm:text-sm">
              <Settings className="h-4 w-4" /> Configurações
            </TabsTrigger>
          </TabsList>


          <TabsContent value="today" className="mt-0">
            <TodayPanel employees={employees} />
          </TabsContent>
          <TabsContent value="employees" className="mt-0">
            <EmployeesManager employees={employees} error={employeesError} reload={reload} />
          </TabsContent>
          <TabsContent value="records" className="mt-0">
            <RecordsManager
              key={revision}
              employees={employees}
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
            <ReportsPanel key={revision} employees={employees} records={records} />
          </TabsContent>
          <TabsContent value="certificates" className="mt-0">
            <MedicalCertificates admin employees={employees} onApproved={onReload} embedded />
          </TabsContent>
          <TabsContent value="schedules" className="mt-0">
            <SchedulesManager employees={employees} reloadEmployees={reload} />
          </TabsContent>
          <TabsContent value="settings" className="mt-0">
            <SettingsManager />
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
