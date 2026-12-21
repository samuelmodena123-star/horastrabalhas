import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useAuth } from '@/hooks/useAuth';
import { useAnnouncements } from '@/hooks/useAnnouncements';
import { useAnnouncementReads } from '@/hooks/useAnnouncementReads';
import { useAdjustments } from '@/hooks/useAdjustments';
import { useScheduleRequests } from '@/hooks/useScheduleRequests';
import { fmtDateBR } from '@/utils/mirrorUtils';
import { describeDbError } from '@/utils/dbErrors';
import { toast } from 'sonner';

const count = (data: unknown) => (Array.isArray(data) ? data.length : 0);

/**
 * Sininho no cabeçalho: o que ainda não foi visto, em qualquer aba.
 * - Para todos: avisos do mural ainda sem "Li" (inclui os automáticos, como escala e férias).
 * - Para a gestão: pedidos de ajuste e de folga/troca esperando resposta.
 * Não guarda nada novo: usa a mesma confirmação de leitura do mural, então marcar "Li" aqui
 * ou no mural dá no mesmo.
 */
export function NotificationBell() {
  const { user, isAdmin } = useAuth();
  const navigate = useNavigate();
  const { announcements } = useAnnouncements();
  const { available, readByMe, markRead } = useAnnouncementReads();
  const pendingAdjustments = count(useAdjustments({ onlyPending: true }).query.data);
  const pendingSchedule = count(useScheduleRequests({ onlyPending: true }).query.data);

  // Aviso que a própria pessoa publicou não é novidade para ela.
  const unread = useMemo(
    () => (available ? announcements.filter(a => !readByMe(a.id) && a.created_by !== user?.id) : []),
    [announcements, available, readByMe, user?.id],
  );
  const pending = isAdmin ? [
    { n: pendingAdjustments, text: 'pedido(s) de ajuste de ponto' },
    { n: pendingSchedule, text: 'pedido(s) de folga ou troca' },
  ].filter(p => p.n > 0) : [];
  const total = unread.length + pending.reduce((s, p) => s + p.n, 0);

  // Sem a migração das leituras (0026) não há como saber o que é novo: o sino não aparece.
  if (!available) return null;

  const markAll = () => {
    for (const a of unread) markRead.mutate(a.id, { onError: e => toast.error(describeDbError(e as { code?: string; message?: string })) });
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={total ? `Notificações: ${total} nova(s)` : 'Notificações'}>
          <Bell className="h-4 w-4" />
          {total > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
              {total > 9 ? '9+' : total}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between border-b px-3 py-2">
          <span className="text-sm font-semibold">Notificações</span>
          {unread.length > 1 && (
            <Button variant="link" size="sm" className="h-auto p-0 text-xs" onClick={markAll}>Marcar todas como lidas</Button>
          )}
        </div>
        {total === 0 && <p className="px-3 py-6 text-center text-sm text-muted-foreground">Nada novo por aqui.</p>}
        {pending.length > 0 && (
          <button type="button" onClick={() => navigate('/?aba=admin')}
            className="block w-full border-b px-3 py-2 text-left text-sm hover:bg-muted">
            <div className="label-caps">Esperando a gestão</div>
            {pending.map(p => <div key={p.text}><span className="num font-semibold">{p.n}</span> {p.text}</div>)}
          </button>
        )}
        <ul className="max-h-80 divide-y overflow-y-auto">
          {unread.slice(0, 8).map(a => (
            <li key={a.id} className="flex gap-2 px-3 py-2">
              <button type="button" className="min-w-0 flex-1 text-left" onClick={() => navigate('/')}>
                <div className="truncate text-sm font-medium">{a.title}</div>
                <div className="line-clamp-2 text-xs text-muted-foreground">{a.message}</div>
                <div className="num mt-0.5 text-[11px] text-muted-foreground">{fmtDateBR(a.starts_at)}</div>
              </button>
              <Button variant="outline" size="sm" className="h-7 shrink-0 gap-1 px-2" disabled={markRead.isPending}
                aria-label={`Marcar "${a.title}" como lido`}
                onClick={() => markRead.mutate(a.id, { onError: e => toast.error(describeDbError(e as { code?: string; message?: string })) })}>
                <Check className="h-3.5 w-3.5" />Li
              </Button>
            </li>
          ))}
        </ul>
        {unread.length > 8 && <p className="border-t px-3 py-2 text-xs text-muted-foreground">E mais {unread.length - 8} no mural.</p>}
      </PopoverContent>
    </Popover>
  );
}
