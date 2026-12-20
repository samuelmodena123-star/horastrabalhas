import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { isPendingMigrationError } from '@/utils/dbErrors';

const dayBefore = (date: string) => {
  const d = new Date(date + 'T00:00:00');
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/**
 * Saldo do banco de horas acumulado ANTES do período (o "saldo anterior" do espelho do RH).
 * O banco calcula somando todos os dias desde o início da contagem, com a mesma jornada do
 * espelho; o app soma o saldo do período por cima para chegar ao saldo atual.
 * `null` quando o banco ainda não tem a migração 0019 (a tela então esconde o quadro).
 */
export function useHourBankBefore(userId: string | undefined, periodStart: string) {
  return useQuery({
    queryKey: ['hour-bank', userId, periodStart],
    enabled: !!userId,
    retry: false,
    queryFn: async (): Promise<number | null> => {
      const { data, error } = await supabase.rpc('hour_bank', { p_user_id: userId!, p_until: dayBefore(periodStart) });
      if (isPendingMigrationError(error)) return null;
      if (error) throw error;
      return data ?? 0;
    },
  });
}
