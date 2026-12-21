import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { usePayrollSettings } from '@/hooks/usePayrollSettings';
import {
  checkClosingOverride, formatMinutesToTime, getPayrollPeriod, getPayrollPeriodForDate, getTodayDate, MONTH_END_CLOSING,
} from '@/utils/timeUtils';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { describeDbError } from '@/utils/dbErrors';
import { fmtDateBR } from '@/utils/mirrorUtils';
import { toast } from 'sonner';
import { CalendarCog, Clock, Trash2 } from 'lucide-react';
import { ModulesSettings } from './ModulesSettings';
import { DbStatus } from './DbStatus';
import { BackupExport } from './BackupExport';

export function SettingsManager() {
  const { weeklyMinutes, saturdayMinutes, saveSchedule, workweekHistory, punchEditToleranceMinutes, savePunchTolerance } = usePayrollSettings();
  const [weekly, setWeekly] = useState(weeklyMinutes / 60);
  const [saturday, setSaturday] = useState(saturdayMinutes / 60);
  // A partir de quando vale a jornada nova: os dias antes dela continuam com a antiga.
  const [validFrom, setValidFrom] = useState(getTodayDate);
  const [tolerance, setTolerance] = useState(punchEditToleranceMinutes);
  const [saving, setSaving] = useState(false);

  const wMin = Math.round(weekly * 60);
  const sMin = Math.round(saturday * 60);
  const validSchedule = wMin >= 60 && wMin <= 4200 && sMin >= 0 && sMin <= wMin && (!workweekHistory || !!validFrom);
  const saveSched = async () => {
    if (!validSchedule) return toast.error('Verifique as horas: o sábado não pode passar da carga semanal');
    setSaving(true);
    try {
      await saveSchedule(wMin, sMin, workweekHistory ? validFrom : undefined);
      toast.success(workweekHistory ? `Jornada de ${weekly}h semanais a partir de ${fmtDateBR(validFrom)}` : `Escala atualizada: ${weekly}h semanais`);
    } catch {
      toast.error('Não foi possível salvar');
    } finally {
      setSaving(false);
    }
  };

  const saveTolerance = async () => {
    setSaving(true);
    try { await savePunchTolerance(tolerance); toast.success('Tolerância de edição salva'); }
    catch { toast.error('Não foi possível salvar a tolerância'); }
    finally { setSaving(false); }
  };

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="rounded-lg border bg-muted/30 p-4 space-y-3">
        <div className="font-medium flex items-center gap-2"><Clock className="h-4 w-4" /> Correção das batidas</div>
        <p className="text-xs text-muted-foreground">A janela começa quando cada batida é salva, não no horário digitado. Corrigir não reinicia o prazo. Depois, só o administrador pode alterar.</p>
        <Label htmlFor="punch-tolerance">Tolerância de edição (minutos)</Label>
        <Input id="punch-tolerance" type="number" min={0} max={1440} step={1} value={Number.isNaN(tolerance) ? '' : tolerance} onChange={e => setTolerance(e.target.value === '' ? NaN : Number(e.target.value))} disabled={saving} />
        <p className="text-xs text-muted-foreground">0 bloqueia imediatamente. A configuração vale para as batidas do próprio dia.</p>
        <Button onClick={saveTolerance} disabled={saving || !Number.isInteger(tolerance) || tolerance < 0 || tolerance > 1440}>{saving ? 'Salvando...' : 'Salvar tolerância'}</Button>
      </div>
      <ClosingSettings />

      <div className="rounded-lg border bg-muted/30 p-4 space-y-3">
        <div className="font-medium flex items-center gap-2"><Clock className="h-4 w-4" /> Jornada da regra geral</div>
        <p className="text-xs text-muted-foreground">
          Vale para quem não tem escala cadastrada. Defina a carga semanal e quantas horas são feitas aos sábados (0 = sábado de folga). O restante é dividido entre segunda e sexta.
        </p>
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1.5">
            <Label htmlFor="weekly-hours" className="text-xs">Horas por semana</Label>
            <Input id="weekly-hours" type="number" step={0.5} min={1} max={70} value={weekly} onChange={e => setWeekly(Number(e.target.value))} disabled={saving} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="saturday-hours" className="text-xs">Horas no sábado</Label>
            <Input id="saturday-hours" type="number" step={0.5} min={0} max={12} value={saturday} onChange={e => setSaturday(Number(e.target.value))} disabled={saving} />
          </div>
        </div>
        {validSchedule && (
          <p className="text-xs text-muted-foreground">
            Dia útil: <strong>{formatMinutesToTime(Math.round((wMin - sMin) / 5))}</strong> · Sábado: <strong>{formatMinutesToTime(sMin)}</strong> · Quem compensa o sábado: <strong>{formatMinutesToTime(Math.round(wMin / 5))}</strong>/dia
          </p>
        )}
        {workweekHistory && (
          <div className="space-y-1.5">
            <Label htmlFor="workweek-from" className="text-xs">Vale a partir de</Label>
            <Input id="workweek-from" type="date" value={validFrom} onChange={e => setValidFrom(e.target.value)} disabled={saving} />
            <p className="text-xs text-muted-foreground">Os dias antes dessa data continuam com a jornada que valia na época, e o banco de horas deles não muda.</p>
          </div>
        )}
        <div className="flex justify-end">
          <Button onClick={saveSched} disabled={saving || !validSchedule}>{saving ? 'Salvando...' : 'Salvar jornada'}</Button>
        </div>
        {workweekHistory && workweekHistory.length > 0 && (
          <div className="text-xs text-muted-foreground">
            <div className="font-medium text-foreground">Jornadas anteriores</div>
            <ul className="mt-1 space-y-0.5">
              {workweekHistory.map(h => (
                <li key={h.validUntil}>
                  Até {fmtDateBR(h.validUntil)}: {formatMinutesToTime(h.weeklyMinutes)} por semana, {h.saturdayMinutes > 0 ? `${formatMinutesToTime(h.saturdayMinutes)} no sábado` : 'sábado de folga'}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <ModulesSettings />
      <BackupExport />
      <DbStatus />
    </div>
  );
}

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const monthName = (key: string) => `${MONTHS[Number(key.slice(5, 7)) - 1]}/${key.slice(0, 4)}`;

/**
 * Fechamento da folha: um padrão para todos os meses e, quando o RH muda a data,
 * o fechamento de um mês específico.
 */
function ClosingSettings() {
  const { closingDay, saveClosingDay, closingOverrides, closingOverridesAvailable, saveClosingOverride } = usePayrollSettings();
  const [standard, setStandard] = useState(String(closingDay));
  const current = getPayrollPeriodForDate(getTodayDate());
  const [month, setMonth] = useState(`${current.year}-${String(current.month + 1).padStart(2, '0')}`);
  const [year, monthIndex] = [Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1];
  const [closingDate, setClosingDate] = useState('');
  const [saving, setSaving] = useState(false);

  const run = async (action: () => Promise<void>, ok: string) => {
    setSaving(true);
    try { await action(); toast.success(ok); }
    catch (e) { toast.error(describeDbError(e as { message?: string })); }
    finally { setSaving(false); }
  };

  const problem = closingDate ? checkClosingOverride(year, monthIndex, closingDate) : null;
  // Prévia: como fica o período desse mês hoje (com o fechamento atual).
  const preview = getPayrollPeriod(year, monthIndex);
  const saved = Object.entries(closingOverrides).sort(([a], [b]) => b.localeCompare(a));

  return (
    <div className="rounded-lg border bg-muted/30 p-4 space-y-4 md:col-span-2">
      <div className="font-medium flex items-center gap-2"><CalendarCog className="h-4 w-4" /> Fechamento da folha</div>

      <div className="space-y-2">
        <Label className="text-xs">Fechamento padrão (todos os meses)</Label>
        <div className="flex gap-2 flex-wrap">
          <Select value={standard} onValueChange={setStandard}>
            <SelectTrigger className="w-56"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={String(MONTH_END_CLOSING)}>Último dia do mês</SelectItem>
              {Array.from({ length: 28 }, (_, i) => i + 1).map(d => <SelectItem key={d} value={String(d)}>Todo dia {d}</SelectItem>)}
            </SelectContent>
          </Select>
          <Button disabled={saving || standard === String(closingDay)} onClick={() => void run(() => saveClosingDay(Number(standard)), 'Fechamento padrão salvo')}>Salvar padrão</Button>
        </div>
        <p className="text-xs text-muted-foreground">
          O período começa no dia seguinte ao fechamento do mês anterior. Ex.: fechando todo dia 25, a folha de novembro vai de 26/10 a 25/11.
          No "último dia do mês", fevereiro fecha sempre no dia 28.
        </p>
      </div>

      {closingOverridesAvailable ? (
        <div className="space-y-2 border-t pt-4">
          <Label className="text-xs">Fechamento de um mês específico</Label>
          <p className="text-xs text-muted-foreground">Use quando o RH fechar a folha de um mês numa data diferente do padrão. Vale para espelho, banco de horas, ranking e relatórios.</p>
          <div className="flex gap-2 flex-wrap items-end">
            <div className="space-y-1">
              <Label htmlFor="closing-month" className="text-xs">Folha de</Label>
              <Input id="closing-month" type="month" className="w-44" value={month} onChange={e => { setMonth(e.target.value); setClosingDate(''); }} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="closing-date" className="text-xs">Fecha em</Label>
              <Input id="closing-date" type="date" className="w-44" value={closingDate} onChange={e => setClosingDate(e.target.value)} />
            </div>
            <Button disabled={saving || !closingDate || !!problem} onClick={() => void run(async () => { await saveClosingOverride(year, monthIndex, closingDate); setClosingDate(''); }, 'Fechamento do mês salvo')}>Salvar mês</Button>
          </div>
          {problem
            ? <p className="text-xs text-destructive">{problem}</p>
            : month.length === 7 && <p className="text-xs text-muted-foreground">Hoje a folha de {monthName(month)} vai de <b>{fmtDateBR(preview.start)}</b> a <b>{fmtDateBR(preview.end)}</b>.</p>}
          {saved.length > 0 && (
            <ul className="divide-y rounded-md border text-sm">
              {saved.map(([key, date]) => {
                const p = getPayrollPeriod(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1);
                return (
                  <li key={key} className="flex items-center justify-between gap-2 p-2">
                    <span><b className="inline-block first-letter:uppercase">{monthName(key)}</b> · fecha em {fmtDateBR(date)} <span className="text-xs text-muted-foreground">({fmtDateBR(p.start)} a {fmtDateBR(p.end)})</span></span>
                    <Button size="icon" variant="ghost" className="h-8 w-8" aria-label={`Voltar ${monthName(key)} ao padrão`} title="Voltar ao fechamento padrão"
                      disabled={saving} onClick={() => void run(() => saveClosingOverride(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, null), 'Mês voltou ao fechamento padrão')}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground border-t pt-4">O fechamento por mês fica disponível depois que a migração 0023 for aplicada no banco.</p>
      )}
    </div>
  );
}
