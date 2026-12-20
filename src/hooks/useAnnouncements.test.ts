import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useAnnouncements } from './useAnnouncements';

const mocks = vi.hoisted(() => ({
  remove: vi.fn(), deleteRow: vi.fn(), single: vi.fn(), invalidate: vi.fn(), success: vi.fn(), error: vi.fn(),
}));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'admin' } }) }));
vi.mock('@tanstack/react-query', () => ({
  useQuery: () => ({ data: [{ id: 'notice', attachment_path: 'admin/photo.jpg' }] }),
  useQueryClient: () => ({ invalidateQueries: mocks.invalidate }),
}));
vi.mock('sonner', () => ({ toast: { success: mocks.success, error: mocks.error } }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {
  storage: { from: () => ({ remove: mocks.remove }) },
  from: () => ({ delete: mocks.deleteRow }),
} }));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.deleteRow.mockReturnValue({ eq: () => ({ select: () => ({ single: mocks.single }) }) });
  mocks.single.mockResolvedValue({ data: { id: 'notice' }, error: null });
});

describe('Exclusão do aviso e anexo', () => {
  it('não apaga o arquivo se a exclusão do aviso falhar', async () => {
    mocks.single.mockResolvedValue({ data: null, error: new Error('falhou') });
    const { result } = renderHook(() => useAnnouncements(true));
    await result.current.remove('notice');
    expect(mocks.remove).not.toHaveBeenCalled();
    expect(mocks.success).not.toHaveBeenCalled();
    expect(mocks.error).toHaveBeenCalled();
  });
  it('exclui o aviso mesmo se a remoção do arquivo falhar', async () => {
    mocks.remove.mockResolvedValue({ error: new Error('indisponível') });
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { result } = renderHook(() => useAnnouncements(true));
    await result.current.remove('notice');
    expect(mocks.deleteRow).toHaveBeenCalled();
    expect(mocks.success).toHaveBeenCalledWith('Aviso excluído');
    expect(consoleError).toHaveBeenCalled();
    consoleError.mockRestore();
  });
  it('exclui o aviso antes do arquivo e atualiza a lista', async () => {
    mocks.remove.mockResolvedValue({ error: null });
    const { result } = renderHook(() => useAnnouncements(true));
    await result.current.remove('notice');
    expect(mocks.remove).toHaveBeenCalledWith(['admin/photo.jpg']);
    expect(mocks.deleteRow.mock.invocationCallOrder[0]).toBeLessThan(mocks.remove.mock.invocationCallOrder[0]);
    expect(mocks.success).toHaveBeenCalledWith('Aviso excluído');
    expect(mocks.invalidate).toHaveBeenCalled();
  });
});
