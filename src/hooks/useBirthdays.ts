import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { isPendingMigrationError } from '@/utils/dbErrors';

export interface BirthdayRow { user_id: string; birth_date: string; share_with_team: boolean }
export interface UpcomingBirthday { user_id: string; name: string; birthday: string; is_me: boolean }

/**
 * Data de nascimento de uma pessoa (a própria, ou qualquer uma se for a gestão).
 * `available = false` = banco ainda sem a migração 0031: as telas de aniversário não aparecem.
 */
export function useBirthday(userId?: string) {
  const { user } = useAuth();
  const id = userId ?? user?.id;
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['birthday', id],
    enabled: !!id,
    retry: false,
    queryFn: async (): Promise<BirthdayRow | null | 'sem_migracao'> => {
      const { data, error } = await supabase.from('birthdays').select('user_id, birth_date, share_with_team')
        .eq('user_id', id!).maybeSingle();
      if (isPendingMigrationError(error)) return 'sem_migracao';
      if (error) throw error;
      return data;
    },
  });
  const save = useMutation({
    mutationFn: async ({ birthDate, share }: { birthDate: string; share: boolean }) => {
      const { error } = await supabase.from('birthdays')
        .upsert({ user_id: id!, birth_date: birthDate, share_with_team: share }, { onConflict: 'user_id' });
      if (error) throw error;
    },
    // A lista de aniversariantes e os avisos dependem da data: recarrega tudo.
    onSuccess: () => Promise.all(['birthday', 'upcoming-birthdays', 'announcements'].map(key => qc.invalidateQueries({ queryKey: [key] }))),
  });
  const row = query.data && query.data !== 'sem_migracao' ? query.data : null;
  return {
    birthday: row,
    available: query.data !== 'sem_migracao' && !query.isError,
    loaded: query.isSuccess,
    save,
  };
}

/** Aniversários entre duas datas (dia e mês deste ano; colegas só veem quem deixou mostrar). */
export function useUpcomingBirthdays(from: string, to: string) {
  const { user } = useAuth();
  const query = useQuery({
    queryKey: ['upcoming-birthdays', user?.id, from, to],
    enabled: !!user && from <= to,
    retry: false,
    staleTime: 10 * 60_000,
    queryFn: async (): Promise<UpcomingBirthday[] | 'sem_migracao'> => {
      const { data, error } = await supabase.rpc('upcoming_birthdays', { p_from: from, p_to: to });
      if (isPendingMigrationError(error)) return 'sem_migracao';
      if (error) throw error;
      return (data ?? []) as UpcomingBirthday[];
    },
  });
  return { list: Array.isArray(query.data) ? query.data : [], available: query.data !== 'sem_migracao' };
}

/**
 * Ao abrir o app, pede ao banco que crie os avisos de aniversário de hoje (felicitação, aviso da equipe,
 * lembretes da gestão). O banco não repete aviso, então não importa quantas pessoas abram o app.
 * Uma vez por sessão do navegador basta.
 */
export function usePublishBirthdayNotices() {
  const { user } = useAuth();
  const qc = useQueryClient();
  useEffect(() => {
    if (!user) return;
    const key = `ponto:avisos-aniversario:${new Date().toDateString()}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, '1');
    void supabase.rpc('publish_birthday_notices').then(({ data, error }) => {
      // Sem a 0031 ou sem acesso liberado: segue a vida, sem avisos.
      if (!error && typeof data === 'number' && data > 0) void qc.invalidateQueries({ queryKey: ['announcements'] });
    });
  }, [user, qc]);
}
