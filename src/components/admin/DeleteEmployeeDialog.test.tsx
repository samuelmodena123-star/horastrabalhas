import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DeleteEmployeeDialog } from './DeleteEmployeeDialog';
import type { Employee } from '@/hooks/useEmployees';
import { toast } from 'sonner';

const db = vi.hoisted(() => ({ rpc: vi.fn(), remove: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: db.rpc,
    storage: { from: () => ({ remove: db.remove }) },
  },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));

const bia: Employee = {
  user_id: 'u-bia', name: 'Bia Souza', sector: 'analista_fiscal', active: true, isAdmin: false,
  saturdayCompensation: false, workScheduleId: null, approvalStatus: 'aprovado', trackingStart: '2026-01-01', bankOpeningMinutes: 0, hourTracking: true,
};

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe('DeleteEmployeeDialog', () => {
  it('only enables the button after the name is typed, then deletes data and files', async () => {
    db.rpc.mockResolvedValue({ data: [{ arquivos: ['u-bia/a.pdf'], login_removido: true }], error: null });
    db.remove.mockResolvedValue({ error: null });
    const onDeleted = vi.fn();
    render(<DeleteEmployeeDialog employee={bia} onClose={vi.fn()} onDeleted={onDeleted} />);

    const button = screen.getByRole('button', { name: 'Apagar de vez' });
    expect(button).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/Digite o nome/), { target: { value: 'bia' } });
    expect(button).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/Digite o nome/), { target: { value: ' bia souza ' } });
    expect(button).toBeEnabled();

    fireEvent.click(button);
    await waitFor(() => expect(onDeleted).toHaveBeenCalled());
    expect(db.rpc).toHaveBeenCalledWith('admin_delete_employee', { p_user_id: 'u-bia' });
    expect(db.remove).toHaveBeenCalledWith(['u-bia/a.pdf']);
  });

  it('keeps the dialog open when the database refuses', async () => {
    db.rpc.mockResolvedValue({ data: null, error: { message: 'Apenas o administrador apaga colaboradores.' } });
    const onDeleted = vi.fn();
    render(<DeleteEmployeeDialog employee={bia} onClose={vi.fn()} onDeleted={onDeleted} />);
    fireEvent.change(screen.getByLabelText(/Digite o nome/), { target: { value: 'Bia Souza' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apagar de vez' }));
    await waitFor(() => expect(db.rpc).toHaveBeenCalled());
    expect(onDeleted).not.toHaveBeenCalled();
    expect(db.remove).not.toHaveBeenCalled();
  });

  it('explains in Portuguese when the database lacks the migration', async () => {
    db.rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'Could not find the function public.admin_delete_employee(p_user_id) in the schema cache' } });
    render(<DeleteEmployeeDialog employee={bia} onClose={vi.fn()} onDeleted={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(/Digite o nome/), { target: { value: 'Bia Souza' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apagar de vez' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/Aplique a migração 0015/)));
  });
});
