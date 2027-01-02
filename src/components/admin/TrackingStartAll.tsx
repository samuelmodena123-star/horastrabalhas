import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import type { Employee } from '@/hooks/useEmployees';
import { describeDbError } from '@/utils/dbErrors';
import { CalendarClock } from 'lucide-react';
import { toast } from 'sonner';

interface Props {
  /** Quem aparece na lista agora (respeita o filtro de equipe). */
  employees: Employee[];
  reload: () => void;
}

/**
 * Muda o "início da contagem das horas" de várias pessoas de uma vez.
 * Ex.: começar todo mundo numa segunda-feira depois de feriado emendado.
 * Dias antes da data não cobram jornada nem entram no saldo, no banco e no ranking.
 */
export function TrackingStartAll({ employees, reload }: Props) {
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState('');
  const [saving, setSaving] = useState(false);
  // trackingStart null = banco sem a coluna; quem não conta horas (ponto livre) não precisa.
  const targets = employees.filter(e => e.trackingStart !== null && e.approvalStatus === 'aprovado' && e.hourTracking !== false);
  if (employees.length > 0 && employees.every(e => e.trackingStart === null)) return null;

  const apply = async () => {
    setSaving(true);
    const { data, error } = await supabase.from('profiles')
      .update({ tracking_start: date })
      .in('user_id', targets.map(e => e.user_id))
      .select('user_id');
    setSaving(false);
    if (error) return toast.error(describeDbError(error));
    toast.success(`Contagem a partir de ${date.split('-').reverse().join('/')} para ${data?.length ?? 0} colaboradores`);
    setOpen(false);
    reload();
  };

  return (
    <>
      <Button variant="outline" onClick={() => { setDate(''); setOpen(true); }} className="shrink-0">
        <CalendarClock className="h-4 w-4" /> Início da contagem
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Início da contagem para todos</DialogTitle>
            <DialogDescription>
              Dias antes desta data não cobram jornada nem entram no saldo, no banco de horas e no ranking.
              Os registros já feitos não são apagados.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="tracking-start-all" className="text-xs">Começar a contar em</Label>
            <Input id="tracking-start-all" type="date" value={date} onChange={e => setDate(e.target.value)} />
          </div>
          <p className="rounded-md bg-muted/60 p-2 text-xs">
            Vale para <span className="font-medium">{targets.length} colaboradores</span> aprovados da lista atual
            (quem está com ponto livre fica de fora). Para uma pessoa só, use Editar.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button onClick={() => void apply()} disabled={!date || saving || targets.length === 0}>Aplicar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
