import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HourBankAdjustments } from './HourBankAdjustments';

// Acerto fictício já lançado: extras pagas.
const saved = [{ id: 'a1', date: '2026-11-30', kind: 'lancamento', minutes: -750, note: 'Extras pagas em novembro' }];
const db = vi.hoisted(() => ({ insert: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => {
  const chain = {
    select: () => chain, eq: () => chain, order: () => chain, gte: () => chain, lte: () => chain,
    then: (ok: (v: unknown) => void) => ok({ data: saved, error: null }),
  };
  return { supabase: {
    from: () => ({ ...chain, insert: (row: unknown) => { db.insert(row); return Promise.resolve({ error: null }); } }),
    rpc: () => Promise.resolve({ data: -1529, error: null }),
  } };
});
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'adm' } }) }));
vi.mock('@/utils/punchRules', async orig => ({ ...(await orig<object>()), getPunchToday: () => '2026-12-20' }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

// O Select do Radix usa funções do navegador que o jsdom não tem.
Element.prototype.scrollIntoView = vi.fn();
Element.prototype.hasPointerCapture = vi.fn(() => false);
Element.prototype.releasePointerCapture = vi.fn();

afterEach(cleanup);

describe('HourBankAdjustments', () => {
  it('mostra o saldo e os acertos e lança um zerar banco', async () => {
    render(<QueryClientProvider client={new QueryClient()}><HourBankAdjustments userId="u-ana" /></QueryClientProvider>);
    expect(await screen.findByText(/Lançamento -12:30/)).toBeTruthy();
    expect(await screen.findByText('-25:29')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Valor'), { target: { value: '00:00' } });
    fireEvent.change(screen.getByLabelText('Motivo'), { target: { value: 'Banco zerado pelo RH' } });
    // Lançamento de 00:00 não faz sentido: só "definir saldo" aceita zero.
    expect((screen.getByText('Lançar acerto') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByLabelText('Tipo de acerto'));
    fireEvent.click(await screen.findByRole('option', { name: 'Definir saldo' }));
    fireEvent.click(screen.getByText('Lançar acerto'));
    await waitFor(() => expect(db.insert).toHaveBeenCalledWith({
      user_id: 'u-ana', date: '2026-12-20', kind: 'definir', minutes: 0, note: 'Banco zerado pelo RH', created_by: 'adm',
    }));
  });
});
