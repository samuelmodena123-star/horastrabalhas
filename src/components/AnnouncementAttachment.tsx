import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Paperclip, ExternalLink } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Announcement } from '@/hooks/useAnnouncements';
import { Button } from '@/components/ui/button';

export function AnnouncementAttachment({ announcement }: { announcement: Announcement }) {
  const { user } = useAuth();
  const [opened, setOpened] = useState(false);
  const [imageError, setImageError] = useState(false);
  const isImage = announcement.attachment_type === 'image/png';
  const { data: url, isLoading, error, refetch } = useQuery({
    queryKey: ['announcement-file', user?.id, announcement.attachment_path],
    enabled: !!announcement.attachment_path && (isImage || opened),
    staleTime: 240_000,
    refetchInterval: 240_000,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from('avisos').createSignedUrl(announcement.attachment_path!, 300);
      if (error) throw error;
      return data.signedUrl;
    },
  });
  if (!announcement.attachment_path) return null;
  return (
    <div className="space-y-2 pt-2">
      {isImage && url && !imageError && (
        <a href={url} target="_blank" rel="noopener noreferrer" aria-label={`Ampliar imagem: ${announcement.attachment_name}`}>
          <img src={url} alt={announcement.attachment_name || 'Imagem do aviso'} onError={() => setImageError(true)} className="max-h-72 w-full rounded-lg border object-contain bg-background" />
        </a>
      )}
      {!isImage && !opened && (
        <Button variant="outline" size="sm" onClick={() => setOpened(true)} className="max-w-full">
          <Paperclip className="mr-2 h-4 w-4 shrink-0" /><span className="truncate">Ver PDF: {announcement.attachment_name}</span>
        </Button>
      )}
      {isLoading && (isImage || opened) && <p className="text-xs text-muted-foreground">Carregando anexo...</p>}
      {(error || imageError) && <div className="text-sm text-destructive">Não foi possível abrir o anexo. <Button variant="link" size="sm" onClick={() => { setImageError(false); refetch(); }}>Tentar novamente</Button></div>}
      {url && (!isImage || imageError) && <a className="inline-flex max-w-full items-center gap-2 text-sm text-primary underline" href={url} target="_blank" rel="noopener noreferrer"><ExternalLink className="h-4 w-4 shrink-0" /><span className="truncate">Abrir {announcement.attachment_name}</span></a>}
    </div>
  );
}
