import { Check, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { passwordChecks, passwordLevel, type PasswordLevel } from '@/utils/passwordStrength';

const LEVEL: Record<Exclude<PasswordLevel, 'vazia'>, { text: string; bars: number; color: string; textColor: string }> = {
  curta: { text: 'Curta demais', bars: 1, color: 'bg-destructive', textColor: 'text-destructive' },
  fraca: { text: 'Fraca', bars: 1, color: 'bg-destructive', textColor: 'text-destructive' },
  media: { text: 'Média', bars: 2, color: 'bg-warning', textColor: 'text-warning' },
  forte: { text: 'Forte', bars: 3, color: 'bg-success', textColor: 'text-success' },
};

// Lista de dicas que vai marcando enquanto a pessoa digita a senha.
export function PasswordHints({ password, name = '' }: { password: string; name?: string }) {
  const level = passwordLevel(password, name);
  const checks = passwordChecks(password, name);
  const info = level === 'vazia' ? null : LEVEL[level];

  return (
    <div className="space-y-2 rounded-md border bg-muted/40 p-3 text-xs" aria-live="polite">
      <div className="flex items-center gap-2">
        <div className="flex flex-1 gap-1" aria-hidden>
          {[1, 2, 3].map(i => (
            <span key={i} className={cn('h-1.5 flex-1 rounded-full bg-border', info && i <= info.bars && info.color)} />
          ))}
        </div>
        <span className={cn('w-24 text-right font-medium', info ? info.textColor : 'text-muted-foreground')}>
          {info ? `Senha ${info.text.toLowerCase()}` : 'Força da senha'}
        </span>
      </div>
      <ul className="space-y-1">
        {checks.map(c => (
          <li key={c.id} className={cn('flex items-center gap-1.5', c.ok ? 'text-success' : 'text-muted-foreground')}>
            {c.ok ? <Check className="h-3.5 w-3.5 shrink-0" /> : <X className="h-3.5 w-3.5 shrink-0" />}
            <span>{c.label}</span>
          </li>
        ))}
      </ul>
      <p className="text-muted-foreground">
        Dica: junte três palavras que só você liga, com um número ou símbolo no meio. É fácil de lembrar e difícil de adivinhar.
        Senhas que já vazaram na internet são recusadas.
      </p>
    </div>
  );
}
