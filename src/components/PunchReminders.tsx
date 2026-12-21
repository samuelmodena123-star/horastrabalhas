import { useEffect, useState } from 'react';
import { HelpTip } from '@/components/HelpTip';
import { toast } from 'sonner';
import { Bell, BellOff, Download } from 'lucide-react';
import { Button } from '@/components/ui/button';

type BeforeInstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

interface Props {
  supported: boolean;
  enabled: boolean;
  enable: () => Promise<boolean>;
  disable: () => void;
}

/** Ativa os lembretes de batida e oferece instalar o app na tela inicial. */
export function PunchReminders({ supported, enabled, enable, disable }: Props) {
  // O navegador avisa quando o app pode ser instalado (Android/Chrome/Edge).
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  useEffect(() => {
    const onPrompt = (e: Event) => { e.preventDefault(); setInstallEvent(e as BeforeInstallPromptEvent); };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  const install = async () => {
    if (!installEvent) return;
    await installEvent.prompt();
    setInstallEvent(null);
  };

  if (!supported && !installEvent) return null;

  return (
    <div className="rounded-lg border p-3 flex items-center justify-between gap-3 flex-wrap text-sm">
      <div className="min-w-0">
        <div className="flex items-center gap-1 font-medium">
          {enabled ? 'Lembretes de batida ativados' : 'Lembretes de batida'}
          <HelpTip>
            Avisa 5 minutos depois do horário da escala se a batida não foi registrada. Funciona com o app aberto
            ou em segundo plano{installEvent ? '; instale o app para usar como aplicativo.' : '.'}
          </HelpTip>
        </div>
      </div>
      <div className="flex gap-2">
        {installEvent && (
          <Button size="sm" variant="outline" className="gap-1" onClick={() => void install()}><Download className="h-4 w-4" />Instalar app</Button>
        )}
        {supported && (enabled ? (
          <Button size="sm" variant="ghost" className="gap-1" onClick={disable}><BellOff className="h-4 w-4" />Desativar</Button>
        ) : (
          <Button size="sm" variant="outline" className="gap-1" onClick={() => void enable().then(ok => !ok && toast.error('O navegador bloqueou as notificações. Libere nas configurações do site.'))}>
            <Bell className="h-4 w-4" />Ativar lembretes
          </Button>
        ))}
      </div>
    </div>
  );
}
