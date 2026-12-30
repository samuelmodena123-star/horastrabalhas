import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Employee, MANAGER_SECTOR, SECTOR_LABELS } from '@/hooks/useEmployees';
import type { SectorInfo } from '@/hooks/useSectors';
import { GENERAL_SCOPE, isGeneralScope, scopeLabel, type ManagerScope } from '@/utils/managerScope';
import { Search } from 'lucide-react';

interface Props {
  /** Quem vai ser (ou já é) da gestão; null fecha a janela. */
  person: Employee | null;
  employees: Employee[];
  sectors: SectorInfo[];
  initial: ManagerScope;
  title: string;
  confirmLabel: string;
  onConfirm: (scope: ManagerScope) => void;
  onCancel: () => void;
}

/**
 * Pergunta de quem a pessoa da gestão cuida: o quadro geral, ou equipes inteiras
 * e/ou colaboradores escolhidos um a um. Vale como a "Minha equipe" dela na Administração.
 */
export function ManagerScopeDialog({ person, employees, sectors, initial, title, confirmLabel, onConfirm, onCancel }: Props) {
  const [mode, setMode] = useState<'geral' | 'especifico'>('geral');
  const [chosenSectors, setChosenSectors] = useState<string[]>([]);
  const [chosenUsers, setChosenUsers] = useState<string[]>([]);
  const [search, setSearch] = useState('');

  // Cada vez que abre, começa do que já estava salvo.
  useEffect(() => {
    if (!person) return;
    setMode(isGeneralScope(initial) ? 'geral' : 'especifico');
    setChosenSectors(initial.sectors);
    setChosenUsers(initial.users);
    setSearch('');
  }, [person, initial]);

  const toggle = (list: string[], value: string, on: boolean) => on ? [...new Set([...list, value])] : list.filter(v => v !== value);
  const teams = sectors.filter(s => s.sector !== MANAGER_SECTOR && (s.active || chosenSectors.includes(s.sector)));
  // Pessoas avulsas: quem não é da gestão e ainda não está numa equipe marcada.
  const candidates = employees
    .filter(e => e.user_id !== person?.user_id && e.sector !== MANAGER_SECTOR && e.approvalStatus === 'aprovado')
    .filter(e => !chosenSectors.includes(e.sector))
    .filter(e => e.name.toLowerCase().includes(search.toLowerCase()));
  const scope: ManagerScope = mode === 'geral' ? GENERAL_SCOPE : {
    sectors: chosenSectors,
    // Se a equipe da pessoa foi marcada inteira, ela não precisa ficar como avulsa.
    users: chosenUsers.filter(id => {
      const e = employees.find(x => x.user_id === id);
      return !e || !chosenSectors.includes(e.sector);
    }),
  };
  const emptySpecific = mode === 'especifico' && isGeneralScope(scope);

  return (
    <Dialog open={!!person} onOpenChange={open => !open && onCancel()}>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            De quem {person?.name ?? 'a pessoa'} cuida? A Administração abre filtrada nessa equipe.
            O acesso continua o de administrador: dá para trocar o filtro e ver o resto quando precisar.
          </DialogDescription>
        </DialogHeader>

        <RadioGroup value={mode} onValueChange={v => setMode(v as 'geral' | 'especifico')} className="gap-2">
          <Label htmlFor="scope-geral" className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 font-normal">
            <RadioGroupItem value="geral" id="scope-geral" className="mt-0.5" />
            <span>
              <span className="block text-sm font-medium">Quadro geral</span>
              <span className="block text-xs text-muted-foreground">Todas as equipes e todos os colaboradores.</span>
            </span>
          </Label>
          <Label htmlFor="scope-especifico" className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 font-normal">
            <RadioGroupItem value="especifico" id="scope-especifico" className="mt-0.5" />
            <span>
              <span className="block text-sm font-medium">Equipes ou colaboradores específicos</span>
              <span className="block text-xs text-muted-foreground">Ex.: só analistas; analistas e assistentes; ou algumas pessoas.</span>
            </span>
          </Label>
        </RadioGroup>

        {mode === 'especifico' && (
          <div className="space-y-4">
            <fieldset className="space-y-2">
              <legend className="label-caps mb-1">Equipes inteiras</legend>
              {teams.map(s => {
                const count = employees.filter(e => e.sector === s.sector && e.approvalStatus === 'aprovado').length;
                return (
                  <Label key={s.sector} htmlFor={`team-${s.sector}`} className="flex cursor-pointer items-center gap-2 font-normal">
                    <Checkbox
                      id={`team-${s.sector}`} checked={chosenSectors.includes(s.sector)}
                      onCheckedChange={v => setChosenSectors(list => toggle(list, s.sector, v === true))}
                    />
                    <span className="text-sm">{s.label}</span>
                    <span className="num text-xs text-muted-foreground">{count}</span>
                  </Label>
                );
              })}
            </fieldset>

            <fieldset className="space-y-2">
              <legend className="label-caps mb-1">Colaboradores avulsos</legend>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input placeholder="Buscar pessoa..." value={search} onChange={e => setSearch(e.target.value)} className="pl-9" aria-label="Buscar pessoa" />
              </div>
              <div className="max-h-48 space-y-1.5 overflow-y-auto rounded-md border p-2">
                {candidates.length === 0 && <p className="py-2 text-center text-xs text-muted-foreground">Ninguém fora das equipes marcadas.</p>}
                {candidates.map(e => (
                  <Label key={e.user_id} htmlFor={`user-${e.user_id}`} className="flex cursor-pointer items-center gap-2 font-normal">
                    <Checkbox
                      id={`user-${e.user_id}`} checked={chosenUsers.includes(e.user_id)}
                      onCheckedChange={v => setChosenUsers(list => toggle(list, e.user_id, v === true))}
                    />
                    <span className="text-sm">{e.name}</span>
                    <span className="text-xs text-muted-foreground">{SECTOR_LABELS[e.sector] || e.sector}</span>
                  </Label>
                ))}
              </div>
            </fieldset>
          </div>
        )}

        <p className="rounded-md bg-muted/60 p-2 text-xs">
          <span className="font-medium">Fica assim:</span> {emptySpecific ? 'marque pelo menos uma equipe ou pessoa' : scopeLabel(scope)}
        </p>

        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>Cancelar</Button>
          <Button onClick={() => onConfirm(scope)} disabled={emptySpecific}>{confirmLabel}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
