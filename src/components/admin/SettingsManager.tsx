import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import { getPayrollClosingDay } from '@/utils/timeUtils';
import { toast } from 'sonner';
import { CalendarCog } from 'lucide-react';

export function SettingsManager({ onSaved }: { onSaved: (day: number) => void }) {
  const [day, setDay] = useState(getPayrollClosingDay());
  const save = async () => {
    const d = Math.round(day);
    if (d < 1 || d > 28) return toast.error('Escolha um dia entre 1 e 28');
    const { error } = await supabase.from('app_settings').update({ payroll_closing_day: d, updated_at: new Date().toISOString() }).eq('id', 1);
    if (error) return toast.error('Não foi possível salvar');
    toast.success(`Fechamento da folha agora é no dia ${d}`);
    onSaved(d);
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
          <Label className="text-xs">Dia do fechamento (1 a 28)</Label>
          <Input type="number" min={1} max={28} value={day} onChange={e => setDay(Number(e.target.value))} />
        </div>
        <Button onClick={save}>Salvar</Button>
      </div>
    </div>
  );
}
