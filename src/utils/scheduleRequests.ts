import type { ScheduleRequest } from '@/hooks/useScheduleRequests';
import { fmtDateBR } from '@/utils/mirrorUtils';

/** Texto curto de um pedido: "Folga em 07/01/2027" ou "Troca com Gina: 07/01/2027 ↔ 10/01/2027". */
export function describeRequest(r: ScheduleRequest, nameOf: (id: string | null) => string): string {
  if (r.kind === 'folga') return `Folga em ${fmtDateBR(r.date)}`;
  return `Troca com ${nameOf(r.swapWith)}: ${fmtDateBR(r.date)}${r.swapDate ? ` ↔ ${fmtDateBR(r.swapDate)}` : ''}`;
}
