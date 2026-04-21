import { useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { TimeRecord, DAY_TYPE_LABELS, DAY_TYPE_COLORS, DayType } from '@/types/timeRecord';
import {
  formatMinutesToTime,
  getPayrollPeriod,
  getExpectedMinutesForDay,
} from '@/utils/timeUtils';
import { PayrollPeriodSelector } from './PayrollPeriodSelector';
import {
  FileText, CalendarCheck2, TrendingUp, TrendingDown, CheckCircle2, Lock,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

interface TimeMirrorProps {
  records: TimeRecord[];
  initialPeriod: { year: number; month: number };
  employeeName?: string;
}

interface DayRow {
  date: string;
  weekday: number;
  record?: TimeRecord;
  expected: number;
  worked: number;
  balance: number;
  isFuture: boolean;
}

export function TimeMirror({ records, initialPeriod, employeeName }: TimeMirrorProps) {
  const [period, setPeriod] = useState(initialPeriod);
  const { start, end } = getPayrollPeriod(period.year, period.month);
  const todayIso = new Date().toISOString().split('T')[0];

  const closingDate = `${period.year}-${String(period.month + 1).padStart(2, '0')}-20`;

  const rows: DayRow[] = useMemo(() => {
    const list: DayRow[] = [];
    const startD = new Date(start + 'T00:00:00');
    const endD = new Date(end + 'T00:00:00');
    const cursor = new Date(startD);

    while (cursor <= endD) {
      const iso = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(cursor.getDate()).padStart(2, '0')}`;
      const weekday = cursor.getDay();
      const record = records.find(r => r.date === iso);

      // Carga esperada baseada no tipo de dia (registro) ou no dia da semana
      let expected = 0;
      if (record) {
        expected = getExpectedMinutesForDay(record.dayType);
      } else if (weekday >= 1 && weekday <= 5) {
        expected = getExpectedMinutesForDay('work');
      } else if (weekday === 6) {
        expected = getExpectedMinutesForDay('saturday');
      }

      const worked = record?.totalMinutes || 0;
      const isFuture = iso > todayIso;
      // Saldo só conta para dias passados/atuais
      const balance = isFuture ? 0 : worked - expected;

      list.push({ date: iso, weekday, record, expected, worked, balance, isFuture });
      cursor.setDate(cursor.getDate() + 1);
    }
    return list;
  }, [start, end, records, todayIso]);

  const totals = useMemo(() => {
    const worked = rows.reduce((s, r) => s + r.worked, 0);
    const expected = rows
      .filter(r => !r.isFuture)
      .reduce((s, r) => s + r.expected, 0);
    const balance = worked - expected;
    return { worked, expected, balance };
  }, [rows]);

  const formatBalance = (mins: number) => {
    if (mins === 0) return '00:00';
    const sign = mins > 0 ? '+' : '-';
    return `${sign}${formatMinutesToTime(Math.abs(mins))}`;
  };

  return (
    <Card className="shadow-card">
      <CardHeader className="pb-4 space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <CardTitle className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-primary/10">
              <FileText className="h-5 w-5 text-primary" />
            </div>
            <div>
              <div>Espelho de Ponto</div>
              {employeeName && (
                <div className="text-xs font-normal text-muted-foreground mt-0.5">
                  {employeeName}
                </div>
              )}
            </div>
          </CardTitle>
          <Badge variant="outline" className="gap-1.5">
            <CalendarCheck2 className="h-3.5 w-3.5" />
            Fechamento: {format(new Date(closingDate + 'T00:00:00'), "dd 'de' MMMM 'de' yyyy", { locale: ptBR })}
          </Badge>
        </div>

        <div className="rounded-lg border bg-muted/30 p-3">
          <PayrollPeriodSelector
            year={period.year}
            month={period.month}
            onChange={(year, month) => setPeriod({ year, month })}
          />
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-lg border bg-card p-3">
            <div className="text-xs text-muted-foreground">Trabalhado</div>
            <div className="text-lg font-bold text-primary">
              {formatMinutesToTime(totals.worked)}
            </div>
          </div>
          <div className="rounded-lg border bg-card p-3">
            <div className="text-xs text-muted-foreground">Esperado</div>
            <div className="text-lg font-bold">
              {formatMinutesToTime(totals.expected)}
            </div>
          </div>
          <div className={cn(
            "rounded-lg border p-3",
            totals.balance === 0 ? "bg-card" :
            totals.balance > 0 ? "bg-success/10 border-success/30" : "bg-destructive/10 border-destructive/30"
          )}>
            <div className="text-xs text-muted-foreground">Saldo</div>
            <div className={cn(
              "text-lg font-bold flex items-center gap-1",
              totals.balance === 0 ? "text-foreground" :
              totals.balance > 0 ? "text-success" : "text-destructive"
            )}>
              {totals.balance > 0 && <TrendingUp className="h-4 w-4" />}
              {totals.balance < 0 && <TrendingDown className="h-4 w-4" />}
              {totals.balance === 0 && <CheckCircle2 className="h-4 w-4" />}
              {formatBalance(totals.balance)}
            </div>
          </div>
        </div>
      </CardHeader>

      <CardContent>
        {/* Cabeçalho da tabela - desktop */}
        <div className="hidden md:grid grid-cols-12 gap-2 px-3 py-2 text-xs font-medium text-muted-foreground border-b">
          <div className="col-span-2">Data</div>
          <div className="col-span-2">Tipo</div>
          <div className="col-span-3">Manhã</div>
          <div className="col-span-3">Tarde</div>
          <div className="col-span-1 text-right">Horas</div>
          <div className="col-span-1 text-right">Saldo</div>
        </div>

        <div className="divide-y">
          {rows.map((row) => {
            const isToday = row.date === todayIso;
            const isWeekend = row.weekday === 0 || row.weekday === 6;
            const dayType: DayType | undefined = row.record?.dayType;

            return (
              <div
                key={row.date}
                className={cn(
                  "grid grid-cols-12 gap-2 px-3 py-2.5 text-sm items-center transition-colors",
                  isToday && "bg-primary/5",
                  !row.record && !row.isFuture && !isWeekend && "bg-destructive/5",
                  row.isFuture && "opacity-50"
                )}
              >
                {/* Data */}
                <div className="col-span-12 md:col-span-2 flex items-center gap-2">
                  <div className={cn(
                    "text-xs font-medium uppercase w-8",
                    isWeekend ? "text-warning" : "text-muted-foreground"
                  )}>
                    {WEEKDAYS[row.weekday]}
                  </div>
                  <div className="font-semibold">
                    {format(new Date(row.date + 'T00:00:00'), 'dd/MM')}
                  </div>
                  {isToday && (
                    <Badge variant="default" className="text-[10px] h-4 px-1.5">hoje</Badge>
                  )}
                </div>

                {/* Tipo */}
                <div className="col-span-6 md:col-span-2">
                  {dayType ? (
                    <Badge variant="secondary" className={cn("text-xs", DAY_TYPE_COLORS[dayType])}>
                      {DAY_TYPE_LABELS[dayType]}
                    </Badge>
                  ) : row.isFuture ? (
                    <span className="text-xs text-muted-foreground">—</span>
                  ) : isWeekend ? (
                    <span className="text-xs text-muted-foreground">Folga</span>
                  ) : (
                    <Badge variant="outline" className="text-xs text-destructive border-destructive/30">
                      Sem registro
                    </Badge>
                  )}
                </div>

                {/* Manhã */}
                <div className="col-span-6 md:col-span-3 text-xs md:text-sm text-muted-foreground md:text-foreground">
                  {row.record?.entry1 && row.record?.exit1
                    ? `${row.record.entry1} - ${row.record.exit1}`
                    : <span className="text-muted-foreground">—</span>}
                </div>

                {/* Tarde */}
                <div className="col-span-6 md:col-span-3 text-xs md:text-sm text-muted-foreground md:text-foreground">
                  {row.record?.entry2 && row.record?.exit2
                    ? `${row.record.entry2} - ${row.record.exit2}`
                    : <span className="text-muted-foreground">—</span>}
                </div>

                {/* Horas */}
                <div className="col-span-3 md:col-span-1 text-right font-semibold">
                  {row.worked > 0 ? formatMinutesToTime(row.worked) : <span className="text-muted-foreground font-normal">—</span>}
                </div>

                {/* Saldo */}
                <div className={cn(
                  "col-span-3 md:col-span-1 text-right font-semibold text-xs md:text-sm",
                  row.balance === 0 ? "text-muted-foreground" :
                  row.balance > 0 ? "text-success" : "text-destructive"
                )}>
                  {row.isFuture ? <Lock className="h-3 w-3 ml-auto opacity-50" /> : formatBalance(row.balance)}
                </div>

                {row.record?.observation && (
                  <div className="col-span-12 text-xs text-muted-foreground italic pl-10 -mt-1">
                    "{row.record.observation}"
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="mt-4 pt-4 border-t flex items-center justify-between text-xs text-muted-foreground">
          <span>Período: {format(new Date(start + 'T00:00:00'), 'dd/MM/yyyy')} a {format(new Date(end + 'T00:00:00'), 'dd/MM/yyyy')}</span>
          <span>{rows.filter(r => r.record).length} registros</span>
        </div>
      </CardContent>
    </Card>
  );
}
