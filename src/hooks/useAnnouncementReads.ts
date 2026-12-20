import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { isPendingMigrationError } from '@/utils/dbErrors';

export interface AnnouncementRead { announcementId: string; userId: string; readAt: string }

/**
 * Confirmação de leitura dos avisos. O banco devolve ao colaborador só as dele e à gestão
 * todas. `available = false` = banco sem a 0026 (o botão "Li" não aparece).
 */
export function useAnnouncementReads() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['announcement-reads', user?.id],
    enabled: !!user,
    retry: false,
    queryFn: async (): Promise<AnnouncementRead[] | 'sem_migracao'> => {
      const all: AnnouncementRead[] = [];
      for (let offset = 0; ; offset += 1000) {
        const { data, error } = await supabase.from('announcement_reads').select('announcement_id, user_id, read_at')
          .order('read_at').range(offset, offset + 999);
        if (isPendingMigrationError(error)) return 'sem_migracao';
        if (error) throw error;
        all.push(...(data ?? []).map(r => ({ announcementId: r.announcement_id, userId: r.user_id, readAt: r.read_at })));
        if (!data || data.length < 1000) break;
      }
      return all;
    },
  });
  const markRead = useMutation({
    mutationFn: async (announcementId: string) => {
      const { error } = await supabase.from('announcement_reads').insert({ announcement_id: announcementId, user_id: user!.id });
      // 23505 = já estava marcado como lido.
      if (error && error.code !== '23505') throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['announcement-reads'] }),
  });
  const reads = Array.isArray(query.data) ? query.data : [];
  return {
    available: Array.isArray(query.data),
    reads,
    readByMe: (announcementId: string) => reads.some(r => r.announcementId === announcementId && r.userId === user?.id),
    markRead,
  };
}
