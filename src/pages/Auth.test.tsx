import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Auth from './Auth';

const mocks = vi.hoisted(() => ({ signUp: vi.fn(), signIn: vi.fn(), navigate: vi.fn(), success: vi.fn(), error: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { auth: {
    signUp: mocks.signUp,
    signInWithPassword: mocks.signIn,
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    resetPasswordForEmail: vi.fn(),
  } },
}));
vi.mock('react-router-dom', async importOriginal => ({ ...(await importOriginal<typeof import('react-router-dom')>()), useNavigate: () => mocks.navigate }));
vi.mock('sonner', () => ({ toast: { success: mocks.success, error: mocks.error } }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const renderAuth = () => render(<MemoryRouter><Auth /></MemoryRouter>);

describe('Auth', () => {
  it('login de conta sem e-mail confirmado mostra a mensagem em português', async () => {
    mocks.signIn.mockResolvedValue({ error: { code: 'email_not_confirmed', message: 'Email not confirmed' } });
    renderAuth();
    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'ana@example.com' } });
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'segredo123' } });
    fireEvent.submit(screen.getByLabelText('E-mail').closest('form')!);
    await waitFor(() => expect(mocks.error).toHaveBeenCalledWith('Seu e-mail ainda não foi confirmado. Abra o link que enviamos ou fale com a gestão.'));
    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  it('cadastro mostra as dicas de senha e a força enquanto digita', () => {
    renderAuth();
    fireEvent.click(screen.getByRole('button', { name: /Cadastre-se|Criar conta|Não tem conta/i }));
    expect(screen.getByText('Força da senha')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'Cafe-Forte-2026' } });
    expect(screen.getByText('Senha forte')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar senha' }));
    expect(screen.getByLabelText('Senha')).toHaveAttribute('type', 'text');
  });

  it('login não mostra as dicas', () => {
    renderAuth();
    expect(screen.queryByText('Força da senha')).not.toBeInTheDocument();
  });
});
