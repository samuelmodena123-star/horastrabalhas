import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Employee } from '@/hooks/useEmployees';
import { getTodayDate } from '@/utils/timeUtils';
import { fmtDateBR } from '@/utils/mirrorUtils';
import { toast } from 'sonner';
import { Gavel, Send, Trash2 } from 'lucide-react';

export const PENALTY_LABELS: Record<string, string> = {
  aviso_atraso: 'Aviso de atraso',
  aviso_falta: 'Aviso de falta',
  advertencia: 'Advertência',
  suspensao: 'Suspensão',
};

export interface Penalty {
  id: string;
  user_id: string;
  kind: string;
  reason: string;
  points: number;
  occurred_on: string;
  created_at: string;
}

const empty = { user_id: '', kind: 'aviso_atraso', reason: '', points: 0, occurred_on: getTodayDate(), notify: true };

export function PenaltiesManager({ employees }: { employees: Employee[] }) {
  const { user } = useAuth();
  const [list, setList] = useState<Penalty[]>([]);
  const [form, setForm] = useState(empty);
  const [saving, setSaving] = useState(false);
  const names = new Map(employees.map(e => [e.user_id, e.name]));

  const load = useCallback(async () => {
    const { data } = await supabase.from('penalties').select('*').order('occurred_on', { ascending: false });
    setList((data || []) as Penalty[]);
  }, []);
  useEffect(() => { load(); }, [load]);

  const save = async () => {
    if (!form.user_id || !form.reason.trim()) return toast.error('Escolha o colaborador e descreva o motivo');
    setSaving(true);
    const { error } = await supabase.from('penalties').insert({
      user_id: form.user_id, kind: form.kind, reason: form.reason.trim(),
      points: Math.max(0, Number(form.points) || 0), occurred_on: form.occurred_on, created_by: user?.id,
    });
    if (!error && form.notify) {
      const pts = Number(form.points) > 0 ? `\nPerda de ${form.points} ponto(s) na premiação.` : '';
      await supabase.from('announcements').insert({
        title: `${PENALTY_LABELS[form.kind]} · ${fmtDateBR(form.occurred_on)}`,
        message: form.reason.trim() + pts,
        type: form.kind === 'advertencia' || form.kind === 'suspensao' ? 'urgente' : 'aviso',
        audience: 'pessoa', target_user: form.user_id, created_by: user?.id, starts_at: getTodayDate(),
      });
    }
    setSaving(false);
    if (error) return toast.error('Não foi possível registrar');
    toast.success(form.notify ? 'Registrado e comunicado ao colaborador' : 'Registrado');
    setForm({ ...empty, occurred_on: getTodayDate() });
    load();
  };

  const remove = async (id: string) => {
    const { error } = await supabase.from('penalties').delete().eq('id', id);
    if (error) return toast.error('Não foi possível remover');
    load();
  };

  return (
    <div className="space-y-4">
      <div className="rounded-lg border bg-muted/30 p-4 space-y-3">
        <div className="font-medium flex items-center gap-2"><Gavel className="h-4 w-4" /> Nova punição ou comunicado</div>
        <div className="grid sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label className="text-xs">Colaborador</Label>
            <Select value={form.user_id} onValueChange={v => setForm({ ...form, user_id: v })}>
              <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
              <SelectContent>
                {employees.map(e => <SelectItem key={e.user_id} value={e.user_id}>{e.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Tipo</Label>
            <Select value={form.kind} onValueChange={v => setForm({ ...form, kind: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {Object.entries(PENALTY_LABELS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Data da ocorrência</Label>
            <Input type="date" value={form.occurred_on} onChange={e => setForm({ ...form, occurred_on: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Pontos descontados da premiação</Label>
            <Input type="number" min={0} value={form.points} onChange={e => setForm({ ...form, points: Number(e.target.value) })} />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Mensagem ao colaborador</Label>
          <Textarea value={form.reason} onChange={e => setForm({ ...form, reason: e.target.value })} placeholder="Ex.: Você chegou às 08:40 hoje. Atenção ao horário de entrada." />
        </div>
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={form.notify} onCheckedChange={v => setForm({ ...form, notify: v })} />
            Enviar mensagem individual ao colaborador
          </label>
          <Button onClick={save} disabled={saving} className="gap-1.5"><Send className="h-4 w-4" /> Registrar</Button>
        </div>
      </div>

      <div className="space-y-2">
        {list.length === 0 && <p className="text-center text-sm text-muted-foreground py-6">Nenhuma punição registrada.</p>}
        {list.map(p => (
          <div key={p.id} className="flex items-start justify-between gap-3 rounded-lg border bg-card p-3">
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-medium">{names.get(p.user_id) || 'Colaborador'}</span>
                <Badge variant="outline" className="text-xs">{PENALTY_LABELS[p.kind] || p.kind}</Badge>
                {p.points > 0 && <Badge variant="destructive" className="text-xs">-{p.points} pts</Badge>}
                <span className="text-xs text-muted-foreground">{fmtDateBR(p.occurred_on)}</span>
              </div>
              <p className="text-sm text-muted-foreground whitespace-pre-line">{p.reason}</p>
            </div>
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => remove(p.id)} title="Remover">
              <Trash2 className="h-4 w-4 text-destructive" />
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}
