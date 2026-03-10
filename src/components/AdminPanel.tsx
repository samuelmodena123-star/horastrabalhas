import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/integrations/supabase/client';
import { TimeRecord, DAY_TYPE_LABELS, DAY_TYPE_COLORS } from '@/types/timeRecord';
import { formatMinutesToTime } from '@/utils/timeUtils';
import { Shield, Users, Trash2, Pencil } from 'lucide-react';
import { MonthSelector } from './MonthSelector';
import { toast } from 'sonner';

interface EmployeeProfile {
  user_id: string;
  name: string;
  sector: string;
}

const sectorLabels: Record<string, string> = {
  assistente_administrativo: 'Assistente Administrativo',
  analista_fiscal: 'Analista Fiscal',
};

interface AdminPanelProps {
  records: TimeRecord[];
  onUpdate: (id: string, updates: Partial<TimeRecord>) => void;
  onDelete: (id: string) => void;
}

export function AdminPanel({ records, onUpdate, onDelete }: AdminPanelProps) {
  const [employees, setEmployees] = useState<EmployeeProfile[]>([]);
  const [selectedEmployee, setSelectedEmployee] = useState<string>('');
  const [viewMonth, setViewMonth] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });

  useEffect(() => {
    const fetchEmployees = async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('user_id, name, sector');
      if (!error && data) {
        setEmployees(data);
      }
    };
    fetchEmployees();
  }, []);

  const startDate = `${viewMonth.year}-${String(viewMonth.month + 1).padStart(2, '0')}-01`;
  const endDate = new Date(viewMonth.year, viewMonth.month + 1, 0).toISOString().split('T')[0];

  const employeeFilter = selectedEmployee === 'all' ? '' : selectedEmployee;

  const filteredRecords = records.filter(r => {
    const inMonth = r.date >= startDate && r.date <= endDate;
    const matchesUser = !employeeFilter || (r as any).userId === employeeFilter;
    return inMonth && matchesUser;
  }).sort((a, b) => a.date.localeCompare(b.date));

  const totalMinutes = filteredRecords.reduce((sum, r) => sum + r.totalMinutes, 0);

  const getEmployeeName = (userId: string) => {
    return employees.find(e => e.user_id === userId)?.name || 'Desconhecido';
  };

  const handleDelete = (id: string) => {
    onDelete(id);
    toast.success('Registro excluído pelo administrador');
  };

  return (
    <Card className="shadow-card border-primary/20">
      <CardHeader className="pb-4">
        <CardTitle className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-primary/10">
            <Shield className="h-5 w-5 text-primary" />
          </div>
          <span>Painel Administrativo</span>
          <Badge variant="outline" className="ml-auto text-xs">Admin</Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <label className="text-sm font-medium text-muted-foreground flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5" /> Funcionário
            </label>
            <Select value={selectedEmployee} onValueChange={setSelectedEmployee}>
              <SelectTrigger>
                <SelectValue placeholder="Todos os funcionários" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os funcionários</SelectItem>
                {employees.map(e => (
                  <SelectItem key={e.user_id} value={e.user_id}>
                    {e.name} — {sectorLabels[e.sector] || e.sector}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <MonthSelector
            year={viewMonth.year}
            month={viewMonth.month}
            onChange={(year, month) => setViewMonth({ year, month })}
          />
        </div>

        <div className="p-3 rounded-lg bg-muted/50 flex items-center justify-between">
          <span className="text-sm text-muted-foreground">Total no período:</span>
          <span className="font-bold text-primary">{formatMinutesToTime(totalMinutes)}</span>
        </div>

        {filteredRecords.length === 0 ? (
          <p className="text-center text-muted-foreground py-6 text-sm">Nenhum registro encontrado.</p>
        ) : (
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {filteredRecords.map(record => (
              <div key={record.id} className="flex items-center justify-between p-3 rounded-lg border bg-card hover:bg-muted/30 transition-colors">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-medium">{record.date}</span>
                    {!selectedEmployee && (
                      <span className="text-xs text-muted-foreground">
                        {getEmployeeName((record as any).userId)}
                      </span>
                    )}
                    <Badge variant="secondary" className={`text-xs ${DAY_TYPE_COLORS[record.dayType]}`}>
                      {DAY_TYPE_LABELS[record.dayType]}
                    </Badge>
                  </div>
                  <div className="text-xs text-muted-foreground mt-1">
                    {record.entry1 && `${record.entry1} - ${record.exit1}`}
                    {record.entry2 && ` | ${record.entry2} - ${record.exit2}`}
                    {' · '}{formatMinutesToTime(record.totalMinutes)}
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-destructive hover:text-destructive"
                  onClick={() => handleDelete(record.id)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
