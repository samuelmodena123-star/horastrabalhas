/**
 * Explica por que uma chamada a uma função do Lovable Cloud (edge function) falhou.
 * A função devolve `{ error }` em português quando ela mesma recusa; quando quem responde é o
 * servidor (função não publicada, sessão vencida, tempo esgotado), o corpo traz outro formato,
 * e sem esta tradução a pessoa só via "não foi possível" sem saber o motivo.
 */
export function describeFunctionError(
  fn: string,
  status: number | undefined,
  body: { error?: string; message?: string; code?: string | number } | null,
  errorName?: string,
): string {
  if (body?.error) return body.error;
  const code = status ? ` (código ${status})` : '';
  if (errorName === 'FunctionsFetchError' || (!status && !body)) {
    return 'Sem conexão com o servidor. Verifique a internet e tente de novo.';
  }
  if (status === 404) return `A função ${fn} não está publicada no Lovable Cloud${code}.`;
  if (status === 401 || status === 403) return `Sua sessão expirou. Saia e entre de novo${code}.`;
  if (status === 413) return `A foto é grande demais${code}. Tente uma foto com menos zoom.`;
  if (status === 504 || status === 546 || status === 408) {
    return `A leitura demorou demais e o servidor desistiu${code}. Tente de novo em alguns minutos.`;
  }
  const detail = body?.message ? `: ${body.message}` : '';
  return `A função ${fn} falhou${code}${detail}.`;
}
