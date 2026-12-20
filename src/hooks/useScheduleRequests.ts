import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { isPendingMigrationError } from '@/utils/dbErrors';
import { notifyScheduleRequest } from '@/utils/push';

export type ScheduleRequestKind = 'folga' | 'troca';
export type ScheduleRequestStatus = 'pendente' | 'aprovado' | 'recusado';

export interface ScheduleRequest {
  id: string;
  userId: string;
  kind: ScheduleRequestKind;
  date: string;
  swapWith: string | null;
  swapDate: string | null;
  reason: string;
  status: ScheduleRequestStatus;
  reviewNote: string | null;
  createdAt: string;
}

type Row = {
  id: string; user_id: string; kind: string; date: string; swap_with: string | null; swap_date: string | null;
  reason: string; status: string; review_note: string | null; created_at: string;
};
const fromRow = (r: Row): ScheduleRequest => ({
  id: r.id, userId: r.user_id, kind: r.kind as ScheduleRequestKind, date: r.date, swapWith: r.swap_with, swapDate: r.swap_date,
  reason: r.reason, status: r.status as ScheduleRequestStatus, reviewNote: r.review_note, createdAt: r.created_at,
});

/**
 * Pedidos de folga e troca. O banco já filtra: o colaborador vê os dele e as trocas em que é
 * o colega; a gestão vê todos. `'sem_migracao'` = banco sem a 0026 (as telas escondem o recurso).
 */
export function useScheduleRequests(filter: { onlyPending?: boolean } = {}) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['schedule-requests', !!filter.onlyPending],
    retry: false,
    queryFn: async (): Promise<ScheduleRequest[] | 'sem_migracao'> => {
      let q = supabase.from('schedule_requests').select('*').order('date', { ascending: true }).order('created_at');
      if (filter.onlyPending) q = q.eq('status', 'pendente');
      const { data, error } = await q;
      if (isPendingMigrationError(error)) return 'sem_migracao';
      if (error) throw error;
      return (data ?? []).map(fromRow);
    },
  });
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['schedule-requests'] });
    // A escala muda quando um pedido é aprovado.
    void qc.invalidateQueries({ queryKey: ['schedule-days'] });
    void qc.invalidateQueries({ queryKey: ['team-schedule'] });
  };

  const request = useMutation({
    mutationFn: async (r: { userId: string; kind: ScheduleRequestKind; date: string; swapWith?: string | null; swapDate?: string | null; reason: string }) => {
      const { data, error } = await supabase.from('schedule_requests').insert({
        user_id: r.userId, kind: r.kind, date: r.date,
        swap_with: r.kind === 'troca' ? r.swapWith ?? null : null,
        swap_date: r.kind === 'troca' ? r.swapDate || null : null,
        reason: r.reason.trim(),
      }).select('id').single();
      if (error) throw error;
      notifyScheduleRequest(data.id);
    },
    onSuccess: refresh,
  });

  const cancel = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('schedule_requests').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: refresh,
  });

  const review = useMutation({
    mutationFn: async (r: { id: string; approve: boolean; note?: string }) => {
      const { error } = await supabase.rpc('review_schedule_request', { p_request_id: r.id, p_approve: r.approve, p_note: r.note });
      if (error) throw error;
    },
    onSuccess: refresh,
  });

  return { query, request, cancel, review };
}
