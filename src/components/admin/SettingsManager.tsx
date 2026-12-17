import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { usePayrollSettings } from '@/hooks/usePayrollSettings';
import { formatMinutesToTime, MONTH_END_CLOSING } from '@/utils/timeUtils';
import { toast } from 'sonner';
import { CalendarCog, Clock } from 'lucide-react';

export function SettingsManager() {
  const { closingDay, saveClosingDay, weeklyMinutes, saturdayMinutes, saveSchedule } = usePayrollSettings();
  const [weekly, setWeekly] = useState(weeklyMinutes / 60);
  const [saturday, setSaturday] = useState(saturdayMinutes / 60);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      await saveClosingDay(MONTH_END_CLOSING);
      toast.success('Fechamento automático ativado');
    } catch {
      toast.error('Não foi possível salvar');
    } finally {
      setSaving(false);
    }
  };

  const wMin = Math.round(weekly * 60);
  const sMin = Math.round(saturday * 60);
  const validSchedule = wMin >= 60 && wMin <= 4200 && sMin >= 0 && sMin <= wMin;
  const saveSched = async () => {
    if (!validSchedule) return toast.error('Verifique as horas: o sábado não pode passar da carga semanal');
    setSaving(true);
    try {
      await saveSchedule(wMin, sMin);
      toast.success(`Escala atualizada: ${weekly}h semanais`);
    } catch {
      toast.error('Não foi possível salvar');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="rounded-lg border bg-muted/30 p-4 space-y-3">
        <div className="font-medium flex items-center gap-2"><CalendarCog className="h-4 w-4" /> Fechamento da folha</div>
        <p className="text-xs text-muted-foreground">
          Fechamento automático no último dia de cada mês: dia 30 ou 31, conforme o calendário.
          Fevereiro fecha sempre no dia 28, inclusive em anos bissextos.
        </p>
        <p className="text-xs text-muted-foreground">
          O próximo período começa no dia seguinte ao fechamento. Em anos bissextos,
          o dia 29 de fevereiro entra no período de março, sem perder registros.
        </p>
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-medium">
            {closingDay === MONTH_END_CLOSING ? 'Fechamento automático ativo' : 'Fechamento automático disponível'}
          </span>
          {closingDay !== MONTH_END_CLOSING && (
            <Button onClick={save} disabled={saving}>{saving ? 'Salvando...' : 'Ativar fechamento automático'}</Button>
          )}
        </div>
      </div>

      <div className="rounded-lg border bg-muted/30 p-4 space-y-3">
        <div className="font-medium flex items-center gap-2"><Clock className="h-4 w-4" /> Escala de trabalho</div>
        <p className="text-xs text-muted-foreground">
          Defina a carga semanal e quantas horas são feitas aos sábados. O restante é dividido entre segunda e sexta.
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
        <div className="flex justify-end">
          <Button onClick={saveSched} disabled={saving || !validSchedule}>{saving ? 'Salvando...' : 'Salvar escala'}</Button>
        </div>
      </div>
    </div>
  );
}
