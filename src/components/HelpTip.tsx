import { ReactNode } from 'react';
import { HelpCircle } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

/**
 * Um "?" ao lado do título que abre a explicação da seção.
 * A explicação ajuda no primeiro uso; depois vira ruído se ficar sempre na tela.
 * Popover (e não tooltip) porque no celular não existe "passar o mouse": precisa tocar.
 */
export function HelpTip({ children, label = 'Como funciona' }: { children: ReactNode; label?: string }) {
  return (
    <Popover>
      <PopoverTrigger
        type="button"
        aria-label={label}
        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <HelpCircle className="h-4 w-4" />
      </PopoverTrigger>
      <PopoverContent className="max-w-xs text-sm leading-relaxed text-muted-foreground" align="start">
        {children}
      </PopoverContent>
    </Popover>
  );
}
