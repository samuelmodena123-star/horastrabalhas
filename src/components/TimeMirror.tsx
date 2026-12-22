import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { TimeRecord, DAY_TYPE_LABELS, DAY_TYPE_COLORS, DayType } from '@/types/timeRecord';
import {
  formatMinutesToTime,
  getPayrollPeriod,
  getTodayDate,
} from '@/utils/timeUtils';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { SECTOR_LABELS } from '@/hooks/useEmployees';
import { buildMirrorRows, mirrorTotals } from '@/utils/mirrorUtils';
import { calculatePayrollHours } from '@/utils/payrollHours';
import { describeAdjustment, useBankAdjustments, useHourBankAt, useHourBankBefore } from '@/hooks/useHourBank';
import { useScheduleDays } from '@/hooks/useScheduleDays';
import { useHolidays } from '@/hooks/useHolidays';
import { PayrollPeriodSelector } from './PayrollPeriodSelector';
import { RhMirrorCheck } from './RhMirrorCheck';
import { CalendarCheck2, TrendingUp, TrendingDown, CheckCircle2, Lock, Info } from 'lucide-react';
import { INTERNAL_CONTROL_NOTICE } from '@/utils/internalControl';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

interface TimeMirrorProps {
  records: TimeRecord[];
  initialPeriod: { year: number; month: number };
  employeeName?: string;
  compensation?: boolean;
}

interface DayRow {
  date: string;
  weekday: number;
  record?: TimeRecord;
  expected: number;
  worked: number;
  balance: number;
  isFuture: boolean;
  beforeStart: boolean;
}

export function TimeMirror({ records, initialPeriod, employeeName, compensation = false }: TimeMirrorProps) {
  const [period, setPeriod] = useState(initialPeriod);
  const { start, end } = getPayrollPeriod(period.year, period.month);
  const todayIso = getTodayDate();
  const { profile, user } = useAuth();
  // Escala do colaborador no período (define a jornada esperada de cada dia).
  const { forUser } = useScheduleDays(start, end);
  // Nome do feriado no dia (a escala já não cobra horas nele).
  const { byDate: holidays } = useHolidays(start, end);
  const schedule = forUser(user?.id);
  // PDF e Excel só são carregados ao exportar, para a tela abrir mais rápido.
  const exportIndividual = async (kind: 'pdf' | 'excel') => {
    const people = [{ name: employeeName || 'Colaborador', sector: SECTOR_LABELS[profile?.sector || ''] || '', records, compensation, schedule }];
    const ctx = { start, end, today: todayIso };
    const filename = `espelho-${start}-${end}`;
    const closing = format(new Date(end + 'T00:00:00'), 'dd/MM/yyyy');
    try {
      const { exportMirrorPdf, exportMirrorExcel } = await import('@/utils/exportReports');
      if (kind === 'pdf') exportMirrorPdf(people, ctx, closing, filename);
      else await exportMirrorExcel(people, ctx, closing, filename);
    } catch {
      toast.error('Não foi possível gerar o arquivo');
    }
  };

  const closingDate = end;
  const rows = useMemo(() => buildMirrorRows(records, start, end, todayIso, compensation, schedule), [records, start, end, todayIso, compensation, schedule]);
  const totals = useMemo(() => mirrorTotals(rows), [rows]);
  const hours = useMemo(() => calculatePayrollHours(records, start, end, todayIso, compensation, schedule), [records, start, end, todayIso, compensation, schedule]);
  // Banco de horas como no espelho do RH: saldo anterior (do banco) + saldo do período = saldo atual.
  const bankBefore = useHourBankBefore(user?.id, start);
  // Saldo atual direto do banco: já inclui os acertos da gestão lançados dentro do período.
  const bankEnd = useHourBankAt(user?.id, end);
  const adjustments = useBankAdjustments(user?.id, { from: start, to: end }).query.data;
  const periodAdjustments = Array.isArray(adjustments) ? adjustments : [];
  const bankNow = bankEnd.data ?? (bankBefore.data == null ? null : bankBefore.data + totals.balance);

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

        <p className="flex items-start gap-2 rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-muted-foreground">
          <Info className="h-4 w-4 shrink-0 text-warning" />
          {INTERNAL_CONTROL_NOTICE}
        </p>

        <div className="rounded-lg border bg-muted/30 p-3">
          <PayrollPeriodSelector
            year={period.year}
            month={period.month}
            onChange={(year, month) => setPeriod({ year, month })}
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => void exportIndividual('pdf')}>Baixar espelho em PDF</Button>
          <Button variant="outline" onClick={() => void exportIndividual('excel')}>Baixar espelho em Excel</Button>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-lg border bg-card p-3">
            <div className="text-xs text-muted-foreground">Trabalhado</div>
            <div className="num text-lg font-semibold">
              {formatMinutesToTime(totals.worked)}
            </div>
          </div>
          <div className="rounded-lg border bg-card p-3">
            <div className="text-xs text-muted-foreground">Esperado</div>
            <div className="num text-lg font-semibold">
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
              "num text-lg font-semibold flex items-center gap-1",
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
        {bankBefore.data !== null && bankBefore.data !== undefined && (
          <div className="rounded-lg border p-3">
            <div className="text-sm font-medium mb-2">Banco de horas</div>
            <div className="grid grid-cols-3 gap-3 text-center">
              {[
                ['Saldo anterior', bankBefore.data],
                ['Saldo do período', totals.balance],
                ['Saldo atual', bankNow ?? bankBefore.data + totals.balance],
              ].map(([label, minutes]) => (
                <div key={label as string}>
                  <div className="text-xs text-muted-foreground">{label}</div>
                  <div className={cn('num text-lg font-semibold', Number(minutes) > 0 ? 'text-success' : Number(minutes) < 0 ? 'text-destructive' : '')}>
                    {formatBalance(Number(minutes))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
        {bankBefore.data != null && periodAdjustments.length > 0 && (
          <div className="rounded-lg border border-dashed p-3 text-xs space-y-1">
            <div className="font-medium text-sm">Acertos do banco neste período</div>
            {periodAdjustments.map(a => (
              <div key={a.id} className="flex justify-between gap-2">
                <span>{format(new Date(a.date + 'T00:00:00'), 'dd/MM/yyyy')} · {a.note}</span>
                <b className="tabular-nums shrink-0">{describeAdjustment(a, formatBalance)}</b>
              </div>
            ))}
            <p className="text-muted-foreground">O saldo atual já considera esses acertos lançados pela gestão.</p>
          </div>
        )}
        {bankBefore.isError && <p className="text-xs text-destructive">Não foi possível calcular o banco de horas.</p>}
        <RhMirrorCheck
          userId={user?.id} start={start} end={end} rows={rows}
          app={{
            bankBefore: bankBefore.data ?? null,
            bankNow,
            normal: hours.normal, overtime: hours.overtime, compensated: hours.compensated,
          }}
        />
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 border-t pt-4">
          {[
            ['Hora normal', hours.normal],
            ['DSR previsto · escala', hours.rest],
            ['Hora extra 50%', hours.overtime],
            ['Feriado trabalhado · adicional 100%', hours.holiday100],
            ['Hora compensada', hours.compensated],
          ].map(([label, minutes]) => (
            <div key={label} className="min-w-0">
              <div className="text-xs text-muted-foreground">{label}</div>
              <div className="num text-lg font-semibold">{formatMinutesToTime(Number(minutes))}</div>
            </div>
          ))}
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
                  !row.record && !row.isFuture && !row.beforeStart && !isWeekend && "bg-destructive/5",
                  (row.isFuture || row.beforeStart) && "opacity-50"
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
                  ) : row.beforeStart ? (
                    <span className="text-xs text-muted-foreground">Antes do início</span>
                  ) : holidays.get(row.date) ? (
                    <Badge variant="secondary" className={cn("text-xs", DAY_TYPE_COLORS.holiday)} title={holidays.get(row.date)!.name}>
                      Feriado · {holidays.get(row.date)!.name}
                    </Badge>
                  ) : row.isFuture ? (
                    <span className="text-xs text-muted-foreground">—</span>
                  ) : isWeekend || row.expected === 0 ? (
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
                  {row.isFuture ? <Lock className="h-3 w-3 ml-auto opacity-50" /> : row.beforeStart ? '—' : formatBalance(row.balance)}
                </div>

                {row.record?.justification && (
                  <div className="col-span-12 text-xs text-muted-foreground pl-10 break-words">
                    Justificativa: {row.record.justification}
                  </div>
                )}
                {row.record?.observation && (
                  <div className="col-span-12 text-xs text-muted-foreground italic pl-10 -mt-1 break-words">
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
