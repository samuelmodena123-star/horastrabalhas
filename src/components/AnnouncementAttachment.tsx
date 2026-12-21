import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, ExternalLink, FileText } from 'lucide-react';
import { PdfViewer } from './PdfViewer';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Announcement } from '@/hooks/useAnnouncements';
import { Button } from '@/components/ui/button';

export function AnnouncementAttachment({ announcement }: { announcement: Announcement }) {
  const { user } = useAuth();
  const [imageError, setImageError] = useState(false);
  const [viewing, setViewing] = useState(false);
  const [url, setUrl] = useState<string>();
  const isImage = announcement.attachment_type === 'image/png' || announcement.attachment_type === 'image/jpeg';
  const { data: blob, isLoading, error, refetch } = useQuery({
    queryKey: ['announcement-file', user?.id, announcement.attachment_path],
    enabled: !!announcement.attachment_path,
    queryFn: async () => {
      // O login é verificado em cada leitura; nenhum link de acesso fica sobrando para reutilizar.
      const { data, error } = await supabase.storage.from('avisos').download(announcement.attachment_path!);
      if (error || !data) throw error ?? new Error('Anexo não encontrado');
      return data;
    },
  });
  useEffect(() => {
    if (!blob) return setUrl(undefined);
    const objectUrl = URL.createObjectURL(blob);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [blob]);
  if (!announcement.attachment_path) return null;
  return (
    <div className="space-y-2 pt-2">
      {isImage && url && !imageError && (
        <a href={url} target="_blank" rel="noopener noreferrer" aria-label={`Ampliar imagem: ${announcement.attachment_name}`}>
          <img src={url} alt={announcement.attachment_name || 'Imagem do aviso'} onError={() => setImageError(true)} className="max-h-72 w-full rounded-lg border object-contain bg-background" />
        </a>
      )}
      {/* PDF: lê dentro do app; baixar é opcional. */}
      {!isImage && (
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" className="max-w-full" onClick={() => setViewing(true)}>
            <FileText className="mr-2 h-4 w-4 shrink-0" /><span className="truncate">Ver PDF: {announcement.attachment_name}</span>
          </Button>
          {url && <Button variant="ghost" size="sm" asChild><a href={url} download={announcement.attachment_name || 'aviso.pdf'}><Download className="mr-2 h-4 w-4" />Baixar</a></Button>}
        </div>
      )}
      {!isImage && (
        <PdfViewer open={viewing} onOpenChange={setViewing} path={announcement.attachment_path}
          name={announcement.attachment_name || 'aviso.pdf'} downloadUrl={url} />
      )}
      {isLoading && <p className="text-xs text-muted-foreground">Carregando anexo...</p>}
      {(error || imageError) && <div className="text-sm text-destructive">Não foi possível abrir o anexo. <Button variant="link" size="sm" onClick={() => { setImageError(false); refetch(); }}>Tentar novamente</Button></div>}
      {url && isImage && imageError && <a className="inline-flex max-w-full items-center gap-2 text-sm text-primary underline" href={url} target="_blank" rel="noopener noreferrer"><ExternalLink className="h-4 w-4 shrink-0" /><span className="truncate">Abrir {announcement.attachment_name}</span></a>}
    </div>
  );
}
