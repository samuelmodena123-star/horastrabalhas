import { useMemo, useState } from 'react';
import { EyeOff, Users } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { saturdaysBetween, useTeamSchedule } from '@/hooks/useTeamSchedule';
import { getPunchToday } from '@/utils/punchRules';
import { fmtDateBR, WEEKDAYS } from '@/utils/mirrorUtils';
import { describeDbError } from '@/utils/dbErrors';
import { sectorFilterOptions } from '@/utils/sectorFilter';
import { MANAGER_SECTOR } from '@/hooks/useEmployees';
import { addDays, changesBetween, peopleWithSector, scheduledOn, vacationsBetween } from '@/utils/teamSchedule';

/** Quantas folgas/trocas aparecem antes do "ver todas". */
const CHANGES_SHOWN = 5;

/**
 * Escala da equipe, compacta: um sábado por vez (o próximo já vem aberto), filtro por função
 * e as folgas/trocas da próxima semana. Assim o quadro fica do mesmo tamanho com 5 ou 20
 * pessoas. Mostra só nome e se trabalha, nada de horários.
 */
/** `onHide`: mostra o botão "Ocultar" (o Início deixa cada pessoa esconder a escala). */
export function TeamSchedule({ onHide }: { onHide?: () => void } = {}) {
  const { user, profile } = useAuth();
  const today = getPunchToday();
  const until = addDays(today, 41);
  const query = useTeamSchedule(today, until);
  const days = useMemo(() => (Array.isArray(query.data) ? query.data : []), [query.data]);

  const saturdays = useMemo(() => saturdaysBetween(today, until), [today, until]);
  const [picked, setPicked] = useState<string | null>(null);
  const saturday = picked && saturdays.includes(picked) ? picked : saturdays[0];
  // null = a pessoa ainda não mexeu no filtro: abre na própria função (veja `sector` abaixo).
  const [pickedSector, setSector] = useState<string | null>(null);
  const [showAllChanges, setShowAllChanges] = useState(false);

  // O filtro só aparece com a 0027 aplicada (quando o banco manda a função de cada um).
  const sectorOptions = useMemo(() => {
    const people = peopleWithSector(days);
    return people.length ? sectorFilterOptions(people) : [];
  }, [days]);

  // Abre na função de quem está vendo (assistente vê assistentes, analista vê analistas); a gestão
  // abre em Todos. "Todos" continua a um toque, para combinar trocas com outra função.
  const ownSector = profile?.sector && profile.sector !== MANAGER_SECTOR
    && sectorOptions.some(o => o.value === profile.sector) ? profile.sector : 'todos';
  const sector = pickedSector ?? ownSector;

  const scheduled = useMemo(() => scheduledOn(days, saturday, sector), [days, saturday, sector]);
  const changes = useMemo(() => changesBetween(days, today, addDays(today, 6), sector), [days, today, sector]);
  const visibleChanges = showAllChanges ? changes : changes.slice(0, CHANGES_SHOWN);
  const onVacation = useMemo(() => vacationsBetween(days, today, addDays(today, 6), sector), [days, today, sector]);

  if (query.data === 'sem_migracao') return null;

  return (
    <Card className="shadow-card">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base"><Users className="h-4 w-4" />Escala da equipe
          {onHide && <Button variant="ghost" size="sm" className="ml-auto h-7 gap-1 px-2 text-xs font-normal text-muted-foreground" onClick={onHide}><EyeOff className="h-3.5 w-3.5" />Ocultar</Button>}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {query.isLoading && <p className="text-sm text-muted-foreground">Carregando…</p>}
        {query.error && <p className="text-sm text-destructive">Não foi possível carregar a escala da equipe. {describeDbError(query.error as { code?: string; message?: string })}</p>}
        {Array.isArray(query.data) && (
          <>
            {/* Um botão por sábado; rola para o lado no celular, e no PC quebra a linha em vez de cortar. */}
            <div className="flex gap-1.5 overflow-x-auto pb-1 lg:flex-wrap lg:overflow-visible" role="group" aria-label="Sábados">
              {saturdays.map(date => (
                <Button key={date} size="sm" variant={date === saturday ? 'default' : 'outline'}
                  className="h-7 shrink-0 px-2 text-xs" aria-pressed={date === saturday}
                  onClick={() => setPicked(date)}>
                  {fmtDateBR(date).slice(0, 5)}
                </Button>
              ))}
            </div>

            {sectorOptions.length > 2 && (
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Função">
                {sectorOptions.map(o => (
                  <Button key={o.value} size="sm" variant={o.value === sector ? 'secondary' : 'ghost'}
                    className="h-7 px-2 text-xs" aria-pressed={o.value === sector}
                    onClick={() => setSector(o.value)}>
                    {o.label}
                  </Button>
                ))}
              </div>
            )}

            <div>
              <div className="text-sm font-medium">
                Sáb {fmtDateBR(saturday).slice(0, 5)} · {scheduled.length === 0 ? 'ninguém escalado' : `${scheduled.length} escalado${scheduled.length > 1 ? 's' : ''}`}
              </div>
              {scheduled.length > 0 && (
                <div className="mt-1 flex flex-wrap gap-1">
                  {scheduled.map(p => (
                    <Badge key={p.userId} variant={p.userId === user?.id ? 'default' : 'secondary'} className="px-1.5 py-0 text-[11px]">{p.name}</Badge>
                  ))}
                </div>
              )}
            </div>

            {onVacation.length > 0 && (
              <div>
                <div className="mb-1 text-xs font-medium text-muted-foreground">Férias</div>
                <ul className="space-y-1 text-xs">
                  {onVacation.map(v => (
                    <li key={v.userId}>
                      <span className="font-medium">{v.name}</span>
                      {v.start > today ? ` sai de férias em ${fmtDateBR(v.start).slice(0, 5)}`
                        // O quadro carrega 6 semanas: se as férias passam disso, não dá para dizer o último dia.
                        : v.until >= until ? ' de férias' : ` de férias até ${fmtDateBR(v.until).slice(0, 5)}`}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {changes.length > 0 && (
              <div>
                <div className="mb-1 text-xs font-medium text-muted-foreground">Folgas e trocas nos próximos 7 dias</div>
                <ul className="space-y-1 text-xs">
                  {visibleChanges.map(c => (
                    <li key={`${c.userId}-${c.date}`}>
                      <span className="font-medium">{WEEKDAYS[new Date(c.date + 'T00:00:00').getDay()]} {fmtDateBR(c.date).slice(0, 5)}</span>
                      {' · '}{c.name}: {c.works ? 'trabalha (troca)' : 'folga'}
                    </li>
                  ))}
                </ul>
                {changes.length > CHANGES_SHOWN && (
                  <Button variant="link" size="sm" className="h-auto p-0 text-xs" onClick={() => setShowAllChanges(v => !v)}>
                    {showAllChanges ? 'ver menos' : `ver todas (${changes.length})`}
                  </Button>
                )}
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
