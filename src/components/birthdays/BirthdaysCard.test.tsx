import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BirthdaysCard } from './BirthdaysCard';

const state = vi.hoisted(() => ({ list: [] as { user_id: string; name: string; birthday: string; is_me: boolean }[], available: true }));
vi.mock('@/utils/punchRules', () => ({ getPunchToday: () => '2099-12-29' }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ profile: { name: 'Ana Teste' } }) }));
vi.mock('@/hooks/useBirthdays', () => ({ useUpcomingBirthdays: () => state }));
afterEach(() => { cleanup(); state.list = []; state.available = true; });

describe('BirthdaysCard', () => {
  it('não aparece sem aniversariantes', () => {
    const { container } = render(<BirthdaysCard />);
    expect(container.innerHTML).toBe('');
  });

  it('felicita o aniversariante, destaca os de hoje e lista os próximos', () => {
    state.list = [
      { user_id: 'a', name: 'Ana Teste', birthday: '2099-12-29', is_me: true },
      { user_id: 'b', name: 'Bia Exemplo', birthday: '2099-12-29', is_me: false },
      { user_id: 'c', name: 'Caio Exemplo', birthday: '2100-01-03', is_me: false },
    ];
    render(<BirthdaysCard />);
    expect(screen.getByText('Feliz aniversário, Ana!')).toBeTruthy();
    expect(screen.getByText('Bia Exemplo')).toBeTruthy();
    expect(screen.getByText('03/01')).toBeTruthy();
    expect(screen.getByText('em 5 dias')).toBeTruthy();
  });
});
