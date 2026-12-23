import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { describeFunctionError } from '@/utils/functionErrors';
import { isPendingMigrationError } from '@/utils/dbErrors';
import { normalizeRhMirror, RhMirror, rhMirrorFromDb, rhMirrorToDb } from '@/utils/rhMirror';

/**
 * Espelho do RH salvo para o período.
 * `undefined` = carregando; `null` = nada salvo; `'sem_migracao'` = banco sem a 0020.
 */
export function useRhMirror(userId: string | undefined, periodStart: string) {
  const qc = useQueryClient();
  const key = ['rh-mirror', userId, periodStart];

  const query = useQuery({
    queryKey: key,
    enabled: !!userId,
    retry: false,
    queryFn: async (): Promise<RhMirror | null | 'sem_migracao'> => {
      const { data, error } = await supabase.from('rh_mirrors').select('*')
        .eq('user_id', userId!).eq('period_start', periodStart).maybeSingle();
      if (isPendingMigrationError(error)) return 'sem_migracao';
      if (error) throw error;
      return data ? rhMirrorFromDb(data) : null;
    },
  });

  const save = useMutation({
    mutationFn: async (mirror: RhMirror) => {
      // Fica salvo no período aberto no app, para a conferência achar de novo.
      const { error } = await supabase.from('rh_mirrors')
        .upsert(rhMirrorToDb({ ...mirror, periodStart }, userId!), { onConflict: 'user_id,period_start' });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: key }),
  });

  const remove = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('rh_mirrors').delete().eq('user_id', userId!).eq('period_start', periodStart);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: key }),
  });

  return { query, save, remove };
}

/**
 * Reduz a foto (lado maior até 1800 px, JPEG) antes de enviar: o envio fica rápido no 4G
 * e continua legível para a IA.
 */
export async function shrinkPhoto(file: File, maxSide = 1800): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.85);
}

/** Envia a foto para a função `ler-espelho` (IA do Lovable Cloud) e valida o que voltou. */
export async function readRhPhoto(file: File, period: { start: string; end: string }): Promise<RhMirror> {
  // Formatos que o navegador não abre (ex.: HEIC do iPhone em alguns aparelhos) falham aqui.
  const image = await shrinkPhoto(file).catch(() => {
    throw new Error('Não consegui abrir essa foto. Tire de novo ou envie em JPG ou PNG.');
  });
  const { data, error } = await supabase.functions.invoke('ler-espelho', { body: { image } });
  if (error) {
    // A função devolve a mensagem em português no corpo; se quem respondeu foi o servidor
    // (função não publicada, sessão vencida, tempo esgotado), o motivo vem do código da resposta.
    const context = (error as { context?: unknown }).context;
    const response = context instanceof Response ? context : undefined;
    const body = response ? await response.clone().json().catch(() => null) : null;
    throw new Error(describeFunctionError('ler-espelho', response?.status, body, (error as Error).name));
  }
  if (data?.error) throw new Error(data.error);
  return normalizeRhMirror(data?.mirror, period);
}
