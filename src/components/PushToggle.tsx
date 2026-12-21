import { useEffect, useState } from 'react';
import { HelpTip } from '@/components/HelpTip';
import { toast } from 'sonner';
import { BellRing, BellOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { currentPushSubscription, disablePush, enablePush, pushSupported } from '@/utils/push';

/**
 * Liga as notificações da gestão neste aparelho: aviso novo no mural, mudança na escala e
 * resposta a pedidos. Diferente dos lembretes de batida, chega mesmo com o app fechado.
 */
export function PushToggle() {
  const { user } = useAuth();
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { void currentPushSubscription().then(s => setOn(!!s)).catch(() => setOn(false)); }, []);

  if (!pushSupported() || on === null || !user) return null;

  const toggle = async () => {
    setBusy(true);
    try {
      if (on) { await disablePush(); setOn(false); toast.success('Notificações desligadas neste aparelho'); }
      else { await enablePush(user.id); setOn(true); toast.success('Notificações ligadas neste aparelho'); }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível mudar as notificações');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-lg border p-3 flex items-center justify-between gap-3 flex-wrap text-sm">
      <div className="min-w-0">
        <div className="flex items-center gap-1 font-medium">
          {on ? 'Notificações da gestão ligadas' : 'Notificações da gestão'}
          <HelpTip>
            Avisos novos, mudanças na sua escala e respostas aos seus pedidos chegam no celular, mesmo com o app fechado.
            No iPhone, instale o app na tela inicial antes.
          </HelpTip>
        </div>
      </div>
      <Button size="sm" variant={on ? 'ghost' : 'outline'} className="gap-1" disabled={busy} onClick={() => void toggle()}>
        {on ? <><BellOff className="h-4 w-4" />Desligar</> : <><BellRing className="h-4 w-4" />Ligar</>}
      </Button>
    </div>
  );
}
