import { useState, useEffect, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { supabase } from '@/integrations/supabase/client';
import { TimeRecord, DAY_TYPE_LABELS, DAY_TYPE_COLORS } from '@/types/timeRecord';
import {
  formatMinutesToTime,
  getPayrollPeriod,
  getPayrollPeriodForDate,
  countBusinessDaysInRange,
  getExpectedMinutesForDay,
} from '@/utils/timeUtils';
import {
  Shield, Users, Trash2, Pencil, ChevronRight, ArrowLeft,
  TrendingUp, TrendingDown, CheckCircle2, Search, Clock,
} from 'lucide-react';
import { PayrollPeriodSelector } from './PayrollPeriodSelector';
import { toast } from 'sonner';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';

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
  const [search, setSearch] = useState('');
  const [selectedEmployee, setSelectedEmployee] = useState<EmployeeProfile | null>(null);
  const [editing, setEditing] = useState<TimeRecord | null>(null);
  const [viewMonth, setViewMonth] = useState(() => getPayrollPeriodForDate(
    new Date().toISOString().split('T')[0]
  ));

  useEffect(() => {
    supabase.from('profiles').select('user_id, name, sector').then(({ data, error }) => {
      if (!error && data) setEmployees(data);
    });
  }, []);

  const { start: periodStart, end: periodEnd } = getPayrollPeriod(viewMonth.year, viewMonth.month);
  const { workDays: expectedWorkDays, saturdays: expectedSaturdays } =
    countBusinessDaysInRange(periodStart, periodEnd);
  const expectedTotalMinutes =
    expectedWorkDays * getExpectedMinutesForDay('work') +
    expectedSaturdays * getExpectedMinutesForDay('saturday');

  // Calcula totais e saldo por funcionário no período
  const employeeStats = useMemo(() => {
    return employees.map(emp => {
      const empRecords = records.filter(r =>
        (r as any).userId === emp.user_id &&
        r.date >= periodStart && r.date <= periodEnd
      );
      const total = empRecords.reduce((s, r) => s + r.totalMinutes, 0);
      const balance = total - expectedTotalMinutes;
      const daysRegistered = empRecords.length;
      return { ...emp, total, balance, daysRegistered, records: empRecords };
    });
  }, [employees, records, periodStart, periodEnd, expectedTotalMinutes]);

  const filteredStats = employeeStats.filter(e =>
    e.name.toLowerCase().includes(search.toLowerCase()) ||
    sectorLabels[e.sector]?.toLowerCase().includes(search.toLowerCase())
  );

  const handleDelete = (id: string) => {
    onDelete(id);
    toast.success('Registro excluído pelo administrador');
  };

  const handleSaveEdit = () => {
    if (!editing) return;
    onUpdate(editing.id, {
      dayType: editing.dayType,
      entry1: editing.entry1,
      exit1: editing.exit1,
      entry2: editing.entry2,
      exit2: editing.exit2,
      observation: editing.observation,
    });
    toast.success('Registro atualizado');
    setEditing(null);
  };

  const selectedStats = selectedEmployee
    ? employeeStats.find(e => e.user_id === selectedEmployee.user_id)
    : null;

  return (
    <Card className="shadow-card border-primary/20">
      <CardHeader className="pb-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <CardTitle className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-primary/10">
              <Shield className="h-5 w-5 text-primary" />
            </div>
            <span>Painel Administrativo</span>
            <Badge variant="outline" className="text-xs">Admin</Badge>
          </CardTitle>
          <div className="text-xs text-muted-foreground">
            Carga esperada: <span className="font-semibold text-foreground">{formatMinutesToTime(expectedTotalMinutes)}</span>
            {' · '}{expectedWorkDays} dias úteis + {expectedSaturdays} sáb.
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="rounded-lg border bg-muted/30 p-3">
          <PayrollPeriodSelector
            year={viewMonth.year}
            month={viewMonth.month}
            onChange={(year, month) => setViewMonth({ year, month })}
          />
        </div>

        {!selectedEmployee ? (
          <>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar colaborador..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                <Users className="h-4 w-4" />
                <span>Colaboradores ({filteredStats.length})</span>
              </div>

              {filteredStats.length === 0 ? (
                <p className="text-center text-muted-foreground py-6 text-sm">
                  Nenhum colaborador encontrado.
                </p>
              ) : (
                <div className="space-y-2 max-h-[480px] overflow-y-auto pr-1">
                  {filteredStats.map(emp => {
                    const isPositive = emp.balance >= 0;
                    return (
                      <button
                        key={emp.user_id}
                        onClick={() => setSelectedEmployee(emp)}
                        className="w-full text-left p-3 rounded-lg border bg-card hover:bg-muted/50 hover:border-primary/40 transition-all group"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <div className="font-medium truncate">{emp.name}</div>
                            <div className="text-xs text-muted-foreground">
                              {sectorLabels[emp.sector] || emp.sector} · {emp.daysRegistered} registros
                            </div>
                          </div>
                          <div className="flex items-center gap-3">
                            <div className="text-right">
                              <div className="text-sm font-semibold flex items-center gap-1.5">
                                <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                                {formatMinutesToTime(emp.total)}
                              </div>
                              <div className={`text-xs flex items-center gap-1 justify-end ${
                                emp.balance === 0 ? 'text-muted-foreground' :
                                isPositive ? 'text-success' : 'text-destructive'
                              }`}>
                                {emp.balance === 0 ? (
                                  <CheckCircle2 className="h-3 w-3" />
                                ) : isPositive ? (
                                  <TrendingUp className="h-3 w-3" />
                                ) : (
                                  <TrendingDown className="h-3 w-3" />
                                )}
                                <span>
                                  {isPositive ? '+' : '-'}{formatMinutesToTime(Math.abs(emp.balance))}
                                </span>
                              </div>
                            </div>
                            <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-primary transition-colors" />
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setSelectedEmployee(null)}
                className="gap-1.5"
              >
                <ArrowLeft className="h-4 w-4" /> Voltar
              </Button>
              <div className="text-right">
                <div className="font-semibold">{selectedEmployee.name}</div>
                <div className="text-xs text-muted-foreground">
                  {sectorLabels[selectedEmployee.sector]}
                </div>
              </div>
            </div>

            {selectedStats && (
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-lg border bg-card p-3">
                  <div className="text-xs text-muted-foreground">Trabalhado</div>
                  <div className="text-lg font-bold text-primary">
                    {formatMinutesToTime(selectedStats.total)}
                  </div>
                </div>
                <div className="rounded-lg border bg-card p-3">
                  <div className="text-xs text-muted-foreground">Esperado</div>
                  <div className="text-lg font-bold">
                    {formatMinutesToTime(expectedTotalMinutes)}
                  </div>
                </div>
                <div className={`rounded-lg border p-3 ${
                  selectedStats.balance >= 0 ? 'bg-success/10 border-success/30' : 'bg-destructive/10 border-destructive/30'
                }`}>
                  <div className="text-xs text-muted-foreground">Saldo</div>
                  <div className={`text-lg font-bold ${
                    selectedStats.balance >= 0 ? 'text-success' : 'text-destructive'
                  }`}>
                    {selectedStats.balance >= 0 ? '+' : '-'}
                    {formatMinutesToTime(Math.abs(selectedStats.balance))}
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-2 max-h-[400px] overflow-y-auto pr-1">
              {selectedStats?.records.length === 0 ? (
                <p className="text-center text-muted-foreground py-6 text-sm">
                  Nenhum registro neste período.
                </p>
              ) : (
                selectedStats?.records.map(record => (
                  <div
                    key={record.id}
                    className="flex items-center justify-between p-3 rounded-lg border bg-card hover:bg-muted/30 transition-colors"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-medium">{record.date}</span>
                        <Badge variant="secondary" className={`text-xs ${DAY_TYPE_COLORS[record.dayType]}`}>
                          {DAY_TYPE_LABELS[record.dayType]}
                        </Badge>
                      </div>
                      <div className="text-xs text-muted-foreground mt-1">
                        {record.entry1 && `${record.entry1} - ${record.exit1 || '--'}`}
                        {record.entry2 && ` | ${record.entry2} - ${record.exit2 || '--'}`}
                        {' · '}<span className="font-semibold text-foreground">{formatMinutesToTime(record.totalMinutes)}</span>
                      </div>
                      {record.observation && (
                        <div className="text-xs text-muted-foreground mt-1 italic">
                          "{record.observation}"
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => setEditing({ ...record })}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive"
                        onClick={() => handleDelete(record.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        )}
      </CardContent>

      <Dialog open={!!editing} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Editar Registro · {editing?.date}</DialogTitle>
          </DialogHeader>
          {editing && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs">Entrada 1</Label>
                  <Input
                    type="time"
                    value={editing.entry1 || ''}
                    onChange={e => setEditing({ ...editing, entry1: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Saída 1</Label>
                  <Input
                    type="time"
                    value={editing.exit1 || ''}
                    onChange={e => setEditing({ ...editing, exit1: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Entrada 2</Label>
                  <Input
                    type="time"
                    value={editing.entry2 || ''}
                    onChange={e => setEditing({ ...editing, entry2: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Saída 2</Label>
                  <Input
                    type="time"
                    value={editing.exit2 || ''}
                    onChange={e => setEditing({ ...editing, exit2: e.target.value })}
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Observação</Label>
                <Input
                  value={editing.observation || ''}
                  onChange={e => setEditing({ ...editing, observation: e.target.value })}
                  placeholder="Opcional"
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>Cancelar</Button>
            <Button onClick={handleSaveEdit}>Salvar alterações</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
