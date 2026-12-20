import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { readRhPhoto, useRhMirror } from '@/hooks/useRhMirror';
import { compareWithRh, CompareStatus, RhDay, RhMirror } from '@/utils/rhMirror';
import { fmtBalance, fmtDateBR, MirrorRow, parseBalance } from '@/utils/mirrorUtils';
import { formatMinutesToTime } from '@/utils/timeUtils';
import { describeDbError } from '@/utils/dbErrors';
import { cn } from '@/lib/utils';
import { Camera, ClipboardCheck, Loader2, Pencil, Plus, Trash2, X } from 'lucide-react';

interface Props {
  userId: string | undefined;
  start: string;
  end: string;
  rows: MirrorRow[];
  /** Números do app para comparar com os totais do RH. */
  app: { bankBefore: number | null; bankNow: number | null; normal: number; overtime: number; compensated: number };
}

const STATUS: Record<CompareStatus, { label: string; cls: string }> = {
  ok: { label: 'Confere', cls: 'bg-success/15 text-success border-success/30' },
  diferente: { label: 'Diferente', cls: 'bg-destructive/15 text-destructive border-destructive/30' },
  so_rh: { label: 'Só no RH', cls: 'bg-warning/15 text-warning border-warning/30' },
  so_app: { label: 'Só no app', cls: 'bg-warning/15 text-warning border-warning/30' },
};

const hhmm = (m: number | null) => (m === null ? '—' : formatMinutesToTime(m));
const signed = (m: number | null) => (m === null ? '—' : fmtBalance(m));

/** Campo de saldo/total em hh:mm; vazio = não aparece no espelho. */
function MinutesField({ label, value, onChange, signedValue = false }: { label: string; value: number | null; onChange: (v: number | null) => void; signedValue?: boolean }) {
  const [text, setText] = useState(value === null ? '' : signedValue ? fmtBalance(value) : formatMinutesToTime(value));
  const invalid = text.trim() !== '' && parseBalance(text) === null;
  return (
    <div className="space-y-1">
      <Label className="text-xs">{label}</Label>
      <Input
        value={text} placeholder={signedValue ? '-25:29' : '00:00'} aria-invalid={invalid}
        className={cn('h-8 tabular-nums', invalid && 'border-destructive')}
        onChange={e => {
          setText(e.target.value);
          if (e.target.value.trim() === '') onChange(null);
          else { const m = parseBalance(e.target.value); if (m !== null) onChange(m); }
        }}
      />
    </div>
  );
}

/** Revisão do que a IA leu (ou digitação à mão): nada é salvo sem a pessoa conferir. */
function ReviewDialog({ draft, onClose, onSave, saving }: { draft: RhMirror; onClose: () => void; onSave: (m: RhMirror) => void; saving: boolean }) {
  const [m, setM] = useState(draft);
  const setDay = (i: number, patch: Partial<RhDay>) => setM({ ...m, days: m.days.map((d, j) => (j === i ? { ...d, ...patch } : d)) });
  const addDay = () => setM({ ...m, days: [...m.days, { date: m.periodStart, punches: [], workedMinutes: null, note: '' }] });
  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Conferir o espelho do RH</DialogTitle></DialogHeader>
        <p className="text-xs text-muted-foreground">
          Confira com o papel: a leitura automática pode errar. Corrija o que precisar antes de salvar.
          Campos em branco = não aparece no espelho.
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <MinutesField label="Saldo anterior" signedValue value={m.openingBalance} onChange={v => setM({ ...m, openingBalance: v })} />
          <MinutesField label="Saldo atual" signedValue value={m.closingBalance} onChange={v => setM({ ...m, closingBalance: v })} />
          <MinutesField label="Hora compensada" value={m.compensated} onChange={v => setM({ ...m, compensated: v })} />
          <MinutesField label="Hora normal" value={m.normal} onChange={v => setM({ ...m, normal: v })} />
          <MinutesField label="Hora extra 50%" value={m.overtime} onChange={v => setM({ ...m, overtime: v })} />
        </div>
        <div className="space-y-2">
          <div className="text-sm font-medium">Dias ({m.days.length})</div>
          {m.days.map((d, i) => (
            <div key={i} className="grid grid-cols-[8.5rem_1fr_auto] sm:grid-cols-[8.5rem_1fr_5rem_7rem_auto] gap-2 items-end border-b pb-2">
              <Input type="date" className="h-8" value={d.date} onChange={e => setDay(i, { date: e.target.value })} aria-label="Data" />
              <Input
                className="h-8 tabular-nums" placeholder="08:00 12:00 13:00 17:00" aria-label="Batidas"
                defaultValue={d.punches.join(' ')}
                onChange={e => setDay(i, { punches: e.target.value.split(/[\s,;]+/).filter(p => /^\d{1,2}:\d{2}$/.test(p)).map(p => p.padStart(5, '0')) })}
              />
              <Input
                className="h-8 tabular-nums hidden sm:block" placeholder="Total" aria-label="Total do dia"
                defaultValue={d.workedMinutes === null ? '' : formatMinutesToTime(d.workedMinutes)}
                onChange={e => setDay(i, { workedMinutes: e.target.value.trim() === '' ? null : Math.max(0, parseBalance(e.target.value) ?? 0) })}
              />
              <Input className="h-8 hidden sm:block" placeholder="Obs." aria-label="Observação" defaultValue={d.note} onChange={e => setDay(i, { note: e.target.value })} />
              <Button variant="ghost" size="icon" className="h-8 w-8" title="Remover dia" onClick={() => setM({ ...m, days: m.days.filter((_, j) => j !== i) })}>
                <X className="h-4 w-4" />
              </Button>
            </div>
          ))}
          <Button variant="outline" size="sm" onClick={addDay}><Plus className="h-4 w-4 mr-1" />Adicionar dia</Button>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button disabled={saving} onClick={() => onSave({ ...m, days: [...m.days].sort((a, b) => a.date.localeCompare(b.date)) })}>
            {saving && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function RhMirrorCheck({ userId, start, end, rows, app }: Props) {
  const { query, save, remove } = useRhMirror(userId, start);
  const [draft, setDraft] = useState<RhMirror | null>(null);
  const [reading, setReading] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  if (query.data === 'sem_migracao' || query.data === undefined) return null;
  const saved = query.data;

  const onPhoto = async (file: File | undefined) => {
    if (!file) return;
    setReading(true);
    try {
      setDraft(await readRhPhoto(file, { start, end }));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível ler a foto.');
    } finally {
      setReading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const onSave = (m: RhMirror) => save.mutate(m, {
    onSuccess: () => { setDraft(null); toast.success('Espelho do RH salvo'); },
    onError: e => toast.error(describeDbError(e)),
  });

  const compare = saved ? compareWithRh(rows, saved) : [];
  const problems = compare.filter(c => c.status !== 'ok');
  const listed = showAll ? compare : problems;
  const totals: [string, number | null, number | null, boolean][] = saved ? [
    ['Saldo anterior', app.bankBefore, saved.openingBalance, true],
    ['Saldo atual', app.bankNow, saved.closingBalance, true],
    ['Hora normal', app.normal, saved.normal, false],
    ['Hora extra 50%', app.overtime, saved.overtime, false],
    ['Hora compensada', app.compensated, saved.compensated, false],
  ] : [];

  return (
    <div className="rounded-lg border p-3 space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="text-sm font-medium flex items-center gap-2"><ClipboardCheck className="h-4 w-4" />Conferir com o RH</div>
        <div className="flex gap-2 flex-wrap">
          <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={e => void onPhoto(e.target.files?.[0])} />
          <Button size="sm" variant="outline" disabled={reading} onClick={() => fileRef.current?.click()}>
            {reading ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Camera className="h-4 w-4 mr-1" />}
            {reading ? 'Lendo a foto…' : saved ? 'Nova foto' : 'Importar foto do espelho'}
          </Button>
          {saved ? (
            <>
              <Button size="sm" variant="ghost" onClick={() => setDraft(saved)}><Pencil className="h-4 w-4 mr-1" />Editar</Button>
              <Button size="sm" variant="ghost" title="Apagar espelho do RH" onClick={() => remove.mutate(undefined, { onError: e => toast.error(describeDbError(e)) })}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </>
          ) : (
            <Button size="sm" variant="ghost" onClick={() => setDraft({ periodStart: start, periodEnd: end, openingBalance: null, closingBalance: null, compensated: null, normal: null, overtime: null, days: [] })}>
              Digitar à mão
            </Button>
          )}
        </div>
      </div>

      {!saved && (
        <p className="text-xs text-muted-foreground">
          Tire uma foto do espelho de ponto que o RH entrega. O app lê os números, você confere e
          ele mostra o que está diferente do seu registro. A foto não fica guardada.
        </p>
      )}

      {saved && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center">
            {totals.map(([label, mine, rh, isSigned]) => {
              const differs = mine !== null && rh !== null && Math.abs(mine - rh) > 5;
              return (
                <div key={label} className={cn('rounded-md border p-2', differs && 'border-destructive/40 bg-destructive/5')}>
                  <div className="text-[11px] text-muted-foreground">{label}</div>
                  <div className="text-xs tabular-nums">App <b>{isSigned ? signed(mine) : hhmm(mine)}</b></div>
                  <div className="text-xs tabular-nums">RH <b>{isSigned ? signed(rh) : hhmm(rh)}</b></div>
                </div>
              );
            })}
          </div>
          <div className="text-sm">
            {problems.length === 0
              ? <span className="text-success">Todos os {compare.length} dias conferem com o RH.</span>
              : <span className="text-destructive">{problems.length} de {compare.length} dias com diferença.</span>}
            {compare.length > 0 && (
              <Button variant="link" size="sm" className="h-auto px-2" onClick={() => setShowAll(!showAll)}>
                {showAll ? 'Só as diferenças' : 'Ver todos os dias'}
              </Button>
            )}
          </div>
          {listed.length > 0 && (
            <div className="text-xs divide-y rounded-md border">
              {listed.map(c => (
                <div key={c.date} className="grid grid-cols-[5.5rem_1fr_auto] gap-2 p-2 items-center">
                  <span className="tabular-nums">{fmtDateBR(c.date)}</span>
                  <span className="tabular-nums text-muted-foreground">
                    App {hhmm(c.app)} · RH {hhmm(c.rh)}{c.rhPunches.length > 0 && ` (${c.rhPunches.join(' ')})`}
                    {c.status !== 'ok' && <b className={c.diff > 0 ? 'text-success' : 'text-destructive'}> {fmtBalance(c.diff)}</b>}
                  </span>
                  <Badge variant="outline" className={STATUS[c.status].cls}>{STATUS[c.status].label}</Badge>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {draft && <ReviewDialog draft={draft} saving={save.isPending} onClose={() => setDraft(null)} onSave={onSave} />}
    </div>
  );
}
