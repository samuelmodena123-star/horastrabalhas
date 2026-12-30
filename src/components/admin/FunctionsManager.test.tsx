import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FunctionsManager } from './FunctionsManager';
import type { Employee } from '@/hooks/useEmployees';

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(), update: vi.fn(), reload: vi.fn(),
  state: { available: true },
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: mocks.rpc,
    from: () => ({ update: (changes: unknown) => ({ eq: (_c: string, v: string) => mocks.update(changes, v) }) }),
  },
}));
vi.mock('@/hooks/useSectors', () => ({
  useSectors: () => ({
    available: mocks.state.available,
    reload: mocks.reload,
    sectors: [
      { sector: 'analista_fiscal', label: 'Analista Fiscal', signup: true, active: true, sort: 20 },
      { sector: 'gestor', label: 'Gestor(a) / Supervisor(a)', signup: false, active: true, sort: 90 },
    ],
  }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
afterEach(() => { cleanup(); vi.clearAllMocks(); mocks.state.available = true; });

const person = (over: Partial<Employee>): Employee => ({
  user_id: 'x', name: 'Fulana', sector: 'analista_fiscal', active: true, isAdmin: false, saturdayCompensation: false,
  workScheduleId: null, trackingStart: null, bankOpeningMinutes: null, approvalStatus: 'aprovado', hourTracking: true, ...over,
});
const team = [
  person({ user_id: 'a', name: 'Ana Exemplo' }),
  person({ user_id: 'b', name: 'Bruno Exemplo' }),
  person({ user_id: 'g', name: 'Gil Exemplo', sector: 'gestor', isAdmin: true, managesSector: 'analista_fiscal' }),
];

describe('FunctionsManager', () => {
  it('sem a 0034 pede a migração', () => {
    mocks.state.available = false;
    render(<FunctionsManager employees={team} />);
    expect(screen.getByText(/aplique a migração 0034/)).toBeInTheDocument();
  });

  it('mostra quantas pessoas e quem é gestor de cada função', () => {
    render(<FunctionsManager employees={team} />);
    expect(screen.getByText('2 pessoas')).toBeInTheDocument();
    expect(screen.getByText('Gestão: Gil Exemplo')).toBeInTheDocument();
    expect(screen.getByText('Acesso de administrador')).toBeInTheDocument();
  });

  it('cria uma função nova pelo nome', async () => {
    mocks.rpc.mockResolvedValue({ data: 'estagiario', error: null });
    const onChanged = vi.fn();
    render(<FunctionsManager employees={team} onChanged={onChanged} />);
    fireEvent.change(screen.getByLabelText('Nova função'), { target: { value: 'Estagiário' } });
    fireEvent.click(screen.getByRole('button', { name: /Criar função/ }));
    await waitFor(() => expect(mocks.rpc).toHaveBeenCalledWith('create_sector', { p_label: 'Estagiário', p_signup: true }));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(mocks.reload).toHaveBeenCalled();
  });

  it('renomeia só quando confirma', async () => {
    mocks.update.mockResolvedValue({ error: null });
    render(<FunctionsManager employees={team} />);
    fireEvent.change(screen.getByLabelText('Nome da função Analista Fiscal'), { target: { value: 'Analista' } });
    expect(mocks.update).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Salvar nome' }));
    await waitFor(() => expect(mocks.update).toHaveBeenCalledWith({ label: 'Analista' }, 'analista_fiscal'));
  });
});
