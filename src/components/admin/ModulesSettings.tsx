import { useState } from 'react';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { usePayrollSettings, AppModules } from '@/hooks/usePayrollSettings';
import { describeDbError } from '@/utils/dbErrors';
import { toast } from 'sonner';
import { ToggleRight } from 'lucide-react';

/**
 * Liga e desliga partes do app que nem todo setor usa. Desligar só esconde as abas:
 * os dados continuam guardados e voltam a aparecer quando o módulo é religado.
 */
export function ModulesSettings() {
  const { modules, modulesAvailable, saveModules } = usePayrollSettings();
  const [saving, setSaving] = useState(false);

  const toggle = async (key: keyof AppModules, value: boolean) => {
    setSaving(true);
    try {
      await saveModules({ ...modules, [key]: value });
      toast.success(value ? 'Módulo ligado' : 'Módulo desligado');
    } catch (err) {
      toast.error(describeDbError(err as { code?: string; message?: string }, 'Não foi possível salvar'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-lg border bg-muted/30 p-4 space-y-3">
      <div className="font-medium flex items-center gap-2"><ToggleRight className="h-4 w-4" /> Módulos do app</div>
      {!modulesAvailable ? (
        <p className="text-xs text-muted-foreground">Disponível depois que a migração 0025 for aplicada no banco (veja “Status do banco”).</p>
      ) : (
        <>
          <p className="text-xs text-muted-foreground">Desligar esconde a aba para todos. Nada é apagado: ao religar, tudo volta como estava.</p>
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor="module-ranking">Ranking e notas</Label>
            <Switch id="module-ranking" checked={modules.ranking} disabled={saving} onCheckedChange={v => void toggle('ranking', v)} />
          </div>
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor="module-tasks">Tarefas e premiações</Label>
            <Switch id="module-tasks" checked={modules.tasks} disabled={saving} onCheckedChange={v => void toggle('tasks', v)} />
          </div>
        </>
      )}
    </div>
  );
}
