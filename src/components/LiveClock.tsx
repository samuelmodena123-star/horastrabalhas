import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';
import { clockParts, handAngles, longDate } from '@/utils/clock';

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * Reloginho com o horário do ponto (Porto Velho, UTC−4): mostrador de ponteiros e os dígitos.
 * Usa o mesmo fuso das batidas, então o que aparece aqui é o horário que o "Registrar agora" grava,
 * mesmo num celular configurado em outro fuso.
 * `compact`: só o mostrador e a hora, para caber ao lado de outros elementos.
 */
export function LiveClock({ compact = false, className }: { compact?: boolean; className?: string }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    // Acerta o tique na virada do segundo, para os ponteiros não "pularem" dois de uma vez.
    let timer: number;
    const tick = () => {
      setNow(new Date());
      timer = window.setTimeout(tick, 1000 - (Date.now() % 1000));
    };
    timer = window.setTimeout(tick, 1000 - (Date.now() % 1000));
    return () => window.clearTimeout(timer);
  }, []);

  const parts = clockParts(now);
  const angle = handAngles(parts);
  const time = `${pad(parts.hours)}:${pad(parts.minutes)}`;

  return (
    <div className={cn('flex items-center gap-3', className)} role="timer" aria-label={`Agora: ${time}, horário de Porto Velho`}>
      <svg viewBox="0 0 100 100" className={cn('shrink-0', compact ? 'h-10 w-10' : 'h-14 w-14')} aria-hidden="true">
        <circle cx="50" cy="50" r="47" className="fill-card stroke-foreground" strokeWidth="3" />
        {/* Marcas das horas; 12, 3, 6 e 9 mais grossas. */}
        {Array.from({ length: 12 }, (_, i) => (
          <line key={i} x1="50" y1="8" x2="50" y2={i % 3 === 0 ? 18 : 14}
            className="stroke-foreground" strokeWidth={i % 3 === 0 ? 4 : 2} strokeLinecap="round"
            transform={`rotate(${i * 30} 50 50)`} />
        ))}
        <line x1="50" y1="50" x2="50" y2="27" className="stroke-foreground" strokeWidth="6" strokeLinecap="round" transform={`rotate(${angle.hour} 50 50)`} />
        <line x1="50" y1="50" x2="50" y2="15" className="stroke-foreground" strokeWidth="4" strokeLinecap="round" transform={`rotate(${angle.minute} 50 50)`} />
        <line x1="50" y1="58" x2="50" y2="12" className="stroke-primary" strokeWidth="2" strokeLinecap="round" transform={`rotate(${angle.second} 50 50)`} />
        <circle cx="50" cy="50" r="4" className="fill-primary stroke-foreground" strokeWidth="1.5" />
      </svg>
      <div className="leading-tight">
        <div className={cn('num font-semibold tabular-nums text-foreground', compact ? 'text-xl' : 'text-3xl')}>
          {time}<span className="text-muted-foreground text-[0.6em] ml-0.5">:{pad(parts.seconds)}</span>
        </div>
        {!compact && <div className="text-xs text-muted-foreground first-letter:uppercase">{longDate(now)} · Porto Velho</div>}
      </div>
    </div>
  );
}
