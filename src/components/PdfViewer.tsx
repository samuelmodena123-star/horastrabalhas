import { useEffect, useState } from 'react';
import { Download, ZoomIn, ZoomOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Caminho do arquivo no armazenamento privado de avisos. */
  path: string;
  name: string;
  /** Link de download (opcional), mostrado como botão no topo. */
  downloadUrl?: string;
}

/**
 * Mostra o PDF dentro do app, página por página, sem baixar o arquivo.
 *
 * Por que não abrir o PDF numa aba: no Android, o navegador costuma baixar o arquivo em vez de
 * mostrar. Aqui o próprio app desenha as páginas com o pdf.js (o mesmo leitor do Firefox), que
 * funciona igual no celular e no computador. A biblioteca só é carregada quando alguém abre um PDF.
 */
export function PdfViewer({ open, onOpenChange, path, name, downloadUrl }: Props) {
  // A área das páginas fica dentro do diálogo, que aparece numa etapa seguinte (portal).
  // Guardar o elemento em estado (e não num useRef) faz o efeito rodar de novo quando ele aparece;
  // com useRef, o efeito rodava antes, achava a área vazia e o PDF ficava em "Abrindo..." para sempre.
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [pages, setPages] = useState(0);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    // Espera o diálogo montar a área das páginas (o efeito roda de novo quando ela aparece).
    if (!container) return;
    setStatus('loading');
    (async () => {
      try {
        const [pdfjs, worker] = await Promise.all([
          import('pdfjs-dist/legacy/build/pdf.mjs'),
          import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
        ]);
        pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
        // Baixa pelo próprio login (as regras do armazenamento valem): nada de link público.
        const { data: blob, error } = await supabase.storage.from('avisos').download(path);
        if (error || !blob) throw error ?? new Error('Arquivo não encontrado');
        const doc = await pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
        if (cancelled) return;
        setPages(doc.numPages);
        container.replaceChildren();
        const width = container.clientWidth || 600;
        const ratio = window.devicePixelRatio || 1;
        for (let n = 1; n <= doc.numPages && !cancelled; n++) {
          const page = await doc.getPage(n);
          const base = page.getViewport({ scale: 1 });
          // Cabe na largura da tela; o zoom aumenta a partir disso.
          const scale = (width / base.width) * zoom;
          const viewport = page.getViewport({ scale: scale * ratio });
          const canvas = document.createElement('canvas');
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          canvas.style.width = `${viewport.width / ratio}px`;
          canvas.style.height = `${viewport.height / ratio}px`;
          canvas.className = 'mx-auto mb-3 block rounded border bg-white shadow-sm';
          canvas.setAttribute('aria-label', `Página ${n} de ${doc.numPages}`);
          container.appendChild(canvas);
          await page.render({ canvasContext: canvas.getContext('2d')!, viewport }).promise;
          if (n === 1 && !cancelled) setStatus('ready');
        }
      } catch (err) {
        console.error('Erro ao abrir PDF:', err);
        if (!cancelled) setStatus('error');
      }
    })();
    return () => { cancelled = true; };
  }, [open, path, zoom, container]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[90vh] max-w-4xl flex-col gap-3 p-3 sm:p-6">
        <DialogHeader>
          <DialogTitle className="truncate pr-6 text-base">{name}</DialogTitle>
          <DialogDescription className="sr-only">Visualização do PDF anexado ao aviso</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" aria-label="Diminuir" disabled={zoom <= 1} onClick={() => setZoom(z => Math.max(1, z - 0.5))}><ZoomOut className="h-4 w-4" /></Button>
          <Button size="sm" variant="outline" aria-label="Aumentar" disabled={zoom >= 3} onClick={() => setZoom(z => Math.min(3, z + 0.5))}><ZoomIn className="h-4 w-4" /></Button>
          {pages > 0 && <span className="text-xs text-muted-foreground">{pages} página(s)</span>}
          {downloadUrl && (
            <Button size="sm" variant="ghost" className="ml-auto gap-1" asChild>
              <a href={downloadUrl} download={name}><Download className="h-4 w-4" />Baixar</a>
            </Button>
          )}
        </div>
        <div className="relative min-h-0 flex-1 overflow-auto rounded-md bg-muted/40 p-2">
          {status === 'loading' && <p className="absolute inset-x-0 top-4 text-center text-sm text-muted-foreground">Abrindo o PDF…</p>}
          {status === 'error' && <p className="p-4 text-center text-sm text-destructive">Não foi possível mostrar o PDF aqui. Use o botão Baixar.</p>}
          <div ref={setContainer} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
