import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from './useAuth';

// Simula o cliente do Supabase: guardamos o callback do onAuthStateChange
// para poder disparar eventos de autenticação manualmente no teste.
const auth = vi.hoisted(() => ({
  listener: null as null | ((event: string, session: unknown) => void),
  profileFetches: 0,
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: {
      onAuthStateChange: (cb: (event: string, session: unknown) => void) => {
        auth.listener = cb;
        return { data: { subscription: { unsubscribe: () => {} } } };
      },
      getSession: () => new Promise(() => {}),
      signOut: async () => {},
    },
    from: () => ({
      select: () => ({
        eq: () => ({
          single: async () => {
            auth.profileFetches += 1;
            return { data: { name: 'Ana', sector: 'analista_fiscal' } };
          },
        }),
      }),
    }),
    rpc: async () => ({ data: false }),
  },
}));

const seenUsers: unknown[] = [];
function Probe() {
  const { user, profile } = useAuth();
  if (user && seenUsers.at(-1) !== user) seenUsers.push(user);
  return <output data-testid="name">{profile?.name ?? ''}</output>;
}

const sessionFor = (id: string, token: string) => ({ access_token: token, user: { id } });

afterEach(cleanup);

describe('useAuth', () => {
  it('mantém o mesmo user quando o Supabase reemite a sessão ao voltar para a aba', async () => {
    render(<AuthProvider><Probe /></AuthProvider>);

    act(() => auth.listener!('INITIAL_SESSION', sessionFor('u1', 'a')));
    await waitFor(() => expect(screen.getByTestId('name')).toHaveTextContent('Ana'));

    // Ao voltar para a janela, o Supabase manda SIGNED_IN com um objeto novo, mesmo id.
    act(() => auth.listener!('SIGNED_IN', sessionFor('u1', 'b')));
    act(() => auth.listener!('TOKEN_REFRESHED', sessionFor('u1', 'c')));
    await new Promise(r => setTimeout(r, 10));

    expect(seenUsers).toHaveLength(1); // o objeto user não mudou
    expect(auth.profileFetches).toBe(1); // o perfil não foi buscado de novo

    // Trocar de usuário de verdade ainda atualiza tudo.
    act(() => auth.listener!('SIGNED_IN', sessionFor('u2', 'd')));
    await waitFor(() => expect(auth.profileFetches).toBe(2));
    expect(seenUsers).toHaveLength(2);
  });
});
