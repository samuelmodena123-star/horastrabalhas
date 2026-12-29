import { useEffect, useMemo, useState } from 'react';
import { sumApprovedPoints } from '@/utils/taskPoints';
import { Button } from '@/components/ui/button';
import { TimeRecord } from '@/types/timeRecord';
import { Employee, SECTOR_LABELS } from '@/hooks/useEmployees';
import { supabase } from '@/integrations/supabase/client';
import {
  formatMinutesToTime, getPayrollPeriod, getPayrollPeriodForDate, getTodayDate,
} from '@/utils/timeUtils';
import { calculatePayrollHours } from '@/utils/payrollHours';
import { useScheduleDays } from '@/hooks/useScheduleDays';
import { usePayrollSettings } from '@/hooks/usePayrollSettings';
import { evaluatePeriod, GRADE_COLORS } from '@/utils/rankingUtils';
import type { MirrorPerson } from '@/utils/exportReports';
import { fmtBalance, fmtDateBR } from '@/utils/mirrorUtils';
import { PayrollPeriodSelector } from '../PayrollPeriodSelector';
import { FileText, FileSpreadsheet, Download } from 'lucide-react';
import { toast } from 'sonner';
import { describeDbError } from '@/utils/dbErrors';

interface Props {
  employees: Employee[];
  records: TimeRecord[];
}

export function ReportsPanel({ employees, records }: Props) {
  const [period, setPeriod] = useState(() => getPayrollPeriodForDate(getTodayDate()));
  const { start, end } = getPayrollPeriod(period.year, period.month);
  const today = getTodayDate();
  const [tasks, setTasks] = useState<{ assigned_to: string | null; status: string; points: number }[]>([]);
  // Com o módulo desligado, a coluna some da tela e dos arquivos exportados.
  const { modules } = usePayrollSettings();
  const showRanking = modules?.ranking !== false;
  const showTasks = modules?.tasks !== false;

  useEffect(() => {
    supabase.from('tasks').select('assigned_to, status, points').then(({ data, error }) => {
      if (error) toast.error(`Não foi possível carregar as tarefas do relatório. ${describeDbError(error)}`);
      setTasks(data || []);
    });
  }, []);

  // Escala de todos os colaboradores no período (o admin recebe a de todos).
  const { forUser: scheduleFor } = useScheduleDays(start, end, 'team');

  // Só quem está ativo e já aprovado: cadastro aguardando aprovação não entra nos totais.
  // Ponto livre também fica de fora: não tem jornada a cobrar.
  const rows = useMemo(() => employees.filter(e => e.active && e.approvalStatus === 'aprovado' && e.hourTracking !== false).map(e => {
    const own = records.filter(r => r.userId === e.user_id);
    const mine = tasks.filter(t => t.assigned_to === e.user_id);
    const done = mine.filter(t => t.status === 'concluida' || t.status === 'aprovada');
    return {
      ...e, own,
      schedule: scheduleFor(e.user_id),
      hours: calculatePayrollHours(own, start, end, today, e.saturdayCompensation, scheduleFor(e.user_id)),
      result: evaluatePeriod(own, start, end, today, { saturdayCompensation: e.saturdayCompensation, schedule: scheduleFor(e.user_id) }),
      tasks: { open: mine.length - done.length, done: done.length, points: sumApprovedPoints(mine) },
    };
  // Com o ranking ligado, a lista segue a nota; desligado, a nota não aparece e a ordem é por nome.
  }).sort((a, b) => showRanking ? b.result.score - a.result.score : a.name.localeCompare(b.name)), [employees, records, tasks, start, end, today, scheduleFor, showRanking]);

  const totals = useMemo(() => rows.reduce((acc, r) => ({
    worked: acc.worked + r.result.workedMinutes,
    expected: acc.expected + r.result.expectedMinutes,
    late: acc.late + r.result.lateDays,
    missing: acc.missing + r.result.missingDays,
  }), { worked: 0, expected: 0, late: 0, missing: 0 }), [rows]);

  const summary = (): string[][] => [
    ['#', 'Colaborador', 'Setor', 'Trabalhado', 'Esperado', 'Saldo', ...(showRanking ? ['Nota'] : []), 'Atrasos', 'Faltas', ...(showTasks ? ['Tarefas'] : []), 'Normais', 'DSR previsto', 'Extras', 'Feriado 100%'],
    ...rows.map((r, i) => [
      String(i + 1), r.name, SECTOR_LABELS[r.sector] || r.sector,
      formatMinutesToTime(r.result.workedMinutes), formatMinutesToTime(r.result.expectedMinutes),
      fmtBalance(r.result.balanceMinutes), ...(showRanking ? [`${r.result.grade} · ${r.result.score}`] : []),
      String(r.result.lateDays), String(r.result.missingDays), ...(showTasks ? [`${r.tasks.done}/${r.tasks.open + r.tasks.done}`] : []),
      ...[r.hours.normal, r.hours.rest, r.hours.overtime, r.hours.holiday100].map(formatMinutesToTime),
    ]),
  ];

  const people = (): MirrorPerson[] => rows.map(r => ({
    name: r.name, sector: SECTOR_LABELS[r.sector] || r.sector, records: r.own,
    compensation: r.saturdayCompensation, schedule: r.schedule,
    ranking: showRanking ? r.result : undefined, tasks: showTasks ? r.tasks : undefined,
  }));

  const ctx = { start, end, today };
  const closing = fmtDateBR(end);
  const file = `relatorio-geral-${start}-a-${end}`;
  // As bibliotecas de PDF e Excel são grandes: só são baixadas quando alguém exporta.
  const run = async (fn: (lib: typeof import('@/utils/exportReports')) => void | Promise<void>) => {
    if (rows.length === 0) return toast.error('Sem colaboradores no período');
    try { await fn(await import('@/utils/exportReports')); } catch { toast.error('Não foi possível gerar o arquivo'); }
  };

  const balance = totals.worked - totals.expected;
  const stats = [
    { label: 'Trabalhado', value: formatMinutesToTime(totals.worked) },
    { label: 'Esperado', value: formatMinutesToTime(totals.expected) },
    { label: 'Saldo', value: fmtBalance(balance), cls: balance >= 0 ? 'text-success' : 'text-destructive' },
    { label: 'Atrasos / faltas', value: `${totals.late} / ${totals.missing}` },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-3 flex-wrap">
        <div className="space-y-1">
          <h3 className="text-lg font-semibold tracking-normal">Relatório geral</h3>
          <p className="text-xs text-muted-foreground">{fmtDateBR(start)} – {fmtDateBR(end)} · {rows.length} colaboradores</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <PayrollPeriodSelector year={period.year} month={period.month} onChange={(year, month) => setPeriod({ year, month })} />
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 divide-x divide-y md:divide-y-0 rounded-lg border">
        {stats.map(s => (
          <div key={s.label} className="p-4">
            <div className="text-[11px] uppercase tracking-wider text-muted-foreground">{s.label}</div>
            <div className={`text-xl font-semibold tabular-nums mt-1 ${s.cls || ''}`}>{s.value}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        <Button size="sm" className="gap-1.5" onClick={() => run(({ exportMirrorPdf }) => exportMirrorPdf([], ctx, closing, `${file}-resumo`, summary()))}>
          <FileText className="h-4 w-4" /> PDF resumo
        </Button>
        <Button size="sm" variant="outline" className="gap-1.5" onClick={() => run(({ exportMirrorPdf }) => exportMirrorPdf(people(), ctx, closing, file, summary()))}>
          <Download className="h-4 w-4" /> PDF completo (com espelhos)
        </Button>
        <Button size="sm" variant="outline" className="gap-1.5" onClick={() => run(({ exportMirrorExcel }) => exportMirrorExcel(people(), ctx, closing, file, summary()))}>
          <FileSpreadsheet className="h-4 w-4" /> Excel
        </Button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-[11px] uppercase tracking-wider text-muted-foreground">
              <th className="text-left font-medium py-2 pr-2 w-8">#</th>
              <th className="text-left font-medium py-2 px-2">Colaborador</th>
              <th className="text-right font-medium py-2 px-2">Trabalhado</th>
              <th className="text-right font-medium py-2 px-2">Normais</th>
              <th className="text-right font-medium py-2 px-2">DSR previsto</th>
              <th className="text-right font-medium py-2 px-2">Extras</th>
              <th className="text-right font-medium py-2 px-2">Feriado 100%</th>
              <th className="text-right font-medium py-2 px-2">Saldo</th>
              <th className="text-center font-medium py-2 px-2">Atrasos</th>
              {showTasks && <th className="text-center font-medium py-2 px-2">Tarefas</th>}
              {showRanking && <th className="text-right font-medium py-2 pl-2">Nota</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.user_id} className="border-b last:border-0 hover:bg-muted/40 transition-colors">
                <td className="py-3 pr-2 text-muted-foreground tabular-nums">{i + 1}</td>
                <td className="py-3 px-2">
                  <div className="font-medium">{r.name}</div>
                  <div className="text-xs text-muted-foreground">{SECTOR_LABELS[r.sector] || r.sector}</div>
                </td>
                <td className="py-3 px-2 text-right tabular-nums">{formatMinutesToTime(r.result.workedMinutes)}</td>
                {[r.hours.normal, r.hours.rest, r.hours.overtime, r.hours.holiday100].map((minutes, index) => (
                  <td key={index} className="py-3 px-2 text-right tabular-nums">{formatMinutesToTime(minutes)}</td>
                ))}
                <td className={`py-3 px-2 text-right tabular-nums ${r.result.balanceMinutes >= 0 ? 'text-success' : 'text-destructive'}`}>
                  {fmtBalance(r.result.balanceMinutes)}
                </td>
                <td className="py-3 px-2 text-center tabular-nums">{r.result.lateDays}</td>
                {showTasks && <td className="py-3 px-2 text-center tabular-nums">{r.tasks.done}/{r.tasks.open + r.tasks.done}</td>}
                {showRanking && <td className="py-3 pl-2 text-right">
                  <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-semibold ${GRADE_COLORS[r.result.grade]}`}>
                    {r.result.grade} <span className="font-normal opacity-70">{r.result.score}</span>
                  </span>
                </td>}
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={11} className="py-10 text-center text-muted-foreground text-sm">Sem dados no período.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
