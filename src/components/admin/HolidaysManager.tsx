import { useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { HelpTip } from '@/components/HelpTip';
import { supabase } from '@/integrations/supabase/client';
import { useHolidays } from '@/hooks/useHolidays';
import { describeDbError } from '@/utils/dbErrors';
import { SCOPE_LABELS, type Holiday } from '@/utils/holidays';
import { fmtDateBR, WEEKDAYS } from '@/utils/mirrorUtils';
import { getTodayDate } from '@/utils/timeUtils';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

const weekday = (date: string) => WEEKDAYS[new Date(date + 'T00:00:00').getDay()];

/**
 * Calendário de feriados (nacionais, Rondônia e Porto Velho), gerado pelo banco.
 * Feriado ligado = folga na escala de todos: não cobra horas, não lembra de bater ponto.
 * Pontos facultativos vêm desligados; a gestão liga os que o setor folgar.
 */
export function HolidaysManager() {
  const today = getTodayDate();
  const [year, setYear] = useState(Number(today.slice(0, 4)));
  const { holidays, available, loading, error, refresh } = useHolidays(`${year}-01-01`, `${year}-12-31`);
  const [date, setDate] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (work: () => PromiseLike<{ error: { code?: string; message?: string } | null }>, ok: string) => {
    setBusy(true);
    try {
      const { error: err } = await work();
      if (err) {
        toast.error(err.code === '23505' ? 'Já existe um feriado nessa data: ligue ou renomeie o que está na lista.' : describeDbError(err));
        return false;
      }
      toast.success(ok);
      await refresh();
      return true;
    } finally { setBusy(false); }
  };

  const toggle = (h: Holiday, active: boolean) => run(
    () => supabase.from('holidays').update({ active }).eq('date', h.date),
    active ? `${h.name} ligado: vira folga na escala de todos.` : `${h.name} desligado: volta a ser dia normal.`,
  );
  const remove = (h: Holiday) => run(() => supabase.from('holidays').delete().eq('date', h.date), `${h.name} removido.`);
  const generate = () => run(() => supabase.rpc('seed_holidays', { p_year: year }), `Feriados de ${year} gerados.`);
  const add = async () => {
    if (!date || !name.trim()) return toast.error('Informe o dia e o nome.');
    const done = await run(
      () => supabase.from('holidays').insert({ date, name: name.trim(), scope: 'extra', active: true }),
      `${name.trim()} acrescentado.`,
    );
    if (done) { setDate(''); setName(''); }
  };

  if (!available) {
    return <p className="rounded-md border border-warning/40 bg-warning/10 p-3 text-sm">Para usar o calendário de feriados, aplique a migração 0030 (<code>aplicar_migracao_0030.sql</code>) no SQL editor do Lovable Cloud.</p>;
  }

  const ligados = holidays.filter(h => h.active).length;

  return (
    <div className="space-y-6">
      <div className="rounded-md border p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="flex items-center gap-2 font-semibold">
            <CalendarDays className="h-4 w-4" />Feriados
            <HelpTip>
              O calendário já vem com os feriados nacionais, os de Rondônia (04/01 e 18/06) e os de Porto Velho (24/01 e 02/10).
              Feriado ligado vira folga na escala de todos: o app não cobra horas nem lembra de bater ponto.
              Pontos facultativos (Carnaval, Corpus Christi, vésperas…) vêm desligados: ligue os que o setor folgar.
              Feriado transferido por decreto: desligue a data original e acrescente a nova.
              Quem estiver de plantão no feriado precisa de um ajuste do dia em Escalas.
            </HelpTip>
          </h3>
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon" aria-label="Ano anterior" onClick={() => setYear(y => y - 1)}><ChevronLeft className="h-4 w-4" /></Button>
            <span className="num w-14 text-center font-semibold">{year}</span>
            <Button variant="outline" size="icon" aria-label="Próximo ano" onClick={() => setYear(y => y + 1)}><ChevronRight className="h-4 w-4" /></Button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-[10rem_1fr_auto] sm:items-end">
          <div className="space-y-1"><Label htmlFor="hol-date">Dia</Label><Input id="hol-date" type="date" value={date} onChange={e => setDate(e.target.value)} /></div>
          <div className="space-y-1"><Label htmlFor="hol-name">Nome</Label><Input id="hol-name" maxLength={80} placeholder="Ex.: Feriado transferido por decreto" value={name} onChange={e => setName(e.target.value)} /></div>
          <Button onClick={add} disabled={busy} className="gap-2"><Plus className="h-4 w-4" />Acrescentar</Button>
        </div>
      </div>

      {loading && <p className="text-sm text-muted-foreground">Carregando…</p>}
      {error && <p className="text-sm text-destructive">{describeDbError(error as { code?: string; message?: string })}</p>}

      {!loading && holidays.length === 0 && (
        <div className="rounded-md border p-4 text-sm space-y-3">
          <p>Nenhum feriado cadastrado para {year}.</p>
          <Button variant="outline" onClick={generate} disabled={busy}>Gerar os feriados de {year}</Button>
        </div>
      )}

      {holidays.length > 0 && (
        <div className="space-y-2">
          <p className="label-caps">{ligados} ligados em {year}</p>
          <ul className="divide-y rounded-md border">
            {holidays.map(h => (
              <li key={h.date} className={cn('flex flex-wrap items-center gap-3 p-3', !h.active && 'text-muted-foreground', h.date < today && 'opacity-70')}>
                <span className="num w-20 shrink-0 text-sm">{weekday(h.date)} {fmtDateBR(h.date).slice(0, 5)}</span>
                <span className="min-w-0 flex-1 text-sm">{h.name}</span>
                <Badge variant="secondary" className="text-[10px]">{SCOPE_LABELS[h.scope] ?? h.scope}</Badge>
                <Switch checked={h.active} disabled={busy} onCheckedChange={v => void toggle(h, v)} aria-label={`${h.active ? 'Desligar' : 'Ligar'} ${h.name}`} />
                {h.scope === 'extra' && (
                  <Button variant="ghost" size="icon" disabled={busy} aria-label={`Remover ${h.name}`} onClick={() => void remove(h)}><Trash2 className="h-4 w-4" /></Button>
                )}
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">Ligar ou desligar um feriado que já passou muda o saldo daquele dia para todos.</p>
        </div>
      )}
    </div>
  );
}
