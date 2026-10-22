import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { usePayrollSettings } from '@/hooks/usePayrollSettings';
import { toast } from 'sonner';
import { CalendarCog } from 'lucide-react';

export function SettingsManager() {
  const { closingDay, saveClosingDay } = usePayrollSettings();
  const [day, setDay] = useState(closingDay);
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (!Number.isInteger(day) || day < 1 || day > 28) return toast.error('Escolha um dia entre 1 e 28');
    setSaving(true);
    try {
      await saveClosingDay(day);
      toast.success(`Fechamento da folha agora é no dia ${day}`);
    } catch {
      toast.error('Não foi possível salvar');
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="rounded-lg border bg-muted/30 p-4 space-y-3 max-w-md">
      <div className="font-medium flex items-center gap-2"><CalendarCog className="h-4 w-4" /> Fechamento da folha</div>
      <p className="text-xs text-muted-foreground">
        O período vai do dia seguinte ao fechamento até o dia do fechamento do mês seguinte.
        Ex.: fechamento dia {day} = de {Math.min(day + 1, 29)} a {day}.
      </p>
      <div className="flex items-end gap-2">
        <div className="space-y-1.5 flex-1">
          <Label htmlFor="payroll-closing-day" className="text-xs">Dia do fechamento (1 a 28)</Label>
          <Input id="payroll-closing-day" type="number" min={1} max={28} value={day} onChange={e => setDay(Number(e.target.value))} disabled={saving} />
        </div>
        <Button onClick={save} disabled={saving}>{saving ? 'Salvando...' : 'Salvar'}</Button>
      </div>
    </div>
  );
}
