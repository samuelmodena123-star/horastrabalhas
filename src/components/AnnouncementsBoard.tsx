import { Megaphone, Pin, Check, Cake } from 'lucide-react';
import { toast } from 'sonner';
import { useAnnouncementReads } from '@/hooks/useAnnouncementReads';
import { describeDbError } from '@/utils/dbErrors';
import { useAnnouncements, ANNOUNCEMENT_COLORS, ANNOUNCEMENT_LABELS, type Announcement } from '@/hooks/useAnnouncements';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { AnnouncementAttachment } from './AnnouncementAttachment';
import { formatShortDate } from '@/utils/timeUtils';
import { cn } from '@/lib/utils';

/**
 * Mural de avisos do Início.
 * Destaque sem gritar: uma faixa amarela na lateral, fundo normal.
 * Todos os avisos ficam à vista: primeiro os que a pessoa ainda não leu (fixados no topo),
 * depois os já lidos, um pouco mais apagados. Nada fica escondido atrás de um clique.
 */
export function AnnouncementsBoard() {
  const { announcements, loading, error, reload } = useAnnouncements();
  // "Li": a gestão vê quem já leu cada aviso.
  const { available: readsAvailable, readByMe, markRead } = useAnnouncementReads();
  if (!loading && !error && announcements.length === 0) return null;

  const unread = readsAvailable ? announcements.filter(a => !readByMe(a.id)) : announcements;
  const read = readsAvailable ? announcements.filter(a => readByMe(a.id)) : [];
  // Fixados primeiro; dentro de cada grupo, a ordem que já vem do banco.
  const ordered = [...unread].sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned));

  const renderNotice = (a: Announcement) => (
    <article key={a.id} className={cn('min-w-0 rounded-lg border bg-card p-4', a.pinned && 'border-primary/50', readsAvailable && readByMe(a.id) && 'opacity-75')}>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <Badge variant="outline" className={ANNOUNCEMENT_COLORS[a.type]}>{ANNOUNCEMENT_LABELS[a.type]}</Badge>
        {a.pinned && <span className="flex items-center gap-1 text-xs text-muted-foreground"><Pin className="h-3 w-3" />Fixado</span>}
        <span className="num ml-auto text-xs text-muted-foreground">{formatShortDate(a.starts_at)}</span>
      </div>
      <h3 className="flex items-center gap-1.5 break-words font-semibold">{a.type === 'aniversario' && <Cake className="h-4 w-4 shrink-0 text-primary" aria-hidden />}{a.title}</h3>
      <p className="mt-1 whitespace-pre-line break-words text-sm text-muted-foreground">{a.message}</p>
      <AnnouncementAttachment announcement={a} />
      {readsAvailable && (readByMe(a.id)
        ? <p className="mt-3 flex items-center gap-1 text-xs text-success"><Check className="h-3.5 w-3.5" />Lido</p>
        : <Button size="sm" variant="outline" className="mt-3 h-8 gap-1" disabled={markRead.isPending}
            onClick={() => markRead.mutate(a.id, { onError: e => toast.error(describeDbError(e as { code?: string; message?: string })) })}>
            <Check className="h-3.5 w-3.5" />Li
          </Button>)}
    </article>
  );

  return (
    <Card className="border-l-4 border-l-primary shadow-card" aria-label="Mural de avisos">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Megaphone className="h-4 w-4" />Mural de avisos
          {unread.length > 0
            ? <Badge className="ml-auto">{unread.length} {unread.length === 1 ? 'novo' : 'novos'}</Badge>
            : <span className="ml-auto text-xs font-normal text-muted-foreground">Nada novo</span>}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {loading ? <p className="text-sm text-muted-foreground">Carregando avisos...</p> : error ? <p className="text-sm text-destructive">Não foi possível carregar os avisos. <Button variant="link" size="sm" onClick={() => reload()}>Tentar novamente</Button></p> : (
          <>
            {/* Não lidos primeiro, depois os lidos: a lista inteira continua à vista. */}
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">{[...ordered, ...read].map(renderNotice)}</div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
