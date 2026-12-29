import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { Employee, SECTOR_LABELS } from '@/hooks/useEmployees';
import { useScheduleDays } from '@/hooks/useScheduleDays';
import { DayType, TimeRecord } from '@/types/timeRecord';
import { describeDbError } from '@/utils/dbErrors';
import { getPunchTime, getPunchToday } from '@/utils/punchRules';
import { TODAY_LABELS, TodayStatus, todayStatus } from '@/utils/todayStatus';
import { cn } from '@/lib/utils';

// Ordem na tela: primeiro o que pede atenção da gestão.
const ORDER: TodayStatus[] = ['sem_entrada', 'atrasado', 'aguardando', 'trabalhando', 'intervalo', 'encerrou', 'ausencia', 'folga', 'antes_do_inicio'];
const TONE: Partial<Record<TodayStatus, string>> = {
  sem_entrada: 'bg-destructive/15 text-destructive border-destructive/30',
  atrasado: 'bg-warning/15 text-warning border-warning/30',
  trabalhando: 'bg-success/15 text-success border-success/30',
  intervalo: 'bg-primary/10 text-primary border-primary/30',
};

/** Painel "Hoje": quem já bateu, quem está no intervalo, quem está atrasado. Atualiza a cada minuto. */
export function TodayPanel({ employees }: { employees: Employee[] }) {
  const today = getPunchToday();
  const { forUser } = useScheduleDays(today, today, 'team');
  const query = useQuery({
    queryKey: ['today-records', today],
    refetchInterval: 60_000,
    queryFn: async (): Promise<TimeRecord[]> => {
      const { data, error } = await supabase.from('time_records').select('*').eq('date', today);
      if (error) throw error;
      return (data ?? []).map(r => ({
        id: r.id, date: r.date, dayType: r.day_type as DayType, userId: r.user_id, totalMinutes: r.total_minutes,
        entry1: r.entry1 ?? undefined, exit1: r.exit1 ?? undefined, entry2: r.entry2 ?? undefined, exit2: r.exit2 ?? undefined,
      }));
    },
  });

  const now = getPunchTime();
  const people = useMemo(() => employees
    // Ponto livre não bate ponto: não aparece como atrasado nem sem registro.
    .filter(e => e.active && e.approvalStatus === 'aprovado' && e.hourTracking !== false)
    .map(e => {
      const record = query.data?.find(r => r.userId === e.user_id);
      return { e, record, status: todayStatus(forUser(e.user_id)?.(today), record, now) };
    })
    .sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || a.e.name.localeCompare(b.e.name)),
  // `now` muda a cada atualização da consulta (refetch), então recalcula junto.
  [employees, query.data, forUser, today, now]);

  const counts = ORDER.map(s => [s, people.filter(p => p.status === s).length] as const).filter(([, n]) => n > 0);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex gap-1.5 flex-wrap">
          {counts.map(([s, n]) => (
            <Badge key={s} variant="outline" className={cn('text-xs', TONE[s])}>{TODAY_LABELS[s]}: {n}</Badge>
          ))}
        </div>
        <Button size="sm" variant="ghost" className="gap-1" onClick={() => void query.refetch()} disabled={query.isFetching}>
          <RefreshCw className={cn('h-4 w-4', query.isFetching && 'animate-spin')} />{now}
        </Button>
      </div>
      {query.isError && <p className="text-sm text-destructive">{describeDbError(query.error)}</p>}
      <div className="grid gap-px overflow-hidden rounded-lg border bg-border lg:grid-cols-2">
        {people.map(({ e, record, status }) => (
          <div key={e.user_id} className="flex items-center justify-between gap-2 bg-card p-2.5 text-sm">
            <div className="min-w-0">
              <div className="font-medium truncate">{e.name}</div>
              <div className="text-xs text-muted-foreground tabular-nums">
                {SECTOR_LABELS[e.sector] || e.sector}
                {record?.entry1 && ` · ${[record.entry1, record.exit1, record.entry2, record.exit2].filter(Boolean).join(' · ')}`}
              </div>
            </div>
            <Badge variant="outline" className={cn('shrink-0', TONE[status])}>{TODAY_LABELS[status]}</Badge>
          </div>
        ))}
        {/* Número ímpar de pessoas: completa a última linha para a grade não mostrar um buraco cinza. */}
        {people.length % 2 === 1 && <div className="hidden bg-card lg:block" aria-hidden />}
        {people.length === 0 && <p className="bg-card p-4 text-center text-sm text-muted-foreground lg:col-span-2">Nenhum colaborador ativo.</p>}
      </div>
    </div>
  );
}
