import { cleanup, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RhMirrorCheck } from './RhMirrorCheck';
import type { MirrorRow } from '@/utils/mirrorUtils';

// Espelho do RH fictício já salvo: 06/07 confere, 07/07 o RH tem 1h a menos.
const saved = {
  period_start: '2026-06-26', period_end: '2026-07-25',
  opening_balance_minutes: -60, closing_balance_minutes: -180, compensated_minutes: null, normal_minutes: 960, overtime_minutes: 0,
  days: [
    { date: '2026-07-06', punches: ['08:00', '12:00', '13:00', '17:00'], worked_minutes: null, note: '' },
    { date: '2026-07-07', punches: [], worked_minutes: 420, note: '' },
  ],
};
vi.mock('@/integrations/supabase/client', () => {
  const chain = { select: () => chain, eq: () => chain, maybeSingle: async () => ({ data: saved, error: null }) };
  return { supabase: { from: () => chain } };
});

const row = (date: string, worked: number): MirrorRow => ({
  date, weekday: 1, record: { totalMinutes: worked } as MirrorRow['record'], expected: 480, worked, balance: 0, isFuture: false, beforeStart: false,
});

afterEach(cleanup);

describe('RhMirrorCheck', () => {
  it('mostra quantos dias divergem e compara o banco de horas', async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <RhMirrorCheck
          userId="u" start="2026-06-26" end="2026-07-25" rows={[row('2026-07-06', 480), row('2026-07-07', 480)]}
          app={{ bankBefore: -60, bankNow: -120, normal: 960, overtime: 0, compensated: 0 }}
        />
      </QueryClientProvider>,
    );
    expect(await screen.findByText('1 de 2 dias com diferença.')).toBeTruthy();
    expect(screen.getByText('Diferente')).toBeTruthy();
    expect(screen.getByText('-03:00')).toBeTruthy(); // saldo atual do RH
    expect(screen.getByText('+01:00')).toBeTruthy(); // app tem 1h a mais em 07/07
  });
});
