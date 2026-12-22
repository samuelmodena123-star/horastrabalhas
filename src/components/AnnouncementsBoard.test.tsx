import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AnnouncementsBoard } from './AnnouncementsBoard';

// Avisos fictícios: um novo, um fixado novo e um já lido.
const state = vi.hoisted(() => ({ available: true, read: new Set(['a3']) }));
vi.mock('@/hooks/useAnnouncements', () => ({
  ANNOUNCEMENT_COLORS: { aviso: '', folga: '' },
  ANNOUNCEMENT_LABELS: { aviso: 'Aviso', folga: 'Folga / Feriado' },
  useAnnouncements: () => ({ loading: false, error: null, reload: vi.fn(), announcements: [
    { id: 'a1', title: 'Reunião', message: 'Sexta às 9h', type: 'aviso', pinned: false, starts_at: '2099-01-02' },
    { id: 'a2', title: 'Escala de janeiro', message: 'Em anexo', type: 'folga', pinned: true, starts_at: '2099-01-01' },
    { id: 'a3', title: 'Aviso antigo', message: 'Já lido', type: 'aviso', pinned: false, starts_at: '2098-12-01' },
  ] }),
}));
vi.mock('@/hooks/useAnnouncementReads', () => ({
  useAnnouncementReads: () => ({ available: state.available, readByMe: (id: string) => state.read.has(id), markRead: { mutate: vi.fn(), isPending: false } }),
}));
vi.mock('./AnnouncementAttachment', () => ({ AnnouncementAttachment: () => null }));
afterEach(() => { cleanup(); state.available = true; });

describe('AnnouncementsBoard', () => {
  it('mostra os novos (fixado primeiro) e guarda os lidos a um clique', () => {
    render(<AnnouncementsBoard />);
    expect(screen.getByText('2 novos')).toBeTruthy();
    const titles = screen.getAllByRole('article').map(a => a.querySelector('h3')?.textContent);
    expect(titles).toEqual(['Escala de janeiro', 'Reunião']);
    expect(screen.queryByText('Aviso antigo')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Avisos lidos (1)' }));
    expect(screen.getByText('Aviso antigo')).toBeTruthy();
  });

  it('sem a leitura no banco, mostra tudo aberto', () => {
    state.available = false;
    render(<AnnouncementsBoard />);
    expect(screen.getByText('Aviso antigo')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Avisos lidos/ })).toBeNull();
  });
});
