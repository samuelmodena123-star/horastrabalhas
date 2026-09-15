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
import { Shield, Users, ClipboardList, Award, BarChart3, Megaphone } from 'lucide-react';

interface AdminPanelProps {
  records: TimeRecord[];
  onUpdate: (id: string, updates: Partial<TimeRecord>) => void;
  onDelete: (id: string) => void;
  onReload: () => void;
}

export function AdminPanel({ records, onUpdate, onDelete, onReload }: AdminPanelProps) {
  const { employees, reload } = useEmployees();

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
        <Tabs defaultValue="employees" className="space-y-4">
          <TabsList className="grid w-full grid-cols-2 sm:grid-cols-5">
            <TabsTrigger value="employees" className="gap-1.5 text-xs sm:text-sm">
              <Users className="h-4 w-4" /> Colaboradores
            </TabsTrigger>
            <TabsTrigger value="records" className="gap-1.5 text-xs sm:text-sm">
              <ClipboardList className="h-4 w-4" /> Ponto
            </TabsTrigger>
            <TabsTrigger value="rewards" className="gap-1.5 text-xs sm:text-sm">
              <Award className="h-4 w-4" /> Premiações
            </TabsTrigger>
            <TabsTrigger value="messages" className="gap-1.5 text-xs sm:text-sm">
              <Megaphone className="h-4 w-4" /> Mensagens
            </TabsTrigger>
            <TabsTrigger value="reports" className="gap-1.5 text-xs sm:text-sm">
              <BarChart3 className="h-4 w-4" /> Relatórios
            </TabsTrigger>
          </TabsList>


          <TabsContent value="employees" className="mt-0">
            <EmployeesManager employees={employees} reload={reload} />
          </TabsContent>
          <TabsContent value="records" className="mt-0">
            <RecordsManager
              employees={employees}
              records={records}
              onUpdate={onUpdate}
              onDelete={onDelete}
              onReload={onReload}
            />
          </TabsContent>
          <TabsContent value="rewards" className="mt-0">
            <RewardsManager employees={employees} />
          </TabsContent>
          <TabsContent value="messages" className="mt-0">
            <AnnouncementsManager employees={employees} />
          </TabsContent>
          <TabsContent value="reports" className="mt-0">
            <ReportsPanel employees={employees} records={records} />
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
