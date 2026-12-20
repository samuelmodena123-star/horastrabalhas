import { useCallback, useEffect, useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { describeDbError } from '@/utils/dbErrors';
import { useAuth } from '@/hooks/useAuth';
import { getTodayDate } from '@/utils/timeUtils';
import { toast } from 'sonner';
import { CheckCircle2, ClipboardList, Plus, Trash2, Trophy, Medal, Award, Star } from 'lucide-react';
import { earnsPoints, TaskStatus } from '@/utils/taskPoints';


interface Task {
  id: string;
  title: string;
  description: string | null;
  points: number;
  assigned_to: string | null;
  due_date: string | null;
  status: TaskStatus;
}

interface Reward {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  points: number;
  reference_month: string | null;
}

interface Employee {
  user_id: string;
  name: string;
  sector: string;
}

const STATUS_LABELS: Record<TaskStatus, string> = {
  pendente: 'Pendente',
  em_andamento: 'Em andamento',
  concluida: 'Aguardando aprovação',
  aprovada: 'Aprovada',
};

const STATUS_COLORS: Record<TaskStatus, string> = {
  pendente: 'bg-muted text-muted-foreground',
  em_andamento: 'bg-amber-100 text-amber-800',
  concluida: 'bg-blue-100 text-blue-800',
  aprovada: 'bg-emerald-100 text-emerald-800',
};

export function TasksPanel() {
  const { user, isAdmin } = useAuth();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [rewards, setRewards] = useState<Reward[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'todas' | 'minhas'>('minhas');

  const [taskOpen, setTaskOpen] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [rewardOpen, setRewardOpen] = useState(false);
  const [newTask, setNewTask] = useState({ title: '', description: '', points: 10, assigned_to: '', due_date: '' });
  const [newReward, setNewReward] = useState({ user_id: '', title: '', description: '', points: 0 });

  const loadAll = async () => {
    const [t, r, p] = await Promise.all([
      supabase.from('tasks').select('*').order('created_at', { ascending: false }),
      supabase.from('rewards').select('*').order('created_at', { ascending: false }),
      supabase.from('profiles').select('user_id, name, sector'),
    ]);
    const failed = t.error ?? r.error;
    setLoadError(failed ? `Não foi possível carregar tarefas e premiações. ${describeDbError(failed)}` : null);
    if (t.data) setTasks(t.data as Task[]);
    if (r.data) setRewards(r.data as Reward[]);
    if (p.data) setEmployees(p.data as Employee[]);
    setLoading(false);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const nameOf = useCallback((id: string | null) =>
    employees.find(e => e.user_id === id)?.name || (id ? 'Colaborador' : 'Sem responsável'), [employees]);

  const ranking = useMemo(() => {
    const map = new Map<string, number>();
    tasks.forEach(t => {
      if (t.assigned_to && earnsPoints(t.status)) {
        map.set(t.assigned_to, (map.get(t.assigned_to) || 0) + t.points);
      }
    });
    rewards.forEach(r => map.set(r.user_id, (map.get(r.user_id) || 0) + r.points));
    return Array.from(map.entries())
      .map(([id, points]) => ({ id, points, name: nameOf(id) }))
      .sort((a, b) => b.points - a.points);
  }, [tasks, rewards, nameOf]);

  const visibleTasks = tasks.filter(t => (filter === 'minhas' ? t.assigned_to === user?.id : true));

  const createTask = async () => {
    if (!newTask.title.trim()) return toast.error('Informe o título da tarefa');
    const { error } = await supabase.from('tasks').insert({
      title: newTask.title.trim(),
      description: newTask.description.trim() || null,
      points: Number(newTask.points) || 0,
      assigned_to: newTask.assigned_to || null,
      due_date: newTask.due_date || null,
      created_by: user?.id ?? null,
    });
    if (error) return toast.error(describeDbError(error));
    toast.success('Tarefa criada');
    setTaskOpen(false);
    setNewTask({ title: '', description: '', points: 10, assigned_to: '', due_date: '' });
    loadAll();
  };

  const changeStatus = async (task: Task, status: TaskStatus) => {
    const { error } = await supabase
      .from('tasks')
      .update({ status, completed_at: status === 'concluida' || status === 'aprovada' ? new Date().toISOString() : null })
      .eq('id', task.id);
    if (error) return toast.error(describeDbError(error));
    toast.success(`Tarefa marcada como ${STATUS_LABELS[status].toLowerCase()}`);
    loadAll();
  };

  const removeTask = async (id: string) => {
    const { error } = await supabase.from('tasks').delete().eq('id', id);
    if (error) return toast.error(describeDbError(error));
    toast.success('Tarefa excluída');
    loadAll();
  };

  const createReward = async () => {
    if (!newReward.user_id || !newReward.title.trim()) return toast.error('Escolha o colaborador e o título');
    const { error } = await supabase.from('rewards').insert({
      user_id: newReward.user_id,
      title: newReward.title.trim(),
      description: newReward.description.trim() || null,
      points: Number(newReward.points) || 0,
      reference_month: getTodayDate(),
      created_by: user?.id ?? null,
    });
    if (error) return toast.error(describeDbError(error));
    toast.success('Premiação registrada');
    setRewardOpen(false);
    setNewReward({ user_id: '', title: '', description: '', points: 0 });
    loadAll();
  };

  const removeReward = async (id: string) => {
    const { error } = await supabase.from('rewards').delete().eq('id', id);
    if (error) return toast.error(describeDbError(error));
    toast.success('Premiação removida');
    loadAll();
  };

  if (loading) {
    return <p className="text-center text-muted-foreground py-10">Carregando tarefas...</p>;
  }

  const medal = (i: number) =>
    i === 0 ? <Trophy className="h-4 w-4 text-amber-500" /> :
    i === 1 ? <Medal className="h-4 w-4 text-slate-400" /> :
    i === 2 ? <Award className="h-4 w-4 text-amber-700" /> :
    <Star className="h-4 w-4 text-muted-foreground" />;

  return (
    <div className="space-y-6">
      {loadError && <p className="text-sm text-destructive">{loadError}</p>}
      <Card className="shadow-card">
        <CardHeader className="pb-4">
          <CardTitle className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-primary/10">
              <Trophy className="h-5 w-5 text-primary" />
            </div>
            <span>Ranking de Premiação</span>
            {isAdmin && (
              <Dialog open={rewardOpen} onOpenChange={setRewardOpen}>
                <DialogTrigger asChild>
                  <Button size="sm" variant="outline" className="ml-auto">
                    <Plus className="h-4 w-4" /> Premiação
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader><DialogTitle>Nova premiação</DialogTitle></DialogHeader>
                  <div className="space-y-3">
                    <div className="space-y-2">
                      <Label>Colaborador</Label>
                      <Select value={newReward.user_id} onValueChange={v => setNewReward({ ...newReward, user_id: v })}>
                        <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                        <SelectContent>
                          {employees.map(e => <SelectItem key={e.user_id} value={e.user_id}>{e.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>Título</Label>
                      <Input value={newReward.title} onChange={e => setNewReward({ ...newReward, title: e.target.value })} placeholder="Destaque do mês" />
                    </div>
                    <div className="space-y-2">
                      <Label>Descrição</Label>
                      <Textarea value={newReward.description} onChange={e => setNewReward({ ...newReward, description: e.target.value })} />
                    </div>
                    <div className="space-y-2">
                      <Label>Pontos</Label>
                      <Input type="number" value={newReward.points} onChange={e => setNewReward({ ...newReward, points: Number(e.target.value) })} />
                    </div>
                    <Button className="w-full" onClick={createReward}>Salvar premiação</Button>
                  </div>
                </DialogContent>
              </Dialog>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {ranking.length === 0 ? (
            <p className="text-center text-muted-foreground py-4 text-sm">Nenhuma pontuação ainda.</p>
          ) : ranking.map((r, i) => (
            <div key={r.id} className={`flex items-center justify-between p-3 rounded-lg border ${r.id === user?.id ? 'bg-primary/5 border-primary/30' : 'bg-card'}`}>
              <div className="flex items-center gap-3">
                {medal(i)}
                <span className="text-sm font-medium">{i + 1}º · {r.name}</span>
              </div>
              <span className="font-bold text-primary">{r.points} pts</span>
            </div>
          ))}

          {rewards.length > 0 && (
            <div className="pt-3 space-y-2">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Premiações concedidas</p>
              {rewards.map(r => (
                <div key={r.id} className="flex items-center justify-between p-3 rounded-lg bg-muted/40">
                  <div>
                    <p className="text-sm font-medium">{r.title} — {nameOf(r.user_id)}</p>
                    {r.description && <p className="text-xs text-muted-foreground">{r.description}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary">+{r.points} pts</Badge>
                    {isAdmin && (
                      <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => removeReward(r.id)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="shadow-card">
        <CardHeader className="pb-4">
          <CardTitle className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-accent/10">
              <ClipboardList className="h-5 w-5 text-accent" />
            </div>
            <span>Tarefas</span>
            <div className="ml-auto flex items-center gap-2">
              <Select value={filter} onValueChange={(v: 'todas' | 'minhas') => setFilter(v)}>
                <SelectTrigger className="w-36 h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="minhas">Minhas tarefas</SelectItem>
                  <SelectItem value="todas">Todas</SelectItem>
                </SelectContent>
              </Select>
              {isAdmin && (
                <Dialog open={taskOpen} onOpenChange={setTaskOpen}>
                  <DialogTrigger asChild>
                    <Button size="sm"><Plus className="h-4 w-4" /> Tarefa</Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader><DialogTitle>Nova tarefa</DialogTitle></DialogHeader>
                    <div className="space-y-3">
                      <div className="space-y-2">
                        <Label>Título</Label>
                        <Input value={newTask.title} onChange={e => setNewTask({ ...newTask, title: e.target.value })} />
                      </div>
                      <div className="space-y-2">
                        <Label>Descrição</Label>
                        <Textarea value={newTask.description} onChange={e => setNewTask({ ...newTask, description: e.target.value })} />
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-2">
                          <Label>Pontos</Label>
                          <Input type="number" value={newTask.points} onChange={e => setNewTask({ ...newTask, points: Number(e.target.value) })} />
                        </div>
                        <div className="space-y-2">
                          <Label>Prazo</Label>
                          <Input type="date" value={newTask.due_date} onChange={e => setNewTask({ ...newTask, due_date: e.target.value })} />
                        </div>
                      </div>
                      <div className="space-y-2">
                        <Label>Responsável</Label>
                        <Select value={newTask.assigned_to} onValueChange={v => setNewTask({ ...newTask, assigned_to: v })}>
                          <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                          <SelectContent>
                            {employees.map(e => <SelectItem key={e.user_id} value={e.user_id}>{e.name}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                      <Button className="w-full" onClick={createTask}>Criar tarefa</Button>
                    </div>
                  </DialogContent>
                </Dialog>
              )}
            </div>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {visibleTasks.length === 0 ? (
            <p className="text-center text-muted-foreground py-6 text-sm">Nenhuma tarefa encontrada.</p>
          ) : visibleTasks.map(task => (
            <div key={task.id} className="p-3 rounded-lg border bg-card space-y-2">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium">{task.title}</p>
                  {task.description && <p className="text-xs text-muted-foreground mt-0.5">{task.description}</p>}
                  <div className="flex flex-wrap items-center gap-2 mt-2">
                    <Badge variant="secondary" className={`text-xs ${STATUS_COLORS[task.status]}`}>{STATUS_LABELS[task.status]}</Badge>
                    <Badge variant="outline" className="text-xs">{task.points} pts</Badge>
                    <span className="text-xs text-muted-foreground">{nameOf(task.assigned_to)}</span>
                    {task.due_date && <span className="text-xs text-muted-foreground">Prazo: {task.due_date}</span>}
                  </div>
                </div>
                {isAdmin && (
                  <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => removeTask(task.id)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {task.assigned_to === user?.id && task.status === 'pendente' && (
                  <Button size="sm" variant="outline" onClick={() => changeStatus(task, 'em_andamento')}>Iniciar</Button>
                )}
                {task.assigned_to === user?.id && task.status !== 'concluida' && task.status !== 'aprovada' && (
                  <Button size="sm" onClick={() => changeStatus(task, 'concluida')}>
                    <CheckCircle2 className="h-4 w-4" /> Concluir
                  </Button>
                )}
                {isAdmin && task.status === 'concluida' && (
                  <Button size="sm" variant="outline" onClick={() => changeStatus(task, 'aprovada')}>Aprovar</Button>
                )}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
