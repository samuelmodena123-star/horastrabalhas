import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { isPendingMigrationError } from '@/utils/dbErrors';

/** `sector` só vem com a 0027 aplicada; antes disso fica vazio e o filtro por função some. */
export interface TeamDay { userId: string; name: string; sector?: string; date: string; works: boolean; source: string }

/**
 * Quem trabalha em cada dia (nome e sim/não, sem horários de batida), para todos verem o
 * plantão e combinarem trocas. `'sem_migracao'` = banco sem a 0026.
 */
export function useTeamSchedule(from: string, to: string) {
  return useQuery({
    queryKey: ['team-schedule', from, to],
    retry: false,
    staleTime: 60_000,
    queryFn: async (): Promise<TeamDay[] | 'sem_migracao'> => {
      const { data, error } = await supabase.rpc('team_schedule', { p_from: from, p_to: to });
      if (isPendingMigrationError(error)) return 'sem_migracao';
      if (error) throw error;
      return (data ?? []).map(d => ({ userId: d.user_id, name: d.name, sector: d.sector || undefined, date: d.date, works: d.works, source: d.source }));
    },
  });
}

/** Sábados entre duas datas (AAAA-MM-DD), em ordem. */
export function saturdaysBetween(from: string, to: string): string[] {
  const out: string[] = [];
  const d = new Date(from + 'T00:00:00');
  d.setDate(d.getDate() + ((6 - d.getDay() + 7) % 7));
  for (; ; d.setDate(d.getDate() + 7)) {
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (iso > to) break;
    out.push(iso);
  }
  return out;
}
