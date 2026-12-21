import { cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PdfViewer } from './PdfViewer';

const download = vi.fn().mockResolvedValue({ data: new Blob(['%PDF']), error: null });
vi.mock('@/integrations/supabase/client', () => ({ supabase: { storage: { from: () => ({ download }) } } }));
vi.mock('pdfjs-dist/legacy/build/pdf.mjs', () => ({
  GlobalWorkerOptions: {},
  getDocument: () => ({ promise: Promise.resolve({ numPages: 0 }) }),
}));
vi.mock('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url', () => ({ default: 'worker.js' }));

afterEach(cleanup);

describe('PdfViewer', () => {
  it('busca o arquivo quando o diálogo abre (a área das páginas aparece depois)', async () => {
    render(<PdfViewer open onOpenChange={() => {}} path="avisos/escala.pdf" name="escala.pdf" />);
    await waitFor(() => expect(download).toHaveBeenCalledWith('avisos/escala.pdf'));
  });
});
