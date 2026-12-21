import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AnnouncementAttachment } from './AnnouncementAttachment';
import type { Announcement } from '@/hooks/useAnnouncements';

const mocks = vi.hoisted(() => ({ download: vi.fn(), from: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { storage: { from: mocks.from } },
}));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'user-1' } }) }));
vi.mock('./PdfViewer', () => ({ PdfViewer: () => null }));

const announcement: Announcement = {
  id: 'notice-1', title: 'Comunicado', message: 'Conteúdo', type: 'comunicado', pinned: false,
  audience: 'todos', target_sector: null, target_user: null, starts_at: '2026-12-21',
  expires_at: null, created_by: null, created_at: '2026-12-21T00:00:00Z',
  attachment_path: 'notice-1/documento.pdf', attachment_name: 'documento.pdf', attachment_type: 'application/pdf',
};

describe('AnnouncementAttachment', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.from.mockReturnValue({ download: mocks.download });
    mocks.download.mockResolvedValue({ data: new Blob(['pdf'], { type: 'application/pdf' }), error: null });
    vi.stubGlobal('URL', {
      ...URL,
      createObjectURL: vi.fn(() => 'blob:private-file'),
      revokeObjectURL: vi.fn(),
    });
  });

  it('lê o anexo com a sessão e oferece apenas um endereço local para baixar', async () => {
    const queryClient = new QueryClient();
    const view = render(<QueryClientProvider client={queryClient}><AnnouncementAttachment announcement={announcement} /></QueryClientProvider>);
    const download = await screen.findByRole('link', { name: 'Baixar' });

    expect(mocks.from).toHaveBeenCalledWith('avisos');
    expect(mocks.download).toHaveBeenCalledWith('notice-1/documento.pdf');
    expect(download).toHaveAttribute('href', 'blob:private-file');
    expect(download).toHaveAttribute('download', 'documento.pdf');

    view.unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:private-file');
  });
});
