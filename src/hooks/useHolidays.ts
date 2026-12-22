import { useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { isPendingMigrationError } from '@/utils/dbErrors';
import { activeByDate, Holiday } from '@/utils/holidays';

/**
 * Feriados de um período (ligados e desligados; a tela escolhe o que mostrar).
 * O calendário vem pronto do banco (nacionais, Rondônia e Porto Velho), e a gestão ajusta.
 * `available = false` = banco ainda sem a migração 0030: as telas seguem como antes.
 * A escala já trata feriado como folga no banco; aqui é só para mostrar o nome do dia.
 */
export function useHolidays(from: string, to: string) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['holidays', from, to],
    enabled: !!user && !!from && !!to && from <= to,
    retry: false,
    // Muda pouco: não precisa buscar de novo a cada troca de tela.
    staleTime: 10 * 60_000,
    queryFn: async (): Promise<Holiday[] | 'sem_migracao'> => {
      const { data, error } = await supabase.from('holidays').select('date, name, scope, active')
        .gte('date', from).lte('date', to).order('date');
      if (isPendingMigrationError(error)) return 'sem_migracao';
      if (error) throw error;
      return data ?? [];
    },
  });
  const list = useMemo(() => (Array.isArray(query.data) ? query.data : []), [query.data]);
  const byDate = useMemo(() => activeByDate(list), [list]);
  // Feriado muda a escala de todo mundo: recarrega o que depende dela.
  const refresh = () => Promise.all(['holidays', 'schedule-days', 'team-schedule']
    .map(key => qc.invalidateQueries({ queryKey: [key] })));
  return {
    holidays: list,
    byDate,
    available: query.data !== 'sem_migracao',
    loading: query.isLoading,
    error: query.error,
    refresh,
  };
}
