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
export function MySchedule() {
  const { user } = useAuth();
  const today = getPunchToday();
  const until = addDays(today, 13);
  const { days, loading, error } = useScheduleDays(today, until, 'me');

  const upcoming = useMemo(
    () => days.filter(d => d.userId === user?.id && d.date >= today && d.date <= until).sort((a, b) => a.date.localeCompare(b.date)),
    [days, user?.id, today, until],
  );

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
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
          {upcoming.map(d => (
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
              ) : <div className="text-muted-foreground">Folga</div>}
              {dayLabel(d) && <Badge variant="secondary" className="mt-1 px-1 py-0 text-[10px]">{dayLabel(d)}</Badge>}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
