import { useMemo } from 'react';
import { Users } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/hooks/useAuth';
import { saturdaysBetween, useTeamSchedule } from '@/hooks/useTeamSchedule';
import { getPunchToday } from '@/utils/punchRules';
import { fmtDateBR, WEEKDAYS } from '@/utils/mirrorUtils';
import { describeDbError } from '@/utils/dbErrors';

const addDays = (date: string, days: number) => {
  const d = new Date(date + 'T00:00:00');
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/**
 * Escala da equipe: quem está de plantão em cada sábado e as folgas/trocas dos próximos dias.
 * Serve para combinar trocas sem depender de mensagem. Mostra só nome e se trabalha.
 */
export function TeamSchedule() {
  const { user } = useAuth();
  const today = getPunchToday();
  const until = addDays(today, 41);
  const query = useTeamSchedule(today, until);

  const { saturdays, changes } = useMemo(() => {
    const days = Array.isArray(query.data) ? query.data : [];
    const sats = saturdaysBetween(today, until).map(date => ({
      date,
      people: days.filter(d => d.date === date && d.works).map(d => ({ id: d.userId, name: d.name })),
    }));
    // Ajustes (folga ou dia trocado) das próximas duas semanas.
    const soon = addDays(today, 13);
    const ch = days.filter(d => d.source === 'ajuste' && d.date <= soon);
    return { saturdays: sats, changes: ch };
  }, [query.data, today, until]);

  if (query.data === 'sem_migracao') return null;

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base"><Users className="h-4 w-4" />Escala da equipe</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {query.isLoading && <p className="text-sm text-muted-foreground">Carregando…</p>}
        {query.error && <p className="text-sm text-destructive">Não foi possível carregar a escala da equipe. {describeDbError(query.error as { code?: string; message?: string })}</p>}
        {Array.isArray(query.data) && (
          <>
            <div>
              <div className="text-xs font-medium text-muted-foreground mb-1">Sábados</div>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {saturdays.map(s => (
                  <div key={s.date} className="rounded-md border p-2 text-xs">
                    <div className="font-medium">Sáb {fmtDateBR(s.date).slice(0, 5)}</div>
                    {s.people.length === 0
                      ? <div className="text-muted-foreground">Ninguém escalado</div>
                      : <div className="flex flex-wrap gap-1 mt-1">{s.people.map(p => (
                          <Badge key={p.id} variant={p.id === user?.id ? 'default' : 'secondary'} className="px-1.5 py-0 text-[11px]">{p.name}</Badge>
                        ))}</div>}
                  </div>
                ))}
              </div>
            </div>
            {changes.length > 0 && (
              <div>
                <div className="text-xs font-medium text-muted-foreground mb-1">Folgas e trocas nos próximos 14 dias</div>
                <ul className="space-y-1 text-xs">
                  {changes.map(c => (
                    <li key={`${c.userId}-${c.date}`}>
                      <span className="font-medium">{WEEKDAYS[new Date(c.date + 'T00:00:00').getDay()]} {fmtDateBR(c.date).slice(0, 5)}</span>
                      {' · '}{c.name}: {c.works ? 'trabalha (ajuste)' : 'folga'}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
