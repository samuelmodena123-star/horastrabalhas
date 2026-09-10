import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { TimeRecord } from '@/types/timeRecord';
import { Employee, SECTOR_LABELS } from '@/hooks/useEmployees';
import {
  formatMinutesToTime, getPayrollPeriod, getPayrollPeriodForDate, getTodayDate,
} from '@/utils/timeUtils';
import { evaluatePeriod, GRADE_COLORS } from '@/utils/rankingUtils';
import { PayrollPeriodSelector } from '../PayrollPeriodSelector';
import { Download, BarChart3 } from 'lucide-react';

interface Props {
  employees: Employee[];
  records: TimeRecord[];
}

export function ReportsPanel({ employees, records }: Props) {
  const [period, setPeriod] = useState(() => getPayrollPeriodForDate(getTodayDate()));
  const { start, end } = getPayrollPeriod(period.year, period.month);
  const today = getTodayDate();

  const rows = useMemo(() => employees.map(e => {
    const own = records.filter(r => (r as any).userId === e.user_id);
    return { ...e, result: evaluatePeriod(own, start, end, today) };
  }).sort((a, b) => b.result.score - a.result.score), [employees, records, start, end, today]);

  const bySector = useMemo(() => {
    const map: Record<string, { worked: number; expected: number; people: number }> = {};
    rows.forEach(r => {
      const key = r.sector;
      map[key] = map[key] || { worked: 0, expected: 0, people: 0 };
      map[key].worked += r.result.workedMinutes;
      map[key].expected += r.result.expectedMinutes;
      map[key].people += 1;
    });
    return map;
  }, [rows]);

  const exportCsv = () => {
    const header = ['Nome', 'Setor', 'Trabalhado', 'Esperado', 'Saldo', 'Nota', 'Classificacao', 'Dias sem registro', 'Atrasos'];
    const lines = rows.map(r => [
      r.name,
      SECTOR_LABELS[r.sector] || r.sector,
      formatMinutesToTime(r.result.workedMinutes),
      formatMinutesToTime(r.result.expectedMinutes),
      `${r.result.balanceMinutes >= 0 ? '+' : '-'}${formatMinutesToTime(Math.abs(r.result.balanceMinutes))}`,
      String(r.result.score),
      r.result.grade,
      String(r.result.missingDays),
      String(r.result.lateDays),
    ]);
    const csv = [header, ...lines].map(l => l.map(v => `"${v}"`).join(';')).join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `relatorio-ponto-${start}-a-${end}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-lg border bg-muted/30 p-3 flex items-center justify-between gap-3 flex-wrap">
        <PayrollPeriodSelector
          year={period.year}
          month={period.month}
          onChange={(year, month) => setPeriod({ year, month })}
        />
        <Button size="sm" variant="outline" className="gap-1.5" onClick={exportCsv}>
          <Download className="h-4 w-4" /> Exportar CSV
        </Button>
      </div>

      <div className="grid sm:grid-cols-2 gap-3">
        {Object.entries(bySector).map(([sector, s]) => (
          <div key={sector} className="rounded-lg border bg-card p-3">
            <div className="text-xs text-muted-foreground flex items-center gap-1">
              <BarChart3 className="h-3 w-3" /> {SECTOR_LABELS[sector] || sector} · {s.people} pessoas
            </div>
            <div className="text-sm font-semibold mt-1">
              {formatMinutesToTime(s.worked)} / {formatMinutesToTime(s.expected)}
            </div>
            <div className={`text-xs ${s.worked - s.expected >= 0 ? 'text-success' : 'text-destructive'}`}>
              {s.worked - s.expected >= 0 ? '+' : '-'}{formatMinutesToTime(Math.abs(s.worked - s.expected))}
            </div>
          </div>
        ))}
      </div>

      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr>
              <th className="text-left p-2">Colaborador</th>
              <th className="text-left p-2">Setor</th>
              <th className="text-right p-2">Trabalhado</th>
              <th className="text-right p-2">Esperado</th>
              <th className="text-right p-2">Saldo</th>
              <th className="text-center p-2">Nota</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.user_id} className="border-t">
                <td className="p-2 font-medium">{r.name}</td>
                <td className="p-2 text-xs text-muted-foreground">{SECTOR_LABELS[r.sector] || r.sector}</td>
                <td className="p-2 text-right">{formatMinutesToTime(r.result.workedMinutes)}</td>
                <td className="p-2 text-right">{formatMinutesToTime(r.result.expectedMinutes)}</td>
                <td className={`p-2 text-right ${r.result.balanceMinutes >= 0 ? 'text-success' : 'text-destructive'}`}>
                  {r.result.balanceMinutes >= 0 ? '+' : '-'}{formatMinutesToTime(Math.abs(r.result.balanceMinutes))}
                </td>
                <td className="p-2 text-center">
                  <Badge variant="outline" className={`text-xs ${GRADE_COLORS[r.result.grade]}`}>
                    {r.result.grade} · {r.result.score}
                  </Badge>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={6} className="p-6 text-center text-muted-foreground text-sm">Sem dados no período.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
