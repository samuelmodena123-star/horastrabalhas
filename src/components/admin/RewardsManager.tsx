import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Employee } from '@/hooks/useEmployees';
import { getTodayDate } from '@/utils/timeUtils';
import { toast } from 'sonner';
import { Award, Plus, Trash2, Sparkles } from 'lucide-react';
import { describeDbError } from '@/utils/dbErrors';

interface Reward {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  points: number;
  reference_month: string | null;
  created_at: string;
}

export function RewardsManager({ employees }: { employees: Employee[] }) {
  const { user } = useAuth();
  const [rewards, setRewards] = useState<Reward[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    user_id: '',
    title: '',
    description: '',
    points: 10,
    reference_month: getTodayDate().slice(0, 7),
  });

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('rewards').select('*').order('created_at', { ascending: false });
    setLoadError(error ? `Não foi possível carregar as premiações. ${describeDbError(error)}` : null);
    setRewards((data || []) as Reward[]);
  }, []);

  useEffect(() => { load(); }, [load]);

  const nameOf = (id: string) => employees.find(e => e.user_id === id)?.name || 'Colaborador';

  const handleSave = async () => {
    if (!form.user_id || !form.title.trim()) {
      toast.error('Escolha o colaborador e informe o título');
      return;
    }
    const { error } = await supabase.from('rewards').insert({
      user_id: form.user_id,
      title: form.title.trim(),
      description: form.description.trim() || null,
      points: Number(form.points) || 0,
      reference_month: form.reference_month ? `${form.reference_month}-01` : null,
      created_by: user?.id ?? null,
    });
    if (error) { toast.error('Não foi possível conceder a premiação'); return; }
    toast.success('Premiação concedida');
    setOpen(false);
    setForm({ ...form, title: '', description: '', points: 10 });
    load();
  };

  const handleDelete = async (id: string) => {
    const { error } = await supabase.from('rewards').delete().eq('id', id);
    if (error) { toast.error('Não foi possível remover'); return; }
    toast.success('Premiação removida');
    load();
  };

  return (
    <div className="space-y-4">
      {loadError && <p className="text-sm text-destructive">{loadError}</p>}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
          <Award className="h-4 w-4" /> Premiações concedidas ({rewards.length})
        </div>
        <Button size="sm" className="gap-1.5" onClick={() => setOpen(true)}>
          <Plus className="h-4 w-4" /> Conceder prêmio
        </Button>
      </div>

      <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1">
        {rewards.length === 0 ? (
          <p className="text-center text-muted-foreground py-6 text-sm">Nenhuma premiação concedida.</p>
        ) : rewards.map(r => (
          <div key={r.id} className="flex items-start justify-between gap-3 p-3 rounded-lg border bg-card">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-medium">{r.title}</span>
                <Badge variant="secondary" className="gap-1 text-xs">
                  <Sparkles className="h-3 w-3" />{r.points} pts
                </Badge>
              </div>
              <div className="text-xs text-muted-foreground mt-1">
                {nameOf(r.user_id)}
                {r.reference_month && ` · ref. ${r.reference_month.slice(0, 7).split('-').reverse().join('/')}`}
              </div>
              {r.description && <div className="text-xs text-muted-foreground mt-1 italic">"{r.description}"</div>}
            </div>
            <Button
              variant="ghost" size="icon"
              className="h-8 w-8 text-destructive hover:text-destructive"
              onClick={() => handleDelete(r.id)}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        ))}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Conceder premiação</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label className="text-xs">Colaborador</Label>
              <Select value={form.user_id} onValueChange={v => setForm({ ...form, user_id: v })}>
                <SelectTrigger><SelectValue placeholder="Selecionar" /></SelectTrigger>
                <SelectContent>
                  {employees.map(e => (
                    <SelectItem key={e.user_id} value={e.user_id}>{e.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Título</Label>
              <Input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="Destaque do mês" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Descrição</Label>
              <Textarea value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} placeholder="Opcional" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Pontos</Label>
                <Input type="number" value={form.points} onChange={e => setForm({ ...form, points: Number(e.target.value) })} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Mês de referência</Label>
                <Input type="month" value={form.reference_month} onChange={e => setForm({ ...form, reference_month: e.target.value })} />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button onClick={handleSave}>Conceder</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
