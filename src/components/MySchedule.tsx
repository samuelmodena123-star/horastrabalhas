import { useMemo } from 'react';
import { CalendarClock } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/hooks/useAuth';
import { useScheduleDays } from '@/hooks/useScheduleDays';
import { formatMinutesToTime } from '@/utils/timeUtils';
import { fmtDateBR, WEEKDAYS } from '@/utils/mirrorUtils';
import { getPunchToday } from '@/utils/punchRules';
import { cn } from '@/lib/utils';
import { dayLabel } from '@/utils/schedule';
import { describeDbError } from '@/utils/dbErrors';
import { useVacations, vacationOn } from '@/hooks/useVacations';
import { useHolidays } from '@/hooks/useHolidays';
import { holidaysBetween } from '@/utils/holidays';

const addDays = (date: string, days: number) => {
  const d = new Date(date + 'T00:00:00');
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/**
 * Próximos 14 dias da escala do próprio colaborador.
 * Aparece sempre: sem escala cadastrada, avisa que vale a jornada geral; se a busca falhar,
 * mostra o erro (antes o quadro sumia e parecia que a escala tinha desaparecido).
 */
/** `narrow`: em meia coluna (aba Registrar no computador), no máximo 4 dias por linha. */
export function MySchedule({ narrow = false }: { narrow?: boolean }) {
  const { user } = useAuth();
  const today = getPunchToday();
  const until = addDays(today, 13);
  const { days, loading, error } = useScheduleDays(today, until, 'me');

  const upcoming = useMemo(
    () => days.filter(d => d.userId === user?.id && d.date >= today && d.date <= until).sort((a, b) => a.date.localeCompare(b.date)),
    [days, user?.id, today, until],
  );

  // Férias aparecem com o nome certo (o banco grava como folga na escala).
  const { vacations } = useVacations();
  const nextVacation = vacations.filter(v => v.userId === user?.id && v.end >= today).sort((a, b) => a.start.localeCompare(b.start))[0];

  // Feriados: o nome no dia e o próximo da lista (busca 3 meses, para o aviso valer mesmo longe).
  const { holidays, byDate: holidayOn } = useHolidays(today, addDays(today, 90));
  const nextHoliday = holidaysBetween(holidays, today, addDays(today, 90))[0];

  const generalOnly = upcoming.length > 0 && upcoming.every(d => d.source === 'regra_geral');

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base"><CalendarClock className="h-4 w-4" />Minha escala · próximos 14 dias</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {loading && <p className="text-sm text-muted-foreground">Carregando a escala…</p>}
        {error && <p className="text-sm text-destructive">Não foi possível carregar a sua escala. {describeDbError(error as { code?: string; message?: string })}</p>}
        {generalOnly && (
          <p className="text-xs text-muted-foreground">Você ainda não tem escala cadastrada: vale a jornada geral do setor. A gestão define a escala em Administração → Escalas.</p>
        )}
        {nextVacation && (
          <p className="rounded-md border border-primary/40 bg-primary/10 p-2 text-sm">
            {nextVacation.start <= today ? 'Você está de férias' : 'Suas férias'}: <span className="num">{fmtDateBR(nextVacation.start)} a {fmtDateBR(nextVacation.end)}</span>.
          </p>
        )}
        {nextHoliday && (
          <p className="text-xs text-muted-foreground">
            Próximo feriado: <span className="num text-foreground">{WEEKDAYS[new Date(nextHoliday.date + 'T00:00:00').getDay()]} {fmtDateBR(nextHoliday.date).slice(0, 5)}</span> · {nextHoliday.name}
          </p>
        )}
        <div className={cn('grid grid-cols-2 gap-2 sm:grid-cols-4', !narrow && 'lg:grid-cols-7')}>
          {upcoming.map(d => {
            const onVacation = !!vacationOn(vacations, user?.id, d.date);
            const holiday = holidayOn.get(d.date);
            // Feriado com plantão marcado pela gestão continua dia de trabalho: o selo avisa.
            const label = onVacation ? undefined : holiday ? (d.works ? 'Plantão no feriado' : 'Feriado') : dayLabel(d);
            return (
            <div key={d.date} className={cn('rounded-md border p-2 text-xs', d.date === today && 'border-primary', !d.works && 'bg-muted/50')}>
              <div className="flex items-center justify-between font-medium">
                <span>{WEEKDAYS[new Date(d.date + 'T00:00:00').getDay()]} {fmtDateBR(d.date).slice(0, 5)}</span>
              </div>
              {d.works ? (
                <>
                  {d.entry1 ? (
                    <>
                      <div>{d.entry1}–{d.exit1}</div>
                      {d.entry2 && <div>{d.entry2}–{d.exit2}</div>}
                    </>
                  ) : <div className="text-muted-foreground">Jornada geral</div>}
                  <div className="text-muted-foreground">{formatMinutesToTime(d.expectedMinutes)}</div>
                </>
              ) : <div className="text-muted-foreground">{onVacation ? 'Férias' : holiday ? holiday.name : 'Folga'}</div>}
              {label && <Badge variant="secondary" className="mt-1 px-1 py-0 text-[10px]">{label}</Badge>}
            </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
