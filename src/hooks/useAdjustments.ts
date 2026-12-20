import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { isPendingMigrationError } from '@/utils/dbErrors';

export type AdjustmentStatus = 'pendente' | 'aprovado' | 'recusado';

export interface Adjustment {
  id: string;
  userId: string;
  date: string;
  entry1: string | null;
  exit1: string | null;
  entry2: string | null;
  exit2: string | null;
  reason: string;
  status: AdjustmentStatus;
  reviewNote: string | null;
  createdAt: string;
}

type Row = {
  id: string; user_id: string; date: string; entry1: string | null; exit1: string | null; entry2: string | null; exit2: string | null;
  reason: string; status: string; review_note: string | null; created_at: string;
};
const fromRow = (r: Row): Adjustment => ({
  id: r.id, userId: r.user_id, date: r.date, entry1: r.entry1, exit1: r.exit1, entry2: r.entry2, exit2: r.exit2,
  reason: r.reason, status: r.status as AdjustmentStatus, reviewNote: r.review_note, createdAt: r.created_at,
});

/**
 * Pedidos de ajuste. Sem filtro de pessoa: o banco já mostra ao colaborador só os dele e à gestão todos.
 * `'sem_migracao'` = banco sem a 0022 (as telas escondem o recurso).
 */
export function useAdjustments(filter: { date?: string; onlyPending?: boolean } = {}) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['adjustments', filter.date ?? null, !!filter.onlyPending],
    retry: false,
    queryFn: async (): Promise<Adjustment[] | 'sem_migracao'> => {
      let q = supabase.from('adjustment_requests').select('*').order('created_at', { ascending: false });
      if (filter.date) q = q.eq('date', filter.date);
      if (filter.onlyPending) q = q.eq('status', 'pendente');
      const { data, error } = await q;
      if (isPendingMigrationError(error)) return 'sem_migracao';
      if (error) throw error;
      return (data ?? []).map(fromRow);
    },
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ['adjustments'] });

  const request = useMutation({
    mutationFn: async (a: { userId: string; date: string; entry1: string | null; exit1: string | null; entry2: string | null; exit2: string | null; reason: string }) => {
      const { error } = await supabase.from('adjustment_requests').insert({
        user_id: a.userId, date: a.date, entry1: a.entry1, exit1: a.exit1, entry2: a.entry2, exit2: a.exit2, reason: a.reason.trim(),
      });
      if (error) throw error;
    },
    onSuccess: refresh,
  });

  const cancel = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('adjustment_requests').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: refresh,
  });

  const review = useMutation({
    mutationFn: async (r: { id: string; approve: boolean; note?: string }) => {
      const { error } = await supabase.rpc('review_adjustment', { p_request_id: r.id, p_approve: r.approve, p_note: r.note });
      if (error) throw error;
    },
    onSuccess: refresh,
  });

  return { query, request, cancel, review };
}
