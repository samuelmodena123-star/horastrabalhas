import { useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { getTodayDate } from '@/utils/timeUtils';
import { validateAnnouncementFile } from '@/lib/announcementAttachments';
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
import { toast } from 'sonner';

export type AnnouncementType = 'aviso' | 'comunicado' | 'aniversario' | 'folga' | 'urgente';
export type AnnouncementAudience = 'todos' | 'setor' | 'pessoa';

export interface Announcement {
  id: string;
  title: string;
  message: string;
  type: AnnouncementType;
  pinned: boolean;
  audience: AnnouncementAudience;
  target_sector: string | null;
  target_user: string | null;
  starts_at: string;
  expires_at: string | null;
  created_at: string;
  created_by?: string | null;
  attachment_path?: string | null;
  attachment_name?: string | null;
  attachment_type?: string | null;
}

export const ANNOUNCEMENT_LABELS: Record<AnnouncementType, string> = {
  aviso: 'Aviso',
  comunicado: 'Comunicado',
  aniversario: 'Aniversário',
  folga: 'Folga / Feriado',
  urgente: 'Urgente',
};

export const ANNOUNCEMENT_COLORS: Record<AnnouncementType, string> = {
  aviso: 'bg-primary/10 text-primary border-primary/20',
  comunicado: 'bg-accent/10 text-accent border-accent/20',
  aniversario: 'bg-success/10 text-success border-success/20',
  folga: 'bg-warning/10 text-warning border-warning/20',
  urgente: 'bg-destructive/10 text-destructive border-destructive/20',
};

export function useAnnouncements(includeExpired = false) {
  const { user, profile } = useAuth();
  const queryClient = useQueryClient();
  const today = getTodayDate();
  const query = useQuery({
    queryKey: ['announcements', user?.id, includeExpired, today],
    enabled: !!user,
    queryFn: async () => {
      const list: Announcement[] = [];
      let offset = 0;
      while (true) {
        let request = supabase.from('announcements').select('*')
          .order('pinned', { ascending: false }).order('starts_at', { ascending: false })
          .order('id').range(offset, offset + 99);
        if (!includeExpired) request = request.lte('starts_at', today).or(`expires_at.is.null,expires_at.gte.${today}`);
        const { data, error } = await request;
        if (error) throw error;
        if (!data.length) break;
        list.push(...data as Announcement[]);
        offset += data.length;
      }
      // No mural, aviso pessoal só aparece para quem ele é. A gestão enxerga todos pelo banco
      // (para gerenciar em Mensagens), mas não precisa ver no próprio mural o aviso de escala de cada um.
      if (!includeExpired) return list.filter(a => a.audience !== 'pessoa' || a.target_user === user?.id);
      return list;
    },
  });
  const reload = () => queryClient.invalidateQueries({ queryKey: ['announcements'] });

  const create = async (input: Omit<Announcement, 'id' | 'created_at'>, file?: File | null) => {
    let path: string | null = null;
    try {
      if (file) {
        const invalid = validateAnnouncementFile(file);
        if (invalid) throw new Error(invalid);
        path = `${user?.id}/${crypto.randomUUID()}.${file.type === 'image/png' ? 'png' : file.type === 'image/jpeg' ? 'jpg' : 'pdf'}`;
        const { error } = await supabase.storage.from('avisos').upload(path, file, { contentType: file.type, upsert: false });
        if (error) throw error;
      }
      const { error } = await supabase.from('announcements').insert({
        title: input.title, message: input.message, type: input.type, pinned: input.pinned,
        audience: input.audience,
        target_sector: input.audience === 'setor' ? input.target_sector as Database['public']['Enums']['app_sector'] : null,
        target_user: input.audience === 'pessoa' ? input.target_user : null,
        starts_at: input.starts_at, expires_at: input.expires_at,
        created_by: user?.id ?? null,
        attachment_path: path, attachment_name: file?.name ?? null, attachment_type: file?.type ?? null,
      });
      if (error) {
        if (path) await supabase.storage.from('avisos').remove([path]);
        throw error;
      }
      toast.success('Aviso publicado');
      await reload();
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Erro ao publicar aviso ou enviar anexo. Tente novamente.');
      return false;
    }
  };

  const remove = async (id: string) => {
    const announcement = query.data?.find(a => a.id === id);
    if (!announcement) { toast.error('Recarregue a lista antes de excluir o aviso.'); return; }
    // Primeiro o aviso, depois o arquivo. Se o arquivo falhar, sobra um arquivo órfão,
    // que ninguém vê; na ordem inversa, uma falha deixaria um aviso com anexo quebrado no mural.
    const { error } = await supabase.from('announcements').delete().eq('id', id).select('id').single();
    if (error) { toast.error('Erro ao excluir aviso. Tente novamente.'); return; }
    if (announcement.attachment_path) {
      const { error: storageError } = await supabase.storage.from('avisos').remove([announcement.attachment_path]);
      if (storageError) console.error('Aviso excluído, mas o anexo ficou no storage:', announcement.attachment_path, storageError);
    }
    toast.success('Aviso excluído');
    await reload();
  };
  const togglePin = async (id: string, pinned: boolean) => {
    const { error } = await supabase.from('announcements').update({ pinned }).eq('id', id);
    if (error) { toast.error('Erro ao atualizar aviso'); return; }
    await reload();
  };
  // O aviso "Aniversário de Fulano" vai para todos, mas o próprio Fulano já recebe a felicitação dele:
  // não precisa ver o aviso sobre si mesmo.
  const ownBirthdayTitle = profile?.name ? `Aniversário de ${profile.name.trim()}` : null;
  const announcements = useMemo(
    () => (query.data ?? []).filter(a => !(a.type === 'aniversario' && a.audience === 'todos' && a.title === ownBirthdayTitle)),
    [query.data, ownBirthdayTitle],
  );
  return { announcements, loading: query.isLoading, error: query.error, reload, create, remove, togglePin };
}
