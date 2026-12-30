import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ManagerScopeDialog } from './ManagerScopeDialog';
import type { Employee } from '@/hooks/useEmployees';

afterEach(cleanup);

const person = (over: Partial<Employee>): Employee => ({
  user_id: 'x', name: 'Fulana', sector: 'analista_fiscal', active: true, isAdmin: false, saturdayCompensation: false,
  workScheduleId: null, trackingStart: null, bankOpeningMinutes: null, approvalStatus: 'aprovado', hourTracking: true, ...over,
});
const sara = person({ user_id: 's', name: 'Sara Exemplo', sector: 'gestor' });
const team = [
  sara,
  person({ user_id: 'a', name: 'Ana Exemplo' }),
  person({ user_id: 'b', name: 'Bruno Exemplo', sector: 'assistente_administrativo' }),
  person({ user_id: 'c', name: 'Caio Exemplo', sector: 'assistente_administrativo' }),
];
const sectors = [
  { sector: 'assistente_administrativo', label: 'Assistente Administrativo', signup: true, active: true, sort: 10 },
  { sector: 'analista_fiscal', label: 'Analista Fiscal', signup: true, active: true, sort: 20 },
  { sector: 'gestor', label: 'Gestor(a) / Supervisor(a)', signup: false, active: true, sort: 90 },
];
const open = (onConfirm = vi.fn(), initial = { sectors: [] as string[], users: [] as string[] }) => {
  render(<ManagerScopeDialog person={sara} employees={team} sectors={sectors} initial={initial}
    title="Dar acesso" confirmLabel="Dar acesso" onConfirm={onConfirm} onCancel={vi.fn()} />);
  return onConfirm;
};

describe('ManagerScopeDialog', () => {
  it('quadro geral confirma com as listas vazias', () => {
    const onConfirm = open();
    fireEvent.click(screen.getByRole('button', { name: 'Dar acesso' }));
    expect(onConfirm).toHaveBeenCalledWith({ sectors: [], users: [] });
  });

  it('específico: equipes inteiras mais uma pessoa avulsa', () => {
    const onConfirm = open();
    fireEvent.click(screen.getByLabelText(/Equipes ou colaboradores específicos/));
    expect(screen.getByRole('button', { name: 'Dar acesso' })).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox', { name: /^Analista Fiscal/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Bruno Exemplo/ }));
    // Ana é analista: já está na equipe marcada, não aparece como avulsa.
    expect(screen.queryByRole('checkbox', { name: /Ana Exemplo/ })).not.toBeInTheDocument();
    expect(screen.getByText('Analista Fiscal + 1 pessoa')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Dar acesso' }));
    expect(onConfirm).toHaveBeenCalledWith({ sectors: ['analista_fiscal'], users: ['b'] });
  });

  it('abre com o que já estava salvo', () => {
    open(vi.fn(), { sectors: ['analista_fiscal', 'assistente_administrativo'], users: [] });
    expect(screen.getByText('Analista Fiscal e Assistente Administrativo')).toBeInTheDocument();
  });
});
