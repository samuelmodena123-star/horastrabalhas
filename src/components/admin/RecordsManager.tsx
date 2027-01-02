import { RecordHistory } from '@/components/RecordHistory';
import { Textarea } from '@/components/ui/textarea';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { TimeRecord, DayType, DAY_TYPE_LABELS, DAY_TYPE_COLORS } from '@/types/timeRecord';
import { Employee, SECTOR_LABELS } from '@/hooks/useEmployees';
import {
  formatMinutesToTime, getPayrollPeriod, getPayrollPeriodForDate,
  getTodayDate,
  calculateWorkedMinutes, formatShortDate, getDayOfWeek,
} from '@/utils/timeUtils';
import { PayrollPeriodSelector } from '../PayrollPeriodSelector';
import { useScheduleDays } from '@/hooks/useScheduleDays';
import { buildMirrorRows, mirrorTotals, WEEKDAYS } from '@/utils/mirrorUtils';

/** "Seg 23/11" em vez de "2026-11-23". */
const shortDay = (date: string) => `${WEEKDAYS[getDayOfWeek(date)]} ${formatShortDate(date)}`;
import { toast } from 'sonner';
import {
  Search, Pencil, Trash2, Plus, ArrowLeft, ChevronRight, Clock,
  TrendingUp, TrendingDown, CheckCircle2, Users,
} from 'lucide-react';

interface Props {
  employees: Employee[];
  records: TimeRecord[];
  onUpdate: (id: string, updates: Partial<TimeRecord>) => void;
  onDelete: (id: string) => void;
  onReload: () => void;
}

const emptyDraft = {
  date: getTodayDate(),
  dayType: 'work' as DayType,
  entry1: '',
  exit1: '',
  entry2: '',
  exit2: '',
  observation: '',
  justification: '',
};

export function RecordsManager({ employees, records, onUpdate, onDelete, onReload }: Props) {
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Employee | null>(null);
  const [editing, setEditing] = useState<TimeRecord | null>(null);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState(emptyDraft);
  const [period, setPeriod] = useState(() => getPayrollPeriodForDate(getTodayDate()));

  const { start, end } = getPayrollPeriod(period.year, period.month);
  const today = getTodayDate();
  // Esperado de cada colaborador no período, pela escala dele (sem escala: regra geral da jornada vigente).
  const { forUser: scheduleFor } = useScheduleDays(start, end, 'team');

  const stats = useMemo(() => employees.map(emp => {
    const own = records.filter(r => r.userId === emp.user_id && r.date >= start && r.date <= end);
    // Mesma conta do Espelho: só cobra os dias até hoje e a partir do início da contagem.
    // (Antes somava o esperado do período inteiro, inclusive os dias que ainda não chegaram.)
    const t = mirrorTotals(buildMirrorRows(own, start, end, today, emp.saturdayCompensation, scheduleFor(emp.user_id)));
    return { ...emp, total: t.worked, expectedTotal: t.expected, balance: t.balance, records: own };
  }), [employees, records, start, end, today, scheduleFor]);

  const filtered = stats.filter(e =>
    e.name.toLowerCase().includes(search.toLowerCase()) ||
    (SECTOR_LABELS[e.sector] || e.sector).toLowerCase().includes(search.toLowerCase()));

  const current = selected ? stats.find(s => s.user_id === selected.user_id) : null;

  const handleSaveEdit = () => {
    if (!editing) return;
    onUpdate(editing.id, {
      date: editing.date,
      dayType: editing.dayType,
      entry1: editing.entry1,
      exit1: editing.exit1,
      entry2: editing.entry2,
      exit2: editing.exit2,
      observation: editing.observation || '',
      justification: editing.justification || '',
    });
    toast.success('Registro atualizado');
    setEditing(null);
  };

  const handleCreate = async () => {
    if (!selected) return;
    const total = calculateWorkedMinutes(draft);
    const { error } = await supabase.from('time_records').insert({
      user_id: selected.user_id,
      date: draft.date,
      day_type: draft.dayType,
      entry1: draft.entry1 || null,
      exit1: draft.exit1 || null,
      entry2: draft.entry2 || null,
      exit2: draft.exit2 || null,
      total_minutes: total,
      observation: draft.observation || null,
      justification: draft.justification || null,
    });
    if (error) {
      toast.error('Não foi possível lançar o registro');
      return;
    }
    toast.success('Registro lançado');
    setCreating(false);
    setDraft(emptyDraft);
    onReload();
  };

  return (
    <div className="space-y-4">
      <div className="rounded-lg border bg-muted/30 p-3">
        <PayrollPeriodSelector
          year={period.year}
          month={period.month}
          onChange={(year, month) => setPeriod({ year, month })}
        />
        <div className="text-xs text-muted-foreground mt-2">
          A carga esperada de cada colaborador segue a escala dele.
        </div>
      </div>

      {!selected ? (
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
          <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
            <Users className="h-4 w-4" /> Colaboradores ({filtered.length})
          </div>
          <div className="grid gap-2 lg:grid-cols-2">
            {filtered.map(emp => {
              const positive = emp.balance >= 0;
              return (
                <button
                  key={emp.user_id}
                  onClick={() => setSelected(emp)}
                  className="w-full text-left p-3 rounded-lg border bg-card hover:bg-muted/50 hover:border-primary/40 transition-all group"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-medium truncate">{emp.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {SECTOR_LABELS[emp.sector] || emp.sector} · {emp.records.length} registros
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <div className="num text-sm font-semibold">
                          {formatMinutesToTime(emp.total)}
                        </div>
                        {emp.hourTracking === false ? (
                          <div className="text-xs text-muted-foreground">Ponto livre</div>
                        ) : <div className={`num text-xs flex items-center gap-1 justify-end ${
                          emp.balance === 0 ? 'text-muted-foreground' : positive ? 'text-success' : 'text-destructive'
                        }`}>
                          {emp.balance === 0 ? <CheckCircle2 className="h-3 w-3" />
                            : positive ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                          {positive ? '+' : '-'}{formatMinutesToTime(Math.abs(emp.balance))}
                        </div>}
                      </div>
                      <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-primary" />
                    </div>
                  </div>
                </button>
              );
            })}
            {filtered.length === 0 && (
              <p className="text-center text-muted-foreground py-6 text-sm">Nenhum colaborador encontrado.</p>
            )}
          </div>
        </>
      ) : (
        <>
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <Button variant="ghost" size="sm" onClick={() => setSelected(null)} className="gap-1.5">
              <ArrowLeft className="h-4 w-4" /> Voltar
            </Button>
            <div className="flex items-center gap-3">
              <div className="text-right">
                <div className="font-semibold">{selected.name}</div>
                <div className="text-xs text-muted-foreground">{SECTOR_LABELS[selected.sector] || selected.sector}</div>
              </div>
              <Button size="sm" className="gap-1.5" onClick={() => { setDraft(emptyDraft); setCreating(true); }}>
                <Plus className="h-4 w-4" /> Lançar ponto
              </Button>
            </div>
          </div>

          {current && (
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-lg border bg-card p-3">
                <div className="text-xs text-muted-foreground">Trabalhado</div>
                <div className="num text-lg font-semibold">{formatMinutesToTime(current.total)}</div>
              </div>
              <div className="rounded-lg border bg-card p-3">
                <div className="text-xs text-muted-foreground">Esperado</div>
                <div className="num text-lg font-semibold">{formatMinutesToTime(current.expectedTotal)}</div>
              </div>
              <div className={`rounded-lg border p-3 ${current.balance >= 0 ? 'bg-success/10 border-success/30' : 'bg-destructive/10 border-destructive/30'}`}>
                <div className="text-xs text-muted-foreground">Saldo</div>
                <div className={`num text-lg font-semibold ${current.balance >= 0 ? 'text-success' : 'text-destructive'}`}>
                  {current.balance >= 0 ? '+' : '-'}{formatMinutesToTime(Math.abs(current.balance))}
                </div>
              </div>
            </div>
          )}

          <div className="grid gap-2 lg:grid-cols-2">
            {current?.records.length === 0 ? (
              <p className="text-center text-muted-foreground py-6 text-sm lg:col-span-2">Nenhum registro neste período.</p>
            ) : current?.records.map(record => (
              <div key={record.id} className="flex items-center justify-between p-3 rounded-lg border bg-card">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="num text-sm font-medium">{shortDay(record.date)}</span>
                    <Badge variant="secondary" className={`text-xs ${DAY_TYPE_COLORS[record.dayType]}`}>
                      {DAY_TYPE_LABELS[record.dayType]}
                    </Badge>
                  </div>
                  <div className="text-xs text-muted-foreground mt-1">
                    {record.entry1 && `${record.entry1} - ${record.exit1 || '--'}`}
                    {record.entry2 && ` | ${record.entry2} - ${record.exit2 || '--'}`}
                    {' · '}<span className="font-semibold text-foreground">{formatMinutesToTime(record.totalMinutes)}</span>
                  </div>
                  {record.observation && <p className="text-xs text-muted-foreground mt-1 break-words">Observação: {record.observation}</p>}
                </div>
                <div className="flex items-center gap-1">
                  {selected && <RecordHistory userId={selected.user_id} date={record.date} />}
                  <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Editar ponto de ${shortDay(record.date)}`} onClick={() => setEditing({ ...record })}>
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost" size="icon"
                    className="h-8 w-8 text-destructive hover:text-destructive"
                    onClick={() => { onDelete(record.id); toast.success('Registro excluído'); }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Editar */}
      <Dialog open={!!editing} onOpenChange={open => !open && setEditing(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Editar registro · {editing ? shortDay(editing.date) : ''}</DialogTitle></DialogHeader>
          {editing && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs">Data</Label>
                  <Input type="date" value={editing.date} onChange={e => setEditing({ ...editing, date: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Tipo de dia</Label>
                  <Select value={editing.dayType} onValueChange={(v: DayType) => setEditing({ ...editing, dayType: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {Object.entries(DAY_TYPE_LABELS).map(([k, v]) => (
                        <SelectItem key={k} value={k}>{v}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Entrada 1</Label>
                  <Input type="time" value={editing.entry1 || ''} onChange={e => setEditing({ ...editing, entry1: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Saída 1</Label>
                  <Input type="time" value={editing.exit1 || ''} onChange={e => setEditing({ ...editing, exit1: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Entrada 2</Label>
                  <Input type="time" value={editing.entry2 || ''} onChange={e => setEditing({ ...editing, entry2: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Saída 2</Label>
                  <Input type="time" value={editing.exit2 || ''} onChange={e => setEditing({ ...editing, exit2: e.target.value })} />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Observação do administrador</Label>
                <Input value={editing.observation || ''} onChange={e => setEditing({ ...editing, observation: e.target.value })} placeholder="Observação sobre este ponto" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Justificativa (falta / saída antecipada / atraso)</Label>
                <Textarea value={editing.justification || ''} onChange={e => setEditing({ ...editing, justification: e.target.value })} placeholder="Somente o administrador pode justificar. Dias justificados não perdem pontos." />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>Cancelar</Button>
            <Button onClick={handleSaveEdit}>Salvar alterações</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Lançar novo */}
      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Lançar ponto · {selected?.name}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Data</Label>
                <Input type="date" value={draft.date} onChange={e => setDraft({ ...draft, date: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Tipo de dia</Label>
                <Select value={draft.dayType} onValueChange={(v: DayType) => setDraft({ ...draft, dayType: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(DAY_TYPE_LABELS).map(([k, v]) => (
                      <SelectItem key={k} value={k}>{v}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Entrada 1</Label>
                <Input type="time" value={draft.entry1} onChange={e => setDraft({ ...draft, entry1: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Saída 1</Label>
                <Input type="time" value={draft.exit1} onChange={e => setDraft({ ...draft, exit1: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Entrada 2</Label>
                <Input type="time" value={draft.entry2} onChange={e => setDraft({ ...draft, entry2: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Saída 2</Label>
                <Input type="time" value={draft.exit2} onChange={e => setDraft({ ...draft, exit2: e.target.value })} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Observação do administrador</Label>
              <Input value={draft.observation} onChange={e => setDraft({ ...draft, observation: e.target.value })} placeholder="Opcional" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Justificativa (falta / saída antecipada / atraso)</Label>
              <Textarea value={draft.justification} onChange={e => setDraft({ ...draft, justification: e.target.value })} placeholder="Para falta, lance o dia sem horários e justifique aqui." />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreating(false)}>Cancelar</Button>
            <Button onClick={handleCreate}>Lançar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
