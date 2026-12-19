import { Megaphone, Pin } from 'lucide-react';
import { useAnnouncements, ANNOUNCEMENT_COLORS, ANNOUNCEMENT_LABELS } from '@/hooks/useAnnouncements';
import { useAuth } from '@/hooks/useAuth';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { AnnouncementAttachment } from './AnnouncementAttachment';
import { formatShortDate } from '@/utils/timeUtils';

export function AnnouncementsBoard() {
  const { announcements, loading, error, reload } = useAnnouncements();
  const { isAdmin } = useAuth();
  return (
    <Card className="border-primary/30 bg-primary/5 shadow-card" aria-label="Mural de avisos">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-3 text-lg"><Megaphone className="h-5 w-5 text-primary" />Mural de avisos<Badge variant="secondary" className="ml-auto">{announcements.length}</Badge></CardTitle>
      </CardHeader>
      <CardContent>
        {loading ? <p className="text-sm text-muted-foreground">Carregando avisos...</p> : error ? <p className="text-sm text-destructive">Não foi possível carregar os avisos. <Button variant="link" size="sm" onClick={() => reload()}>Tentar novamente</Button></p> : announcements.length === 0 ? <p className="text-sm text-muted-foreground">{isAdmin ? 'Nenhum aviso no momento. Publique em Administração → Mensagens.' : 'Nenhum aviso no momento.'}</p> : (
          <div className="grid max-h-[30rem] gap-3 overflow-y-auto sm:grid-cols-2">
            {announcements.map(a => <article key={a.id} className={`min-w-0 rounded-xl border bg-card p-4 ${a.pinned ? 'border-primary/40' : 'border-border'}`}>
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <Badge variant="outline" className={ANNOUNCEMENT_COLORS[a.type]}>{ANNOUNCEMENT_LABELS[a.type]}</Badge>
                {a.pinned && <span className="flex items-center gap-1 text-xs text-primary"><Pin className="h-3 w-3" />Fixado</span>}
                <span className="ml-auto text-xs text-muted-foreground">{formatShortDate(a.starts_at)}</span>
              </div>
              <h3 className="break-words font-semibold">{a.title}</h3>
              <p className="mt-1 whitespace-pre-line break-words text-sm text-muted-foreground">{a.message}</p>
              <AnnouncementAttachment announcement={a} />
            </article>)}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
