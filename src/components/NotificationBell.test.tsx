import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NotificationBell } from './NotificationBell';

// Dados fictícios: dois avisos, um já lido, e um publicado pela própria pessoa.
const state = vi.hoisted(() => ({
  isAdmin: false,
  read: new Set<string>(['a2']),
  markRead: vi.fn(),
  available: true,
}));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'u-eu' }, isAdmin: state.isAdmin }) }));
vi.mock('@/hooks/useAnnouncements', () => ({
  useAnnouncements: () => ({ announcements: [
    { id: 'a1', title: 'Boas férias!', message: 'Suas férias vão de 04/01 a 17/01/2099.', starts_at: '2098-12-21', created_by: 'u-gestao' },
    { id: 'a2', title: 'Aviso lido', message: 'Já li', starts_at: '2098-12-20', created_by: 'u-gestao' },
    { id: 'a3', title: 'Meu aviso', message: 'Eu publiquei', starts_at: '2098-12-20', created_by: 'u-eu' },
  ] }),
}));
vi.mock('@/hooks/useAnnouncementReads', () => ({
  useAnnouncementReads: () => ({ available: state.available, readByMe: (id: string) => state.read.has(id), markRead: { mutate: state.markRead, isPending: false } }),
}));
vi.mock('@/hooks/useAdjustments', () => ({ useAdjustments: () => ({ query: { data: [{}, {}] } }) }));
vi.mock('@/hooks/useScheduleRequests', () => ({ useScheduleRequests: () => ({ query: { data: [{}] } }) }));
vi.mock('sonner', () => ({ toast: { error: vi.fn() } }));

afterEach(() => { cleanup(); vi.clearAllMocks(); state.isAdmin = false; state.available = true; });
const renderIt = () => render(<MemoryRouter><NotificationBell /></MemoryRouter>);

describe('NotificationBell', () => {
  it('conta só o que a pessoa ainda não leu (e não o que ela mesma publicou)', async () => {
    renderIt();
    const bell = screen.getByRole('button', { name: 'Notificações: 1 nova(s)' });
    fireEvent.click(bell);
    expect(await screen.findByText('Boas férias!')).toBeTruthy();
    expect(screen.queryByText('Aviso lido')).toBeNull();
    expect(screen.queryByText('Meu aviso')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Marcar "Boas férias!" como lido' }));
    await waitFor(() => expect(state.markRead).toHaveBeenCalledWith('a1', expect.anything()));
  });

  it('para a gestão, soma os pedidos esperando resposta', async () => {
    state.isAdmin = true;
    renderIt();
    fireEvent.click(screen.getByRole('button', { name: 'Notificações: 4 nova(s)' }));
    expect(await screen.findByText('Esperando a gestão')).toBeTruthy();
    expect(screen.getByText(/pedido\(s\) de ajuste de ponto/)).toBeTruthy();
  });

  it('some se o banco ainda não tem a confirmação de leitura', () => {
    state.available = false;
    renderIt();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
