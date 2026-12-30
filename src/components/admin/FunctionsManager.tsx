import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { supabase } from '@/integrations/supabase/client';
import { describeDbError } from '@/utils/dbErrors';
import { Employee, MANAGER_SECTOR } from '@/hooks/useEmployees';
import { scopeOf } from '@/utils/managerScope';
import { useSectors, type SectorInfo } from '@/hooks/useSectors';
import { toast } from 'sonner';
import { Plus } from 'lucide-react';

interface Props {
  employees: Employee[];
  /** Depois de criar ou renomear, a lista de colaboradores mostra o nome novo. */
  onChanged?: () => void;
}

/**
 * Aba Funções: a gestão cria funções novas (ex.: Estagiário), renomeia, escolhe se aparecem
 * no cadastro e desativa as que não usa mais. Função não se apaga: pode ter gente e histórico nela.
 */
export function FunctionsManager({ employees, onChanged }: Props) {
  const { sectors, available, reload } = useSectors();
  const [newLabel, setNewLabel] = useState('');
  const [newSignup, setNewSignup] = useState(true);
  const [saving, setSaving] = useState(false);
  // Nomes sendo editados (código da função → texto digitado), para salvar só quando a pessoa confirma.
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const people = (code: string) => employees.filter(e => e.sector === code && e.approvalStatus !== 'rejeitado');
  // Quem tem a função inteira na abrangência (0035) ou, sem ela, "gestor(a) de" da 0034.
  const managers = (code: string) => employees.filter(e => (e.isAdmin || e.sector === MANAGER_SECTOR)
    && scopeOf({ manages_sectors: e.managesSectors, manages_users: e.managesUsers, manages_sector: e.managesSector }).sectors.includes(code));

  const create = async () => {
    const label = newLabel.trim();
    if (label.length < 2) return toast.error('Dê um nome com pelo menos 2 letras.');
    setSaving(true);
    const { error } = await supabase.rpc('create_sector', { p_label: label, p_signup: newSignup });
    setSaving(false);
    if (error) return toast.error(describeDbError(error));
    toast.success(`Função "${label}" criada. Para colocar alguém nela, edite a pessoa em Colaboradores.`);
    setNewLabel('');
    await reload();
    onChanged?.();
  };

  const update = async (s: SectorInfo, changes: Partial<Pick<SectorInfo, 'label' | 'signup' | 'active'>>) => {
    const { error } = await supabase.from('sector_settings').update(changes).eq('sector', s.sector);
    if (error) return toast.error(describeDbError(error));
    if (changes.label) {
      setDrafts(d => { const next = { ...d }; delete next[s.sector]; return next; });
      toast.success('Nome atualizado');
    }
    await reload();
    onChanged?.();
  };

  if (!available) {
    return (
      <div className="space-y-2 text-sm">
        <h2 className="text-lg font-semibold">Funções</h2>
        <p className="text-muted-foreground">
          Para criar e renomear funções e escolher gestores por função, aplique a migração 0034 no banco
          (arquivo <code>aplicar_migracao_0034.sql</code>, no SQL editor do Lovable Cloud).
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold">Funções</h2>
        <p className="text-sm text-muted-foreground">
          Funções do setor. Quem se cadastra escolhe uma das que aparecem no cadastro, e a gestão confere ao aprovar.
          Para dizer de quem cada gestor(a) cuida, edite a pessoa em Colaboradores e use "Cuida de".
        </p>
      </div>

      <div className="space-y-3 rounded-lg border p-3">
        <Label htmlFor="new-sector" className="text-sm font-medium">Nova função</Label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            id="new-sector" placeholder="Ex.: Estagiário" value={newLabel} maxLength={40}
            onChange={e => setNewLabel(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') create(); }}
          />
          <Button onClick={create} disabled={saving || newLabel.trim().length < 2} className="shrink-0">
            <Plus className="h-4 w-4" /> Criar função
          </Button>
        </div>
        <div className="flex items-center gap-2">
          <Switch id="new-sector-signup" checked={newSignup} onCheckedChange={setNewSignup} />
          <Label htmlFor="new-sector-signup" className="text-xs text-muted-foreground">Aparece na tela de cadastro</Label>
        </div>
      </div>

      <ul className="space-y-2">
        {sectors.map(s => {
          const isManager = s.sector === MANAGER_SECTOR;
          const draft = drafts[s.sector];
          const count = people(s.sector).length;
          const heads = managers(s.sector);
          return (
            <li key={s.sector} className={`space-y-2 rounded-lg border p-3 ${s.active ? '' : 'opacity-60'}`}>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <Input
                  aria-label={`Nome da função ${s.label}`} value={draft ?? s.label} maxLength={40}
                  onChange={e => setDrafts(d => ({ ...d, [s.sector]: e.target.value }))}
                  className="sm:max-w-xs"
                />
                {draft !== undefined && draft.trim() !== s.label && (
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => update(s, { label: draft.trim() })} disabled={draft.trim().length < 2}>Salvar nome</Button>
                    <Button size="sm" variant="ghost" onClick={() => setDrafts(d => { const next = { ...d }; delete next[s.sector]; return next; })}>Cancelar</Button>
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
                  <Badge variant="secondary">{count} {count === 1 ? 'pessoa' : 'pessoas'}</Badge>
                  {isManager && <Badge variant="outline">Acesso de administrador</Badge>}
                  {!s.active && <Badge variant="outline">Desativada</Badge>}
                </div>
              </div>
              {!isManager && (
                <p className="text-xs text-muted-foreground">
                  {heads.length ? `Gestão: ${heads.map(h => h.name).join(', ')}` : 'Sem gestor(a) próprio: fica com a gestão geral.'}
                </p>
              )}
              {isManager ? (
                <p className="text-xs text-muted-foreground">Não aparece no cadastro: a função de gestão só é dada pela gestão, em Colaboradores.</p>
              ) : (
                <div className="flex flex-wrap gap-x-5 gap-y-2">
                  <div className="flex items-center gap-2">
                    <Switch id={`signup-${s.sector}`} checked={s.signup} onCheckedChange={v => update(s, { signup: v })} />
                    <Label htmlFor={`signup-${s.sector}`} className="text-xs">Aparece no cadastro</Label>
                  </div>
                  <div className="flex items-center gap-2">
                    <Switch id={`active-${s.sector}`} checked={s.active} onCheckedChange={v => update(s, { active: v })} />
                    <Label htmlFor={`active-${s.sector}`} className="text-xs">Ativa</Label>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-muted-foreground">
        Desativar tira a função do cadastro e das listas de escolha; quem já está nela continua com ela até a gestão trocar.
      </p>
    </div>
  );
}
