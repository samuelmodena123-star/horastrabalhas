import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { isPendingMigrationError } from '@/utils/dbErrors';

export const dayBefore = (date: string) => {
  const d = new Date(date + 'T00:00:00');
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/**
 * Saldo do banco de horas no fim do dia `until` (dias futuros não contam).
 * O banco calcula somando todos os dias desde o início da contagem, com a mesma jornada do
 * espelho, mais o saldo inicial e os acertos lançados pela gestão.
 * `null` quando o banco ainda não tem a migração 0019 (a tela então esconde o quadro).
 */
export function useHourBankAt(userId: string | undefined, until: string) {
  return useQuery({
    queryKey: ['hour-bank', userId, until],
    enabled: !!userId && !!until,
    retry: false,
    queryFn: async (): Promise<number | null> => {
      const { data, error } = await supabase.rpc('hour_bank', { p_user_id: userId!, p_until: until });
      if (isPendingMigrationError(error)) return null;
      if (error) throw error;
      return data ?? 0;
    },
  });
}

/** Saldo acumulado ANTES do período (o "saldo anterior" do espelho do RH). */
export function useHourBankBefore(userId: string | undefined, periodStart: string) {
  return useHourBankAt(userId, dayBefore(periodStart));
}

export type BankAdjustmentKind = 'lancamento' | 'definir';

export interface BankAdjustment {
  id: string;
  date: string;
  kind: BankAdjustmentKind;
  minutes: number;
  note: string;
}

/**
 * Acertos do banco de horas (horas extras pagas, banco zerado pelo RH...).
 * `'sem_migracao'` = banco sem a 0024. Lançar e apagar: só a gestão (o banco confere).
 */
export function useBankAdjustments(userId: string | undefined, range?: { from: string; to: string }) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['bank-adjustments', userId, range?.from ?? null, range?.to ?? null],
    enabled: !!userId,
    retry: false,
    queryFn: async (): Promise<BankAdjustment[] | 'sem_migracao'> => {
      let q = supabase.from('hour_bank_adjustments').select('id, date, kind, minutes, note')
        .eq('user_id', userId!).order('date', { ascending: false });
      if (range) q = q.gte('date', range.from).lte('date', range.to);
      const { data, error } = await q;
      if (isPendingMigrationError(error)) return 'sem_migracao';
      if (error) throw error;
      return (data ?? []).map(a => ({ ...a, kind: a.kind as BankAdjustmentKind }));
    },
  });
  // Um acerto muda o banco de todos os períodos seguintes.
  const refresh = () => Promise.all([
    qc.invalidateQueries({ queryKey: ['bank-adjustments', userId] }),
    qc.invalidateQueries({ queryKey: ['hour-bank', userId] }),
  ]);

  const add = useMutation({
    mutationFn: async (a: { date: string; kind: BankAdjustmentKind; minutes: number; note: string; createdBy: string }) => {
      const { error } = await supabase.from('hour_bank_adjustments').insert({
        user_id: userId!, date: a.date, kind: a.kind, minutes: a.minutes, note: a.note.trim(), created_by: a.createdBy,
      });
      if (error) throw error;
    },
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('hour_bank_adjustments').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: refresh,
  });
  return { query, add, remove };
}

/** Texto curto de um acerto, ex.: "Lançamento −12:30" ou "Saldo definido em 00:00". */
export function describeAdjustment(a: Pick<BankAdjustment, 'kind' | 'minutes'>, fmt: (m: number) => string): string {
  return a.kind === 'definir' ? `Saldo definido em ${fmt(a.minutes)}` : `Lançamento ${fmt(a.minutes)}`;
}
