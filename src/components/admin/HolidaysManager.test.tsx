import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HolidaysManager } from './HolidaysManager';

// Calendário fictício de 2099: Natal ligado, Carnaval desligado e um dia acrescentado pela gestão.
const db = vi.hoisted(() => ({
  rows: [] as { date: string; name: string; scope: string; active: boolean }[],
  update: vi.fn(), insert: vi.fn(), del: vi.fn(), rpc: vi.fn(), eq: vi.fn(),
}));
vi.mock('@/integrations/supabase/client', () => {
  const done = { error: null };
  const read = { select: () => read, gte: () => read, lte: () => read, order: () => read, then: (ok: (v: unknown) => void) => ok({ data: db.rows, error: null }) };
  const table = {
    ...read,
    update: (v: unknown) => { db.update(v); return { eq: (c: string, d: string) => { db.eq(c, d); return Promise.resolve(done); } }; },
    insert: (v: unknown) => { db.insert(v); return Promise.resolve(done); },
    delete: () => { db.del(); return { eq: (c: string, d: string) => { db.eq(c, d); return Promise.resolve(done); } }; },
  };
  return { supabase: { from: () => table, rpc: (...a: unknown[]) => { db.rpc(...a); return Promise.resolve(done); } } };
});
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'u-gestao' } }) }));
vi.mock('@/utils/timeUtils', async orig => ({ ...(await orig<object>()), getTodayDate: () => '2099-01-10' }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const renderIt = () => render(<QueryClientProvider client={new QueryClient()}><HolidaysManager /></QueryClientProvider>);

describe('HolidaysManager', () => {
  it('lista o ano, liga e desliga', async () => {
    db.rows = [
      { date: '2099-02-23', name: 'Carnaval (segunda)', scope: 'facultativo', active: false },
      { date: '2099-12-25', name: 'Natal', scope: 'nacional', active: true },
    ];
    renderIt();
    expect(await screen.findByText('Natal')).toBeTruthy();
    expect(screen.getByText('1 ligados em 2099')).toBeTruthy();
    expect(screen.getByText('Ponto facultativo')).toBeTruthy();
    fireEvent.click(screen.getByRole('switch', { name: 'Ligar Carnaval (segunda)' }));
    await waitFor(() => expect(db.update).toHaveBeenCalledWith({ active: true }));
    expect(db.eq).toHaveBeenCalledWith('date', '2099-02-23');
    // Feriado do calendário não tem botão de remover (só desligar).
    expect(screen.queryByRole('button', { name: 'Remover Natal' })).toBeNull();
  });

  it('acrescenta um dia (feriado transferido) e só ele pode ser removido', async () => {
    db.rows = [{ date: '2099-03-02', name: 'Transferido', scope: 'extra', active: true }];
    renderIt();
    fireEvent.click(await screen.findByRole('button', { name: 'Remover Transferido' }));
    await waitFor(() => expect(db.del).toHaveBeenCalled());
    fireEvent.change(screen.getByLabelText('Dia'), { target: { value: '2099-04-20' } });
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: ' Decreto 123 ' } });
    fireEvent.click(screen.getByRole('button', { name: /Acrescentar/ }));
    await waitFor(() => expect(db.insert).toHaveBeenCalledWith({ date: '2099-04-20', name: 'Decreto 123', scope: 'extra', active: true }));
  });

  it('ano vazio: oferece gerar o calendário', async () => {
    db.rows = [];
    renderIt();
    fireEvent.click(await screen.findByRole('button', { name: 'Gerar os feriados de 2099' }));
    await waitFor(() => expect(db.rpc).toHaveBeenCalledWith('seed_holidays', { p_year: 2099 }));
  });
});
