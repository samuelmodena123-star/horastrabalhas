import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, Pencil, Trash2, Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Employee, SECTOR_LABELS } from '@/hooks/useEmployees';
import { bulkShiftTargets, filterBySector, SectorFilter, sectorFilterOptions } from '@/utils/sectorFilter';
import { ScheduleOverride, ScheduleTemplate, ScheduleTemplateDay, useScheduleAdmin } from '@/hooks/useScheduleAdmin';
import { mondayOf, saturdaysOfMonth, scheduledDayMinutes } from '@/utils/schedule';
import { formatMinutesToTime, getTodayDate } from '@/utils/timeUtils';
import { fmtDateBR } from '@/utils/mirrorUtils';
import { toast } from 'sonner';
import { HelpTip } from '@/components/HelpTip';
import { cn } from '@/lib/utils';
import { ScheduleRequestsManager } from './ScheduleRequestsManager';

const WEEKDAY_NAMES = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const NO_SCHEDULE = 'regra-geral';

interface Props {
  employees: Employee[];
  reloadEmployees: () => void;
}

const lastDayOfMonth = (year: number, month: number) => {
  const d = new Date(year, month + 1, 0);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const firstDayOfMonth = (year: number, month: number) => `${year}-${String(month + 1).padStart(2, '0')}-01`;
const weeklyMinutes = (t: { days: ScheduleTemplateDay[] }) => t.days.reduce((s, d) => s + scheduledDayMinutes(d), 0);

export function SchedulesManager({ employees, reloadEmployees }: Props) {
  const today = getTodayDate();
  const [year, setYear] = useState(() => Number(today.slice(0, 4)));
  const [month, setMonth] = useState(() => Number(today.slice(5, 7)) - 1);

  const saturdays = useMemo(() => saturdaysOfMonth(year, month), [year, month]);
  // A semana do primeiro sábado pode começar no mês anterior.
  const from = saturdays.length ? mondayOf(saturdays[0]) : firstDayOfMonth(year, month);
  const to = lastDayOfMonth(year, month);
  const admin = useScheduleAdmin(from < firstDayOfMonth(year, month) ? from : firstDayOfMonth(year, month), to);
  const allActive = employees.filter(e => e.active && e.approvalStatus === 'aprovado');
  // Filtro por função: vale para o plantão e para os ajustes de dia.
  const [sector, setSector] = useState<SectorFilter>('todos');
  const active = filterBySector(allActive, sector);

  const moveMonth = (delta: number) => {
    const d = new Date(year, month + delta, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth());
  };

  const templateName = (id: string | null) => admin.templates.find(t => t.id === id)?.name;
  const shiftTemplate = admin.templates.find(t => t.id === admin.shiftTemplateId);

  return (
    <>
    {admin.loadError && (
      <p className="mb-4 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">{admin.loadError}</p>
    )}
    <div className="mb-4"><ScheduleRequestsManager employees={employees} /></div>
    <Tabs defaultValue="plantao" className="space-y-4">
      <TabsList>
        <TabsTrigger value="plantao">Plantão do mês</TabsTrigger>
        <TabsTrigger value="ajustes">Ajustes de dia</TabsTrigger>
        <TabsTrigger value="modelos">Modelos</TabsTrigger>
      </TabsList>

      <div className="flex items-center gap-2">
        <Button variant="outline" size="icon" onClick={() => moveMonth(-1)} aria-label="Mês anterior"><ChevronLeft className="h-4 w-4" /></Button>
        <span className="min-w-40 text-center font-medium">{MONTHS[month][0].toUpperCase() + MONTHS[month].slice(1)} de {year}</span>
        <Button variant="outline" size="icon" onClick={() => moveMonth(1)} aria-label="Próximo mês"><ChevronRight className="h-4 w-4" /></Button>
      </div>

      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por função">
        {sectorFilterOptions(allActive).map(o => (
          <Button key={o.value} size="sm" variant={sector === o.value ? 'default' : 'outline'} className="h-8"
            aria-pressed={sector === o.value} onClick={() => setSector(o.value)}>
            {o.label} <span className="ml-1 opacity-70">{o.count}</span>
          </Button>
        ))}
      </div>

      <TabsContent value="plantao" className="mt-0 space-y-3">
        <ShiftGrid
          employees={active}
          saturdays={saturdays}
          admin={admin}
          shiftTemplate={shiftTemplate}
          templateName={templateName}
          reloadEmployees={reloadEmployees}
        />
      </TabsContent>

      <TabsContent value="ajustes" className="mt-0">
        <OverridesPanel employees={active} admin={admin} monthStart={firstDayOfMonth(year, month)} monthEnd={to} />
      </TabsContent>

      <TabsContent value="modelos" className="mt-0">
        <TemplatesPanel admin={admin} />
      </TabsContent>
    </Tabs>
    </>
  );
}

type Admin = ReturnType<typeof useScheduleAdmin>;

/** Grade igual à planilha: colaboradores nas linhas, sábados nas colunas. */
function ShiftGrid({ employees, saturdays, admin, shiftTemplate, templateName, reloadEmployees }: {
  employees: Employee[]; saturdays: string[]; admin: Admin; shiftTemplate?: ScheduleTemplate;
  templateName: (id: string | null) => string | undefined; reloadEmployees: () => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const weekOf = (userId: string, saturday: string) =>
    admin.weeks.find(w => w.user_id === userId && w.week_start === mondayOf(saturday));

  const toggle = async (emp: Employee, saturday: string) => {
    if (!shiftTemplate) return toast.error('Defina o modelo de plantão na aba Modelos.');
    const key = `${emp.user_id}|${saturday}`;
    setBusy(key);
    const current = weekOf(emp.user_id, saturday);
    if (current) await admin.clearWeek(emp.user_id, mondayOf(saturday));
    else await admin.setWeek(emp.user_id, mondayOf(saturday), shiftTemplate.id);
    setBusy(null);
  };

  // Marca ou tira o plantão do sábado de todos da lista (respeitando o filtro) numa gravação só.
  const bulk = async (saturday: string, mark: boolean) => {
    if (!shiftTemplate) return toast.error('Defina o modelo de plantão na aba Modelos.');
    const targets = bulkShiftTargets(employees.map(emp => ({
      user_id: emp.user_id,
      worksSaturdayByDefault: !!admin.templates.find(t => t.id === emp.workScheduleId)?.days[6]?.works,
      weekScheduleId: weekOf(emp.user_id, saturday)?.schedule_id ?? null,
    })), shiftTemplate.id, mark);
    if (targets.length === 0) return toast.info(mark ? 'Todos da lista já estão de plantão ou trabalham no sábado pela escala.' : 'Ninguém da lista está de plantão nesse sábado.');
    setBusy(`bulk|${saturday}`);
    if (mark) await admin.setWeekMany(targets, mondayOf(saturday), shiftTemplate.id);
    else await admin.clearWeekMany(targets, mondayOf(saturday));
    setBusy(null);
  };

  const changeDefault = async (emp: Employee, value: string) => {
    if (await admin.setDefaultSchedule(emp.user_id, value === NO_SCHEDULE ? null : value)) reloadEmployees();
  };

  if (employees.length === 0) return <p className="text-sm text-muted-foreground">Nenhum colaborador ativo.</p>;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-1 text-sm text-muted-foreground">
        <span>Clique no sábado para marcar ou tirar o plantão.</span>
        <HelpTip>
          Marcado (<strong>SIM</strong>): a semana inteira passa a seguir
          {' '}<strong>{shiftTemplate?.name ?? 'o modelo de plantão'}</strong>
          {' '}(trabalha no sábado e folga no dia previsto no modelo). Desmarcado (—) volta para a escala padrão do colaborador.
          {' '}<strong>escala</strong>: já trabalha aos sábados pela escala padrão.
        </HelpTip>
      </div>
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50">
            <tr>
              <th className="p-2 text-left font-medium">Colaborador</th>
              <th className="p-2 text-left font-medium">Escala padrão</th>
              {saturdays.map(s => <th key={s} className="p-2 text-center font-medium">{fmtDateBR(s).slice(0, 5)}</th>)}
            </tr>
            {shiftTemplate && employees.length > 1 && (
              <tr className="border-t">
                <td colSpan={2} className="p-2 text-xs text-muted-foreground">Todos da lista ({employees.length})</td>
                {saturdays.map(s => (
                  <td key={s} className="p-1">
                    <div className="flex gap-1 justify-center">
                      <button type="button" disabled={busy !== null} onClick={() => void bulk(s, true)}
                        aria-label={`Marcar plantão de todos em ${fmtDateBR(s)}`}
                        className="rounded bg-primary px-1.5 py-1 text-[10px] font-semibold text-primary-foreground hover:bg-primary/80 disabled:opacity-50">SIM</button>
                      <button type="button" disabled={busy !== null} onClick={() => void bulk(s, false)}
                        aria-label={`Tirar plantão de todos em ${fmtDateBR(s)}`}
                        className="rounded border px-1.5 py-1 text-[10px] font-semibold text-muted-foreground hover:bg-muted disabled:opacity-50">NÃO</button>
                    </div>
                  </td>
                ))}
              </tr>
            )}
          </thead>
          <tbody>
            {employees.map(emp => (
              <tr key={emp.user_id} className="border-t">
                <td className="p-2">
                  <div className="font-medium">{emp.name}</div>
                  {SECTOR_LABELS[emp.sector] && <div className="text-xs text-muted-foreground">{SECTOR_LABELS[emp.sector]}</div>}
                </td>
                <td className="p-2 min-w-56">
                  <Select value={emp.workScheduleId ?? NO_SCHEDULE} onValueChange={v => void changeDefault(emp, v)}>
                    <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NO_SCHEDULE}>Regra geral</SelectItem>
                      {admin.templates.map(t => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </td>
                {saturdays.map(s => {
                  const week = weekOf(emp.user_id, s);
                  // Quem já trabalha aos sábados pela escala padrão (ex.: Opção 2) não precisa de plantão.
                  const defaultTemplate = admin.templates.find(t => t.id === emp.workScheduleId);
                  if (!week && defaultTemplate?.days[6]?.works) {
                    return (
                      <td key={s} className="p-1 text-center">
                        <span title="Trabalha aos sábados pela escala padrão" className="block w-full px-2 py-1.5 text-xs text-muted-foreground">
                          escala
                        </span>
                      </td>
                    );
                  }
                  const isShift = !!week && week.schedule_id === shiftTemplate?.id;
                  const other = week && !isShift ? templateName(week.schedule_id) : undefined;
                  return (
                    <td key={s} className="p-1 text-center">
                      <button
                        type="button"
                        disabled={busy === `${emp.user_id}|${s}`}
                        onClick={() => void toggle(emp, s)}
                        title={other ? `Semana com escala própria: ${other}. Clique para voltar à escala padrão.` : undefined}
                        className={cn(
                          'w-full rounded px-2 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50',
                          // Só o plantão chama atenção (amarelo da marca). "Não" é o normal: fica um traço discreto.
                          isShift ? 'bg-primary text-primary-foreground hover:bg-primary/80'
                            : other ? 'border border-dashed text-foreground hover:bg-muted'
                            : 'text-muted-foreground/60 hover:bg-muted hover:text-foreground',
                        )}
                      >
                        {isShift ? 'SIM' : other ? 'OUTRA' : <><span aria-hidden="true">—</span><span className="sr-only">NÃO</span></>}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const emptyOverride = (date: string): ScheduleOverride => ({
  user_id: '', date, works: false, entry1: '08:00', exit1: '12:00', entry2: '13:36', exit2: '18:00', note: '',
});

/** Exceções de um dia: folga extra, troca de folga, horário diferente. */
function OverridesPanel({ employees, admin, monthStart, monthEnd }: {
  employees: Employee[]; admin: Admin; monthStart: string; monthEnd: string;
}) {
  const [draft, setDraft] = useState<ScheduleOverride>(() => emptyOverride(getTodayDate()));
  const [lunch, setLunch] = useState(true);
  const names = new Map(employees.map(e => [e.user_id, e.name]));
  // Só os ajustes de quem está no filtro de função.
  const list = admin.overrides.filter(o => o.date >= monthStart && o.date <= monthEnd && names.has(o.user_id));

  const save = async () => {
    if (!draft.user_id) return toast.error('Selecione o colaborador.');
    if (!draft.date) return toast.error('Informe a data.');
    const override: ScheduleOverride = draft.works
      ? { ...draft, entry2: lunch ? draft.entry2 : null, exit2: lunch ? draft.exit2 : null, note: draft.note?.trim() || null }
      : { ...draft, entry1: null, exit1: null, entry2: null, exit2: null, note: draft.note?.trim() || null };
    if (await admin.saveOverride(override)) setDraft(d => ({ ...emptyOverride(d.date), user_id: d.user_id }));
  };

  const time = (field: 'entry1' | 'exit1' | 'entry2' | 'exit2', label: string) => (
    <div className="space-y-1">
      <Label className="text-xs">{label}</Label>
      <Input type="time" value={draft[field] ?? ''} onChange={e => setDraft({ ...draft, [field]: e.target.value })} />
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="space-y-3 rounded-lg border p-4">
        <p className="text-sm text-muted-foreground">O ajuste vale só para aquele dia e tem prioridade sobre o plantão e a escala padrão.</p>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1">
            <Label className="text-xs">Colaborador</Label>
            <Select value={draft.user_id} onValueChange={v => setDraft({ ...draft, user_id: v })}>
              <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
              <SelectContent>{employees.map(e => <SelectItem key={e.user_id} value={e.user_id}>{e.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Data</Label>
            <Input type="date" value={draft.date} onChange={e => setDraft({ ...draft, date: e.target.value })} />
          </div>
          <div className="flex items-end gap-2 pb-2">
            <Switch id="override-works" checked={draft.works} onCheckedChange={v => setDraft({ ...draft, works: v })} />
            <Label htmlFor="override-works">{draft.works ? 'Trabalha neste dia' : 'Folga neste dia'}</Label>
          </div>
        </div>
        {draft.works && (
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Switch id="override-lunch" checked={lunch} onCheckedChange={setLunch} />
              <Label htmlFor="override-lunch" className="text-sm">Com almoço (4 batidas)</Label>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {time('entry1', 'Entrada')}
              {time('exit1', lunch ? 'Saída almoço' : 'Saída')}
              {lunch && time('entry2', 'Retorno almoço')}
              {lunch && time('exit2', 'Saída')}
            </div>
            <p className="text-xs text-muted-foreground">
              Jornada: {formatMinutesToTime(scheduledDayMinutes({ ...draft, entry2: lunch ? draft.entry2 : null, exit2: lunch ? draft.exit2 : null }))}
            </p>
          </div>
        )}
        <div className="space-y-1">
          <Label className="text-xs">Observação (opcional)</Label>
          <Input value={draft.note ?? ''} maxLength={200} placeholder="Ex.: troca de folga" onChange={e => setDraft({ ...draft, note: e.target.value })} />
        </div>
        <Button onClick={() => void save()}><Plus className="mr-1 h-4 w-4" />Salvar ajuste</Button>
      </div>

      {list.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum ajuste neste mês.</p> : (
        <div className="divide-y rounded-lg border">
          {list.map(o => (
            <div key={`${o.user_id}|${o.date}`} className="flex items-center justify-between gap-3 p-3 text-sm">
              <div className="min-w-0">
                <span className="font-medium">{fmtDateBR(o.date)}</span> · {names.get(o.user_id) ?? 'Colaborador'}
                {' · '}{o.works ? `${o.entry1}–${o.exit1}${o.entry2 ? ` / ${o.entry2}–${o.exit2}` : ''}` : <Badge variant="secondary">Folga</Badge>}
                {o.note && <span className="text-muted-foreground"> · {o.note}</span>}
              </div>
              <Button variant="ghost" size="icon" aria-label="Remover ajuste" onClick={() => void admin.deleteOverride(o.user_id, o.date)}>
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const blankTemplate = (): { id?: string; name: string; days: ScheduleTemplateDay[] } => ({
  name: '',
  days: Array.from({ length: 7 }, (_, weekday) => ({
    weekday, works: weekday >= 1 && weekday <= 5,
    entry1: weekday >= 1 && weekday <= 5 ? '08:00' : null, exit1: weekday >= 1 && weekday <= 5 ? '12:00' : null,
    entry2: weekday >= 1 && weekday <= 5 ? '13:36' : null, exit2: weekday >= 1 && weekday <= 5 ? '18:00' : null,
  })),
});

/** Modelos de escala: os dias da semana e horários de cada um. */
function TemplatesPanel({ admin }: { admin: Admin }) {
  const [editing, setEditing] = useState<ReturnType<typeof blankTemplate> | null>(null);

  const setDay = (weekday: number, patch: Partial<ScheduleTemplateDay>) => {
    if (!editing) return;
    setEditing({ ...editing, days: editing.days.map(d => d.weekday === weekday ? { ...d, ...patch } : d) });
  };

  const save = async () => {
    if (!editing) return;
    if (!editing.name.trim()) return toast.error('Dê um nome ao modelo.');
    for (const d of editing.days.filter(x => x.works)) {
      if (!d.entry1 || !d.exit1) return toast.error(`${WEEKDAY_NAMES[d.weekday]}: informe entrada e saída.`);
      if (scheduledDayMinutes(d) <= 0) return toast.error(`${WEEKDAY_NAMES[d.weekday]}: horários fora de ordem.`);
      if (!!d.entry2 !== !!d.exit2) return toast.error(`${WEEKDAY_NAMES[d.weekday]}: preencha o retorno e a saída do almoço, ou nenhum dos dois.`);
    }
    if (await admin.saveTemplate({ ...editing, name: editing.name.trim() })) setEditing(null);
  };

  return (
    <div className="space-y-3">
      <Button onClick={() => setEditing(blankTemplate())}><Plus className="mr-1 h-4 w-4" />Novo modelo</Button>
      <div className="grid gap-3 md:grid-cols-2">
        {admin.templates.map(t => (
          <div key={t.id} className="space-y-2 rounded-lg border p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-medium">{t.name}</p>
                <p className="text-xs text-muted-foreground">{formatMinutesToTime(weeklyMinutes(t))} por semana</p>
              </div>
              <div className="flex gap-1">
                <Button variant="ghost" size="icon" aria-label="Editar modelo" onClick={() => setEditing({ id: t.id, name: t.name, days: t.days })}><Pencil className="h-4 w-4" /></Button>
                <Button variant="ghost" size="icon" aria-label="Excluir modelo" onClick={() => {
                  if (window.confirm(`Excluir "${t.name}"? Quem usa este modelo volta para a regra geral.`)) void admin.deleteTemplate(t.id);
                }}><Trash2 className="h-4 w-4 text-destructive" /></Button>
              </div>
            </div>
            <ul className="space-y-0.5 text-xs">
              {t.days.map(d => (
                <li key={d.weekday} className="flex justify-between">
                  <span>{WEEKDAY_NAMES[d.weekday]}</span>
                  <span className={d.works ? '' : 'text-muted-foreground'}>
                    {d.works ? `${d.entry1}–${d.exit1}${d.entry2 ? ` / ${d.entry2}–${d.exit2}` : ''} · ${formatMinutesToTime(scheduledDayMinutes(d))}` : 'Folga'}
                  </span>
                </li>
              ))}
            </ul>
            {admin.shiftTemplateId === t.id
              ? <Badge className="gap-1"><Star className="h-3 w-3" />Modelo de plantão</Badge>
              : <Button variant="outline" size="sm" onClick={() => void admin.setShiftTemplate(t.id)}>Usar no plantão de sábado</Button>}
          </div>
        ))}
      </div>

      <Dialog open={!!editing} onOpenChange={open => !open && setEditing(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>{editing?.id ? 'Editar modelo' : 'Novo modelo'}</DialogTitle></DialogHeader>
          {editing && (
            <div className="space-y-3">
              <div className="space-y-1">
                <Label>Nome</Label>
                <Input value={editing.name} maxLength={80} onChange={e => setEditing({ ...editing, name: e.target.value })} placeholder="Ex.: Opção 3 · Quarta a domingo" />
              </div>
              <div className="space-y-2">
                {editing.days.map(d => (
                  <div key={d.weekday} className="grid grid-cols-[6rem_auto_1fr] items-center gap-2">
                    <span className="text-sm">{WEEKDAY_NAMES[d.weekday]}</span>
                    <Switch checked={d.works} aria-label={`Trabalha ${WEEKDAY_NAMES[d.weekday]}`} onCheckedChange={v => setDay(d.weekday, v
                      ? { works: true, entry1: d.entry1 ?? '08:00', exit1: d.exit1 ?? '12:00', entry2: d.entry2 ?? '13:36', exit2: d.exit2 ?? '18:00' }
                      : { works: false })} />
                    {d.works ? (
                      <div className="grid grid-cols-4 gap-1">
                        {(['entry1', 'exit1', 'entry2', 'exit2'] as const).map(f => (
                          <Input key={f} type="time" className="h-8 px-1 text-xs" value={d[f] ?? ''}
                            aria-label={`${WEEKDAY_NAMES[d.weekday]} ${f}`}
                            onChange={e => setDay(d.weekday, { [f]: e.target.value || null })} />
                        ))}
                      </div>
                    ) : <span className="text-sm text-muted-foreground">Folga</span>}
                  </div>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                Horários: entrada, saída para o almoço, retorno, saída. Para jornada sem almoço, deixe os dois últimos vazios.
                {' '}Total: <strong>{formatMinutesToTime(weeklyMinutes(editing))}</strong> por semana.
              </p>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>Cancelar</Button>
            <Button onClick={() => void save()}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
