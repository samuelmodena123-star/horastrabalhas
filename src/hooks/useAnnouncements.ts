import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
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
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('announcements')
      .select('*')
      .order('pinned', { ascending: false })
      .order('starts_at', { ascending: false });

    if (error) {
      console.error('Erro ao carregar avisos:', error);
    } else {
      const today = new Date().toISOString().split('T')[0];
      const list = (data || []) as unknown as Announcement[];
      setAnnouncements(
        includeExpired
          ? list
          : list.filter(a => a.starts_at <= today && (!a.expires_at || a.expires_at >= today)),
      );
    }
    setLoading(false);
  }, [includeExpired]);

  useEffect(() => { load(); }, [load]);

  const create = useCallback(async (input: Omit<Announcement, 'id' | 'created_at'>) => {
    const { data: userData } = await supabase.auth.getUser();
    const { error } = await supabase.from('announcements').insert({
      title: input.title,
      message: input.message,
      type: input.type,
      pinned: input.pinned,
      audience: input.audience,
      target_sector: input.audience === 'setor' ? (input.target_sector as any) : null,
      target_user: input.audience === 'pessoa' ? input.target_user : null,
      starts_at: input.starts_at,
      expires_at: input.expires_at,
      created_by: userData.user?.id ?? null,
    } as any);
    if (error) {
      toast.error('Erro ao publicar aviso');
      return false;
    }
    toast.success('Aviso publicado');
    await load();
    return true;
  }, [load]);

  const remove = useCallback(async (id: string) => {
    const { error } = await supabase.from('announcements').delete().eq('id', id);
    if (error) {
      toast.error('Erro ao excluir aviso');
      return;
    }
    toast.success('Aviso excluído');
    await load();
  }, [load]);

  const togglePin = useCallback(async (id: string, pinned: boolean) => {
    const { error } = await supabase.from('announcements').update({ pinned }).eq('id', id);
    if (error) {
      toast.error('Erro ao atualizar aviso');
      return;
    }
    await load();
  }, [load]);

  return { announcements, loading, reload: load, create, remove, togglePin };
}
