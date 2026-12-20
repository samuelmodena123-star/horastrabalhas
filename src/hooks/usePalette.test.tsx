import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PaletteProvider } from './usePalette';
import { PalettePicker } from '@/components/PalettePicker';

const auth = vi.hoisted(() => ({ user: null as null | { id: string; user_metadata: Record<string, unknown> }, updateUser: vi.fn() }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: auth.user, loading: false }) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { auth: { updateUser: auth.updateUser } } }));

const tree = () => <PaletteProvider><PalettePicker /></PaletteProvider>;
const current = () => document.documentElement.dataset.palette;
const pick = (name: string) => {
  fireEvent.click(screen.getByRole('button', { name: 'Escolher cores do app' }));
  fireEvent.click(screen.getByRole('button', { name }));
};

beforeEach(() => { auth.updateUser.mockReset(); auth.user = { id: 'u1', user_metadata: { palette: 'verde' } }; });
afterEach(cleanup);

describe('paleta do colaborador', () => {
  it('aplica a cor da conta e volta à marca quando outra pessoa usa o aparelho', () => {
    const view = render(tree());
    expect(current()).toBe('verde');
    auth.user = { id: 'u2', user_metadata: {} };
    view.rerender(tree());
    expect(current()).toBe('amarelo');
  });
  it('salva a escolha na conta', async () => {
    auth.updateUser.mockResolvedValue({ error: null });
    render(tree());
    pick('Azul');
    await waitFor(() => expect(auth.updateUser).toHaveBeenCalledWith({ data: { palette: 'azul' } }));
    expect(current()).toBe('azul');
  });
  it('desfaz a troca quando não consegue salvar', async () => {
    auth.updateUser.mockResolvedValue({ error: new Error('offline') });
    render(tree());
    pick('Azul');
    await waitFor(() => expect(current()).toBe('verde'));
  });
});
