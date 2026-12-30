import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useEmployees } from './useEmployees';

const db = vi.hoisted(() => ({ profiles: vi.fn(), roles: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: (table: string) => ({
    select: (cols: string) => table === 'profiles'
      ? { order: () => db.profiles(cols) }
      : db.roles(),
  }) },
}));

const ana = { user_id: 'u1', name: 'Ana', sector: 'analista_fiscal', active: true, saturday_compensation: false, approval_status: 'aprovado' };

beforeEach(() => {
  vi.clearAllMocks();
  db.roles.mockResolvedValue({ data: [{ user_id: 'u1', role: 'admin' }], error: null });
});

describe('useEmployees', () => {
  it('lists employees even when the database lacks work_schedule_id (migration 0011 not applied)', async () => {
    db.profiles.mockImplementation(async (cols: string) => cols.includes('work_schedule_id')
      ? { data: null, error: { code: '42703', message: 'column profiles.work_schedule_id does not exist' } }
      : { data: [ana], error: null });
    const { result } = renderHook(() => useEmployees());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBeNull();
    expect(result.current.employees).toEqual([expect.objectContaining({ name: 'Ana', isAdmin: true, workScheduleId: null })]);
    expect(db.profiles).toHaveBeenCalledTimes(5);
  });

  it('keeps the hour tracking column when only manages_sector (0034) is missing', async () => {
    db.profiles.mockImplementation(async (cols: string) => cols.includes('manages_sector')
      ? { data: null, error: { code: '42703', message: 'column profiles.manages_sector does not exist' } }
      : { data: [{ ...ana, hour_tracking: false }], error: null });
    const { result } = renderHook(() => useEmployees());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.employees).toEqual([expect.objectContaining({ hourTracking: false, managesSector: undefined })]);
    expect(db.profiles).toHaveBeenCalledTimes(3);
  });

  it('keeps manages_sector when only the scope lists (0035) are missing', async () => {
    db.profiles.mockImplementation(async (cols: string) => cols.includes('manages_users')
      ? { data: null, error: { code: '42703', message: 'column profiles.manages_users does not exist' } }
      : { data: [{ ...ana, manages_sector: 'analista_fiscal' }], error: null });
    const { result } = renderHook(() => useEmployees());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.employees).toEqual([expect.objectContaining({ managesSector: 'analista_fiscal', managesSectors: undefined })]);
    expect(db.profiles).toHaveBeenCalledTimes(2);
  });

  it('reads the scope lists (0035)', async () => {
    db.profiles.mockResolvedValue({ data: [{ ...ana, manages_sector: null, manages_sectors: ['analista_fiscal', 'assistente_administrativo'], manages_users: ['u7'] }], error: null });
    const { result } = renderHook(() => useEmployees());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.employees).toEqual([expect.objectContaining({ managesSectors: ['analista_fiscal', 'assistente_administrativo'], managesUsers: ['u7'] })]);
    expect(db.profiles).toHaveBeenCalledTimes(1);
  });

  it('reports other errors instead of showing an empty list', async () => {
    db.profiles.mockResolvedValue({ data: null, error: { code: '42501', message: 'permission denied' } });
    const { result } = renderHook(() => useEmployees());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe('permission denied');
    expect(db.profiles).toHaveBeenCalledTimes(1);
  });
});
