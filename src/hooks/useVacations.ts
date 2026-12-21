import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { isPendingMigrationError } from '@/utils/dbErrors';

export interface Vacation { id: string; userId: string; start: string; end: string; note: string | null }

/** O que o banco devolve ao lançar férias. */
export interface VacationResult { id: string; marked: number; skipped: string[]; back: string | null; announced: boolean }

/**
 * Férias lançadas. O banco devolve ao colaborador só as dele e à gestão todas.
 * `available = false` = banco ainda sem a migração 0029.
 * Lançar e cancelar passam por funções do banco, que mexem no ponto, na escala e no mural juntos.
 */
export function useVacations() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['vacations', user?.id],
    enabled: !!user,
    retry: false,
    queryFn: async (): Promise<Vacation[] | 'sem_migracao'> => {
      const { data, error } = await supabase.from('vacations').select('id, user_id, start_date, end_date, note')
        .order('start_date', { ascending: false }).limit(500);
      if (isPendingMigrationError(error)) return 'sem_migracao';
      if (error) throw error;
      return (data ?? []).map(v => ({ id: v.id, userId: v.user_id, start: v.start_date, end: v.end_date, note: v.note }));
    },
  });

  // Férias mexem no ponto, na escala e nos avisos: recarrega tudo o que mostra essas coisas.
  const refresh = () => Promise.all(['vacations', 'schedule-days', 'team-schedule', 'schedule-overrides', 'announcements']
    .map(key => qc.invalidateQueries({ queryKey: [key] })));

  const register = useMutation({
    mutationFn: async (input: { userId: string; start: string; end: string; note?: string }): Promise<VacationResult> => {
      const { data, error } = await supabase.rpc('register_vacation', {
        p_user: input.userId, p_start: input.start, p_end: input.end, p_note: input.note?.trim() || undefined,
      });
      if (error) throw error;
      return data as unknown as VacationResult;
    },
    onSuccess: refresh,
  });

  const cancel = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc('cancel_vacation', { p_id: id });
      if (error) throw error;
    },
    onSuccess: refresh,
  });

  const list = Array.isArray(query.data) ? query.data : [];
  return { available: Array.isArray(query.data), loading: query.isLoading, vacations: list, register, cancel };
}

/** Férias que cobrem uma data (AAAA-MM-DD), se houver. */
export function vacationOn(vacations: Vacation[], userId: string | undefined, date: string): Vacation | undefined {
  return vacations.find(v => v.userId === userId && date >= v.start && date <= v.end);
}
