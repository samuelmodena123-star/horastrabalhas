import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AdjustmentsManager } from './AdjustmentsManager';
import type { Employee } from '@/hooks/useEmployees';

// Pedido fictício: faltou a saída do dia 06/07.
const pending = [{
  id: 'p1', user_id: 'u-ana', date: '2026-07-06', entry1: '08:00', exit1: '12:00', entry2: '13:00', exit2: '17:00',
  reason: 'Esqueci de bater a saída', status: 'pendente', review_note: null, created_at: '2026-07-07T12:00:00Z',
}];
const db = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => {
  const chain = { select: () => chain, order: () => chain, eq: () => chain, then: (ok: (v: unknown) => void) => ok({ data: pending, error: null }) };
  return { supabase: { from: () => chain, rpc: db.rpc } };
});
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const ana = { user_id: 'u-ana', name: 'Ana Teste' } as Employee;

afterEach(cleanup);

describe('AdjustmentsManager', () => {
  it('mostra o ponto atual ao lado do pedido e aprova com a resposta', async () => {
    db.rpc.mockResolvedValue({ data: null, error: null });
    const onReviewed = vi.fn();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <AdjustmentsManager employees={[ana]} onReviewed={onReviewed}
          records={[{ id: 'r', userId: 'u-ana', date: '2026-07-06', dayType: 'work', entry1: '08:00', exit1: '12:00', entry2: '13:00', totalMinutes: 240 }]} />
      </QueryClientProvider>,
    );
    expect(await screen.findByText('Ana Teste · 06/07/2026')).toBeTruthy();
    expect(screen.getByText('Hoje no ponto: 08:00 · 12:00 · 13:00 · --')).toBeTruthy();
    fireEvent.change(screen.getByPlaceholderText('Resposta (opcional)'), { target: { value: 'Conferido' } });
    fireEvent.click(screen.getByText('Aprovar'));
    await waitFor(() => expect(db.rpc).toHaveBeenCalledWith('review_adjustment', { p_request_id: 'p1', p_approve: true, p_note: 'Conferido' }));
    await waitFor(() => expect(onReviewed).toHaveBeenCalled());
  });
});
