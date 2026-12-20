import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DbStatus } from './DbStatus';
import { migrationFile, missingMigrations } from '@/utils/migrations';

const rpc = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: (...args: unknown[]) => rpc(...args) } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

afterEach(() => { cleanup(); rpc.mockReset(); });

describe('DbStatus', () => {
  it('lista as migrações faltando em ordem', () => {
    expect(missingMigrations({ '0024': false, '0011': true, '0019': false })).toEqual(['0019', '0024']);
  });

  it('acha o arquivo de cada migração', () => {
    expect(migrationFile('0024')?.name).toBe('hour bank adjustments');
    expect(migrationFile('9999')).toBeNull();
  });

  it('diz que está tudo aplicado', async () => {
    rpc.mockResolvedValue({ data: { '0024': true, '0025': true }, error: null });
    render(<DbStatus />);
    expect(await screen.findByText(/Todas as 2 migrações verificadas estão aplicadas/)).toBeTruthy();
  });

  it('sem a 0025, aponta a 0025 e mostra o SQL dela com o NOTIFY', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'Could not find the function public.db_status' } });
    render(<DbStatus />);
    expect(await screen.findByText(/A migração 0025 ainda não foi aplicada/)).toBeTruthy();
    fireEvent.click(screen.getByText('Ver SQL'));
    const box = await screen.findByLabelText('SQL da migração 0025') as HTMLTextAreaElement;
    await waitFor(() => expect(box.value).toMatch(/DROP TABLE IF EXISTS public\.penalties/));
    expect(box.value).toMatch(/NOTIFY pgrst, 'reload schema';/);
  });
});
