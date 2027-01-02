import { useEffect, useState } from 'react';
import type { Database } from '@/integrations/supabase/types';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { describeDbError } from '@/utils/dbErrors';
import { fmtBalance, parseBalance } from '@/utils/mirrorUtils';
import { useAuth } from '@/hooks/useAuth';
import { Employee, MANAGER_SECTOR, SECTOR_LABELS } from '@/hooks/useEmployees';
import { toast } from 'sonner';
import { Search, Pencil, Shield, ShieldOff, Trash2, UserCheck, UserX } from 'lucide-react';
import { DeleteEmployeeDialog } from './DeleteEmployeeDialog';
import { BirthdayAdminField } from '@/components/birthdays/BirthdayAdminField';
import { HourBankAdjustments } from './HourBankAdjustments';
import { useSectors } from '@/hooks/useSectors';
import { ManagerScopeDialog } from './ManagerScopeDialog';
import { TrackingStartAll } from './TrackingStartAll';
import { scopeLabel, scopeOf, type ManagerScope } from '@/utils/managerScope';

interface Props {
  employees: Employee[];
  /** Erro ao carregar a lista (ex.: sem permissão); evita confundir com "lista vazia". */
  error?: string | null;
  reload: () => void;
  /** Todos, sem o filtro de equipe da Administração (para escolher pessoas avulsas). */
  allEmployees?: Employee[];
}

export function EmployeesManager({ employees, error, reload, allEmployees }: Props) {
  const { user } = useAuth();
  const [search, setSearch] = useState('');
  const [editing, setEditingState] = useState<Employee | null>(null);
  // Texto do saldo inicial (ex.: "-25:29"): guardado à parte para a pessoa poder digitar sem o campo "pular".
  const [bankText, setBankText] = useState('');
  const setEditing = (emp: Employee | null) => {
    if (emp && emp.user_id !== editing?.user_id) setBankText(fmtBalance(emp.bankOpeningMinutes ?? 0));
    setEditingState(emp);
  };
  const [deleting, setDeleting] = useState<Employee | null>(null);
  const { sectors, available: sectorsAvailable } = useSectors();
  // E-mail de login de cada pessoa (0034). Sem a migração, a lista segue sem e-mail.
  const [emails, setEmails] = useState<Map<string, string>>(new Map());
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { data, error } = await supabase.rpc('admin_user_emails');
        if (alive && !error && Array.isArray(data)) setEmails(new Map(data.map(r => [r.user_id, r.email])));
      } catch { /* banco sem a 0034 */ }
    })();
    return () => { alive = false; };
  }, [employees]);

  // Abrangência da gestão (0035): undefined nas listas = banco ainda sem a migração.
  const hasScope = (e: Employee) => e.managesSectors !== undefined;
  const scopeOfEmp = (e: Employee): ManagerScope =>
    scopeOf({ manages_sectors: e.managesSectors, manages_users: e.managesUsers, manages_sector: e.managesSector });
  // Janela "de quem cuida": ao dar acesso de administrador (grant) ou ao editar (edit).
  const [scopeAsk, setScopeAsk] = useState<{ person: Employee; mode: 'grant' | 'edit'; initial: ManagerScope } | null>(null);

  /** Função como aparece na lista; quem é da gestão mostra de quem cuida. */
  const roleLabel = (e: Employee) => {
    const base = SECTOR_LABELS[e.sector] || e.sector;
    if (hasScope(e) && (e.isAdmin || e.sector === MANAGER_SECTOR)) return `${base} · ${scopeLabel(scopeOfEmp(e))}`;
    return e.sector === MANAGER_SECTOR && e.managesSector ? `${base} · ${SECTOR_LABELS[e.managesSector] || e.managesSector}` : base;
  };

  const saveScope = (userId: string, scope: ManagerScope) =>
    supabase.from('profiles').update({ manages_sectors: scope.sectors, manages_users: scope.users }).eq('user_id', userId);

  const confirmScope = async (scope: ManagerScope) => {
    if (!scopeAsk) return;
    const { person, mode } = scopeAsk;
    setScopeAsk(null);
    if (mode === 'edit') {
      // Só muda no formulário; grava junto com o resto ao clicar em Salvar.
      setEditingState(prev => prev && prev.user_id === person.user_id ? { ...prev, managesSectors: scope.sectors, managesUsers: scope.users } : prev);
      return;
    }
    const { error } = await supabase.from('user_roles').insert({ user_id: person.user_id, role: 'admin' });
    if (error) return toast.error(describeDbError(error));
    const saved = await saveScope(person.user_id, scope);
    if (saved.error) toast.error(`Acesso dado, mas a equipe não foi salva: ${describeDbError(saved.error)}`);
    else toast.success(`${person.name} agora é administrador · ${scopeLabel(scope)}`);
    reload();
  };

  const pending = employees.filter(e => e.approvalStatus === 'pendente' && !e.isAdmin);
  const filtered = employees.filter(e =>
    (e.approvalStatus === 'aprovado' || e.isAdmin) && (
    e.name.toLowerCase().includes(search.toLowerCase()) ||
    roleLabel(e).toLowerCase().includes(search.toLowerCase()) ||
    (emails.get(e.user_id) ?? '').toLowerCase().includes(search.toLowerCase())),
  );

  const setApproval = async (emp: Employee, status: 'aprovado' | 'rejeitado') => {
    const { error } = await supabase.from('profiles').update({ approval_status: status }).eq('user_id', emp.user_id);
    if (error) return toast.error(describeDbError(error));
    toast.success(status === 'aprovado' ? `${emp.name} aprovado` : `Cadastro de ${emp.name} recusado`);
    reload();
  };

  const saveEdit = async () => {
    if (!editing) return;
    const before = employees.find(e => e.user_id === editing.user_id);
    const wasManager = before?.sector === MANAGER_SECTOR;
    const isManager = editing.sector === MANAGER_SECTOR;
    // Sair da função de gestor tira o acesso de admin; não deixe alguém fazer isso consigo mesmo por engano.
    if (editing.user_id === user?.id && before && editing.active !== before.active) {
      return toast.error('Você não pode desativar a sua própria conta');
    }
    if (editing.user_id === user?.id && wasManager && !isManager) {
      return toast.error('Você não pode tirar a sua própria função de gestor(a): perderia o acesso de administrador.');
    }
    const { error } = await supabase
      .from('profiles')
      .update({
        name: editing.name.trim(), sector: editing.sector as Database['public']['Enums']['app_sector'],
        active: editing.active, saturday_compensation: editing.saturdayCompensation,
        // Só envia o início da contagem se o banco já tiver a coluna (migração 0018).
        ...(editing.trackingStart ? { tracking_start: editing.trackingStart } : {}),
        ...(editing.bankOpeningMinutes !== null ? { bank_opening_minutes: editing.bankOpeningMinutes } : {}),
        // Controle de jornada: só se o banco já tiver a coluna (migração 0032).
        ...(editing.hourTracking !== null ? { hour_tracking: editing.hourTracking } : {}),
        // Abrangência (0035); sem ela, "gestor(a) de" da 0034. Quem sai da gestão volta ao vazio.
        ...(hasScope(editing)
          ? {
            manages_sectors: isManager || editing.isAdmin ? editing.managesSectors : [],
            manages_users: isManager || editing.isAdmin ? editing.managesUsers : [],
          }
          : editing.managesSector !== undefined ? { manages_sector: isManager ? editing.managesSector : null } : {}),
      })
      .eq('user_id', editing.user_id);
    if (error) return toast.error(describeDbError(error));
    if (isManager && !wasManager) toast.success(`${editing.name} agora é Gestor(a) / Supervisor(a), com acesso de administrador`);
    else if (wasManager && !isManager) toast.success(`${editing.name} saiu da gestão e perdeu o acesso de administrador`);
    else toast.success('Cadastro atualizado');
    setEditing(null);
    reload();
  };

  const toggleActive = async (emp: Employee) => {
    if (emp.user_id === user?.id) return toast.error('Você não pode desativar a sua própria conta');
    const { error } = await supabase
      .from('profiles')
      .update({ active: !emp.active })
      .eq('user_id', emp.user_id);
    if (error) return toast.error(describeDbError(error));
    toast.success(emp.active ? 'Colaborador desativado' : 'Colaborador reativado');
    reload();
  };

  const toggleAdmin = async (emp: Employee) => {
    if (emp.user_id === user?.id) return toast.error('Você não pode alterar seu próprio perfil de acesso');
    if (emp.sector === MANAGER_SECTOR && emp.isAdmin) {
      return toast.error('O acesso de administrador vem da função Gestor(a) / Supervisor(a). Para tirá-lo, troque a função no botão Editar.');
    }
    if (emp.isAdmin) {
      const { error } = await supabase
        .from('user_roles').delete().eq('user_id', emp.user_id).eq('role', 'admin');
      if (error) return toast.error(describeDbError(error));
      if (hasScope(emp)) await saveScope(emp.user_id, { sectors: [], users: [] });
      toast.success(`${emp.name} agora é usuário comum`);
    } else {
      // Com a 0035, antes de dar o acesso pergunta de quem a pessoa vai cuidar.
      if (hasScope(emp)) return setScopeAsk({ person: emp, mode: 'grant', initial: scopeOfEmp(emp) });
      const { error } = await supabase
        .from('user_roles').insert({ user_id: emp.user_id, role: 'admin' });
      if (error) return toast.error(describeDbError(error));
      toast.success(`${emp.name} agora é administrador`);
    }
    reload();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar por nome, função ou e-mail..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <TrackingStartAll employees={employees} reload={reload} />
      </div>

      {pending.length > 0 && (
        <div className="space-y-2 rounded-lg border border-primary/40 bg-primary/5 p-3">
          <p className="text-sm font-medium text-foreground">Aguardando aprovação ({pending.length})</p>
          {pending.map(emp => (
            <div key={emp.user_id} className="flex items-center justify-between gap-3 p-2 rounded-md bg-card border">
              <div className="min-w-0">
                <div className="font-medium truncate">{emp.name}</div>
                <div className="text-xs text-muted-foreground">{roleLabel(emp)}</div>
                {emails.get(emp.user_id) && <div className="truncate text-xs text-muted-foreground">{emails.get(emp.user_id)}</div>}
              </div>
              <div className="flex gap-2">
                <Button size="sm" onClick={() => setApproval(emp, 'aprovado')}><UserCheck className="h-4 w-4" /> Aprovar</Button>
                <Button size="sm" variant="outline" onClick={() => setApproval(emp, 'rejeitado')}><UserX className="h-4 w-4" /> Recusar</Button>
                <Button size="icon" variant="ghost" className="h-9 w-9" title="Apagar cadastro" aria-label={`Apagar ${emp.name}`} onClick={() => setDeleting(emp)}>
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="grid gap-2 lg:grid-cols-2">
        {error && (
          <div className="text-center text-destructive py-4 text-sm space-y-2 lg:col-span-2">
            <p>Não foi possível carregar os colaboradores. Os dados continuam salvos no banco.</p>
            <p className="text-xs">{error}</p>
            <Button size="sm" variant="outline" onClick={reload}>Tentar de novo</Button>
          </div>
        )}
        {!error && filtered.length === 0 && (
          <p className="text-center text-muted-foreground py-6 text-sm lg:col-span-2">Nenhum colaborador encontrado.</p>
        )}
        {filtered.map(emp => (
          <div
            key={emp.user_id}
            className={`flex items-center justify-between gap-3 p-3 rounded-lg border bg-card ${
              emp.active ? '' : 'opacity-60'
            }`}
          >
            <div className="min-w-0">
              <div className="font-medium flex flex-wrap items-center gap-x-2 gap-y-1">
                {emp.name}
                {emp.isAdmin && <Badge variant="default" className="text-xs">Admin</Badge>}
                {!emp.active && <Badge variant="outline" className="text-xs">Inativo</Badge>}
                {emp.saturdayCompensation && <Badge variant="secondary" className="text-xs">Compensa sábado</Badge>}
                {emp.hourTracking === false && <Badge variant="outline" className="text-xs">Ponto livre</Badge>}
              </div>
              <div className="text-xs text-muted-foreground">{roleLabel(emp)}</div>
              {emails.get(emp.user_id) && <div className="truncate text-xs text-muted-foreground">{emails.get(emp.user_id)}</div>}
            </div>
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="icon" className="h-8 w-8" title="Editar" onClick={() => setEditing({ ...emp })}>
                <Pencil className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost" size="icon" className="h-8 w-8"
                title={emp.isAdmin ? 'Remover administrador' : 'Tornar administrador'}
                onClick={() => toggleAdmin(emp)}
              >
                {emp.isAdmin ? <ShieldOff className="h-4 w-4" /> : <Shield className="h-4 w-4" />}
              </Button>
              <Button
                variant="ghost" size="icon" className="h-8 w-8"
                title={emp.active ? 'Desativar acesso' : 'Reativar acesso'}
                onClick={() => toggleActive(emp)}
              >
                {emp.active ? <UserX className="h-4 w-4 text-destructive" /> : <UserCheck className="h-4 w-4 text-success" />}
              </Button>
              {emp.user_id !== user?.id && (
                <Button
                  variant="ghost" size="icon" className="h-8 w-8"
                  title="Apagar colaborador" aria-label={`Apagar ${emp.name}`}
                  onClick={() => setDeleting(emp)}
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>

      <ManagerScopeDialog
        person={scopeAsk?.person ?? null}
        employees={allEmployees ?? employees}
        sectors={sectors}
        initial={scopeAsk?.initial ?? { sectors: [], users: [] }}
        title={scopeAsk?.mode === 'grant' ? `Dar acesso de administrador a ${scopeAsk.person.name}` : 'De quem cuida'}
        confirmLabel={scopeAsk?.mode === 'grant' ? 'Dar acesso' : 'Confirmar'}
        onConfirm={confirmScope}
        onCancel={() => setScopeAsk(null)}
      />

      <DeleteEmployeeDialog
        employee={deleting}
        onClose={() => setDeleting(null)}
        onDeleted={() => { setDeleting(null); reload(); }}
      />

      <Dialog open={!!editing} onOpenChange={open => !open && setEditing(null)}>
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Editar colaborador</DialogTitle></DialogHeader>
          {editing && (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Nome</Label>
                <Input value={editing.name} onChange={e => setEditing({ ...editing, name: e.target.value })} />
                {emails.get(editing.user_id) && <p className="text-xs text-muted-foreground">E-mail de login: {emails.get(editing.user_id)}</p>}
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Setor</Label>
                <Select
                  value={editing.sector}
                  onValueChange={v => {
                    const next = { ...editing, sector: v };
                    setEditing(next);
                    // Virou da gestão agora: já pergunta de quem vai cuidar.
                    if (v === MANAGER_SECTOR && editing.sector !== MANAGER_SECTOR && !editing.isAdmin && hasScope(editing)) {
                      setScopeAsk({ person: next, mode: 'edit', initial: scopeOfEmp(editing) });
                    }
                  }}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {sectors.filter(s => s.active || s.sector === editing.sector).map(s => (
                      <SelectItem key={s.sector} value={s.sector}>{s.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {editing.sector === MANAGER_SECTOR && (
                  <p className="text-xs text-muted-foreground">Gestor(a) / Supervisor(a) tem todos os acessos do administrador enquanto estiver aprovado e ativo.</p>
                )}
              </div>
              {hasScope(editing) && (editing.sector === MANAGER_SECTOR || editing.isAdmin) && (
                <div className="flex items-center justify-between gap-3 rounded-lg border p-3">
                  <div className="min-w-0">
                    <Label className="text-sm">Cuida de</Label>
                    <p className="text-sm">{scopeLabel(scopeOfEmp(editing))}</p>
                    <p className="text-xs text-muted-foreground">A Administração dessa pessoa abre filtrada aqui. O acesso continua o de administrador.</p>
                  </div>
                  <Button
                    size="sm" variant="outline"
                    onClick={() => setScopeAsk({ person: editing, mode: 'edit', initial: scopeOfEmp(editing) })}
                  >
                    Alterar
                  </Button>
                </div>
              )}
              {!hasScope(editing) && editing.sector === MANAGER_SECTOR && sectorsAvailable && editing.managesSector !== undefined && (
                <div className="space-y-1.5">
                  <Label className="text-xs">Gestor(a) de</Label>
                  <Select
                    value={editing.managesSector ?? 'geral'}
                    onValueChange={v => setEditing({ ...editing, managesSector: v === 'geral' ? null : v })}
                  >
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="geral">Gestão geral (todas as equipes)</SelectItem>
                      {sectors.filter(s => s.sector !== MANAGER_SECTOR && (s.active || s.sector === editing.managesSector)).map(s => (
                        <SelectItem key={s.sector} value={s.sector}>{s.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    A Administração abre filtrada nessa equipe. O acesso continua o mesmo: dá para ver as outras equipes no filtro.
                  </p>
                </div>
              )}
              <div className="flex items-center justify-between rounded-lg border p-3">
                <Label className="text-sm">Acesso ativo</Label>
                <Switch checked={editing.active} onCheckedChange={v => setEditing({ ...editing, active: v })} />
              </div>
              {editing.hourTracking !== null && (
                <div className="flex items-center justify-between gap-3 rounded-lg border p-3">
                  <div>
                    <Label className="text-sm" htmlFor="hour-tracking">Controlar jornada (bate ponto)</Label>
                    <p className="text-xs text-muted-foreground">
                      Desligado = ponto livre: não precisa bater ponto, não tem saldo, atraso nem ranking.
                      Para a gestão e cargos de confiança. Religando, a contagem volta.
                    </p>
                  </div>
                  <Switch id="hour-tracking" checked={editing.hourTracking} onCheckedChange={v => setEditing({ ...editing, hourTracking: v })} />
                </div>
              )}
              {editing.trackingStart !== null && (
                <div className="space-y-1.5">
                  <Label className="text-xs" htmlFor="tracking-start">Início da contagem das horas</Label>
                  <Input
                    id="tracking-start" type="date" value={editing.trackingStart}
                    onChange={e => e.target.value && setEditing({ ...editing, trackingStart: e.target.value })}
                  />
                  <p className="text-xs text-muted-foreground">Dias antes desta data não cobram jornada nem entram no saldo e no ranking. O padrão é a data de criação da conta.</p>
                </div>
              )}
              {editing.bankOpeningMinutes !== null && (
                <div className="space-y-1.5">
                  <Label className="text-xs" htmlFor="bank-opening">Saldo inicial do banco de horas</Label>
                  <Input
                    id="bank-opening" placeholder="-25:29" value={bankText}
                    onChange={e => {
                      setBankText(e.target.value);
                      const minutes = parseBalance(e.target.value);
                      if (minutes !== null) setEditing({ ...editing, bankOpeningMinutes: minutes });
                    }}
                  />
                  <p className="text-xs text-muted-foreground">Saldo que a pessoa já tinha no RH antes do início da contagem (ex.: -25:29 ou +3:00). Use 00:00 se não houver.</p>
                </div>
              )}
              <HourBankAdjustments userId={editing.user_id} />
              <BirthdayAdminField userId={editing.user_id} />
              <div className="flex items-center justify-between gap-3 rounded-lg border p-3">
                <div>
                  <Label className="text-sm">Compensar sábado na semana</Label>
                  <p className="text-xs text-muted-foreground">1h de intervalo (8h48/dia) e folga aos sábados.</p>
                </div>
                <Switch checked={editing.saturdayCompensation} onCheckedChange={v => setEditing({ ...editing, saturdayCompensation: v })} />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>Cancelar</Button>
            <Button onClick={saveEdit}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
