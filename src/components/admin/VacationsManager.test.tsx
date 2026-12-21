import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { VacationsManager } from './VacationsManager';
import type { Employee } from '@/hooks/useEmployees';

// Dados fictícios. Uma férias já lançada, de outra pessoa, para a lista.
const saved = [{ id: 'v1', user_id: 'u-bia', start_date: '2099-02-01', end_date: '2099-02-10', note: null }];
const db = vi.hoisted(() => ({ rpc: vi.fn() }));
const sonner = vi.hoisted(() => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));
const push = vi.hoisted(() => ({ sendPush: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => {
  const chain = { select: () => chain, order: () => chain, limit: () => chain, then: (ok: (v: unknown) => void) => ok({ data: saved, error: null }) };
  return { supabase: { from: () => chain, rpc: db.rpc } };
});
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'u-gestao' } }) }));
vi.mock('sonner', () => sonner);
vi.mock('@/utils/push', () => push);

const people = [
  { user_id: 'u-ana', name: 'Ana Teste', active: true, approvalStatus: 'aprovado' },
  { user_id: 'u-bia', name: 'Bia Teste', active: true, approvalStatus: 'aprovado' },
] as Employee[];

// O Select do Radix não abre no jsdom: no teste ele vira um <select> comum, com o mesmo comportamento.
vi.mock('@/components/ui/select', () => ({
  Select: ({ value, onValueChange, children }: { value: string; onValueChange: (v: string) => void; children: React.ReactNode }) =>
    <select value={value} onChange={e => onValueChange(e.target.value)}><option value="" />{children}</select>,
  SelectTrigger: () => null,
  SelectValue: () => null,
  SelectContent: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  SelectItem: ({ value, children }: { value: string; children: React.ReactNode }) => <option value={value}>{children}</option>,
}));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const renderIt = (onRecordsChanged = vi.fn()) => render(
  <QueryClientProvider client={new QueryClient()}>
    <VacationsManager employees={people} onRecordsChanged={onRecordsChanged} />
  </QueryClientProvider>,
);

describe('VacationsManager', () => {
  it('lista as férias marcadas', async () => {
    renderIt();
    expect(await screen.findByText('Bia Teste')).toBeTruthy();
    expect(await screen.findByText('01/02/2099 a 10/02/2099')).toBeTruthy();
  });

  it('lança as férias, avisa os dias pulados e manda a notificação', async () => {
    db.rpc.mockResolvedValue({ data: { id: 'v2', marked: 9, skipped: ['2099-03-02'], back: '2099-03-15', announced: true }, error: null });
    const onRecordsChanged = vi.fn();
    renderIt(onRecordsChanged);
    await screen.findByText('01/02/2099 a 10/02/2099');
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'u-ana' } });
    fireEvent.change(screen.getByLabelText('Primeiro dia'), { target: { value: '2099-03-02' } });
    fireEvent.change(screen.getByLabelText('Último dia'), { target: { value: '2099-03-13' } });
    expect(screen.getByText('12 dias corridos')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Lançar férias/ }));
    await waitFor(() => expect(db.rpc).toHaveBeenCalledWith('register_vacation',
      { p_user: 'u-ana', p_start: '2099-03-02', p_end: '2099-03-13', p_note: undefined }));
    await waitFor(() => expect(onRecordsChanged).toHaveBeenCalled());
    expect(sonner.toast.warning).toHaveBeenCalledWith(expect.stringContaining('02/03'), expect.anything());
    expect(push.sendPush).toHaveBeenCalledWith({ userIds: ['u-ana'] }, 'Boas férias!', expect.stringContaining('02/03 a 13/03'), '/');
  });

  it('não lança sem colaborador', async () => {
    renderIt();
    await screen.findByText('01/02/2099 a 10/02/2099');
    fireEvent.click(screen.getByRole('button', { name: /Lançar férias/ }));
    expect(sonner.toast.error).toHaveBeenCalledWith('Escolha o colaborador.');
    expect(db.rpc).not.toHaveBeenCalled();
  });

  it('cancelar pede confirmação e chama o banco', async () => {
    db.rpc.mockResolvedValue({ data: null, error: null });
    renderIt();
    fireEvent.click(await screen.findByRole('button', { name: /Cancelar/ }));
    expect(screen.getByText('Cancelar estas férias?')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar férias' }));
    await waitFor(() => expect(db.rpc).toHaveBeenCalledWith('cancel_vacation', { p_id: 'v1' }));
  });
});
