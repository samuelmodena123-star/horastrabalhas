import { useCallback, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { buildScheduleLookups, DaySchedule, ScheduleLookup, toDaySchedule } from '@/utils/schedule';

const shift = (date: string, days: number) => {
  const d = new Date(date + 'T00:00:00');
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/**
 * Escala resolvida pelo banco (função schedule_days) para um período.
 * - `scope: 'me'`: só a do usuário logado.
 * - `scope: 'team'`: o admin recebe a de todos os ativos (para os demais, o banco devolve só a própria).
 *
 * Busca 6 dias antes do início, porque o DSR do primeiro domingo depende da semana anterior.
 * O cache do React Query é compartilhado: várias telas pedindo o mesmo período fazem uma chamada só.
 */
export function useScheduleDays(from: string, to: string, scope: 'me' | 'team' = 'me') {
  const { user } = useAuth();
  const paddedFrom = shift(from, -6);
  const query = useQuery({
    queryKey: ['schedule-days', user?.id, scope, paddedFrom, to],
    enabled: !!user && !!from && !!to && from <= to,
    staleTime: 60_000,
    queryFn: async (): Promise<DaySchedule[]> => {
      const { data, error } = await supabase.rpc('schedule_days', {
        p_from: paddedFrom, p_to: to, p_user: scope === 'me' ? user!.id : null,
      });
      if (error) throw error;
      return (data || []).map(toDaySchedule);
    },
  });

  const lookups = useMemo(() => buildScheduleLookups(query.data ?? []), [query.data]);
  /** Escala de um colaborador; undefined enquanto carrega (aí os cálculos usam a regra antiga). */
  // useCallback: a mesma função entre renderizações, para não refazer os cálculos das telas à toa.
  const forUser = useCallback((userId?: string): ScheduleLookup | undefined => (userId ? lookups(userId) : undefined), [lookups]);

  return { days: query.data ?? [], forUser, loading: query.isLoading, error: query.error };
}
