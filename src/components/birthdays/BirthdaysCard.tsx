import { Cake, PartyPopper } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/hooks/useAuth';
import { useUpcomingBirthdays } from '@/hooks/useBirthdays';
import { birthdayLabel, daysUntil, whenLabel } from '@/utils/birthdays';
import { getPunchToday } from '@/utils/punchRules';
import { addDays } from '@/utils/teamSchedule';
import { cn } from '@/lib/utils';

// Frases para o próprio aniversariante; muda de ano para ano (mesma frase o dia todo).
const WISHES = [
  'Que o seu novo ano venha com saúde, alegria e muitas conquistas.',
  'Hoje o dia é seu. Aproveite cada momento!',
  'Que não faltem sorrisos, boas notícias e gente querida por perto.',
  'Que este novo ciclo traga realizações e momentos felizes.',
  'A equipe deseja muita saúde, paz e sucesso.',
];
const AHEAD_DAYS = 30;

/**
 * Aniversariantes no Início: quem faz aniversário hoje em destaque e os próximos 30 dias em lista.
 * Para o próprio aniversariante, uma felicitação no topo. Sem ninguém no período (ou sem a 0031),
 * o cartão não aparece.
 */
export function BirthdaysCard() {
  const { profile } = useAuth();
  const today = getPunchToday();
  const { list, available } = useUpcomingBirthdays(today, addDays(today, AHEAD_DAYS));
  if (!available || list.length === 0) return null;

  const todays = list.filter(b => b.birthday === today);
  const mine = todays.some(b => b.is_me);
  const others = todays.filter(b => !b.is_me);
  const upcoming = list.filter(b => b.birthday > today);
  const firstName = profile?.name?.split(' ')[0] || '';
  const wish = WISHES[Number(today.slice(0, 4)) % WISHES.length];

  return (
    <Card className="shadow-card" aria-label="Aniversariantes">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base"><Cake className="h-4 w-4" />Aniversariantes</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {mine && (
          <div className="rounded-lg border border-primary/50 bg-primary/10 p-3">
            <p className="flex items-center gap-2 font-semibold"><PartyPopper className="h-4 w-4 text-primary" />Feliz aniversário{firstName ? `, ${firstName}` : ''}!</p>
            <p className="mt-1 text-sm text-muted-foreground">{wish}</p>
          </div>
        )}
        {others.length > 0 && (
          <div className="rounded-lg border p-3">
            <p className="label-caps">Hoje</p>
            <p className="mt-1 font-medium">{others.map(b => b.name).join(', ')}</p>
            <p className="text-xs text-muted-foreground">Não deixe de dar os parabéns!</p>
          </div>
        )}
        {upcoming.length > 0 && (
          <ul className="space-y-1.5 text-sm">
            {upcoming.slice(0, 6).map(b => {
              const days = daysUntil(today, b.birthday);
              return (
                <li key={b.user_id + b.birthday} className="flex items-center gap-3">
                  <span className="num w-12 shrink-0 text-muted-foreground">{birthdayLabel(b.birthday)}</span>
                  <span className={cn('min-w-0 flex-1 truncate', b.is_me && 'font-medium')}>{b.is_me ? 'Você' : b.name}</span>
                  <span className={cn('shrink-0 text-xs', days <= 3 ? 'text-primary' : 'text-muted-foreground')}>{whenLabel(days)}</span>
                </li>
              );
            })}
            {upcoming.length > 6 && <li className="text-xs text-muted-foreground">E mais {upcoming.length - 6} nos próximos {AHEAD_DAYS} dias.</li>}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
