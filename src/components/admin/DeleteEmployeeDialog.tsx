import { useState } from 'react';
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import { describeDbError } from '@/utils/dbErrors';
import type { Employee } from '@/hooks/useEmployees';
import { toast } from 'sonner';

interface Props {
  employee: Employee | null;
  onClose: () => void;
  onDeleted: () => void;
}

/**
 * Confirmação para apagar um colaborador de vez.
 * Pede o nome digitado para evitar clique por engano, porque não há como desfazer.
 */
export function DeleteEmployeeDialog({ employee, onClose, onDeleted }: Props) {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const matches = !!employee && typed.trim().toLowerCase() === employee.name.trim().toLowerCase();

  const close = () => { setTyped(''); onClose(); };

  const confirm = async () => {
    if (!employee || !matches) return;
    setBusy(true);
    // O banco apaga tudo numa transação e devolve os arquivos de atestado para limpar no Storage.
    const { data, error } = await supabase.rpc('admin_delete_employee', { p_user_id: employee.user_id });
    if (error) {
      setBusy(false);
      return toast.error(describeDbError(error));
    }
    const result = Array.isArray(data) ? data[0] : data;
    const files: string[] = result?.arquivos ?? [];
    if (files.length) {
      const { error: storageError } = await supabase.storage.from('atestados').remove(files);
      if (storageError) toast.warning('Colaborador apagado, mas alguns arquivos de atestado não puderam ser removidos.');
    }
    if (result && result.login_removido === false) {
      toast.warning(`${employee.name} foi apagado do app. O login ficou sem acesso a nada; para removê-lo também, apague o usuário no painel de autenticação do Lovable Cloud.`);
    } else {
      toast.success(`${employee.name} foi apagado`);
    }
    setBusy(false);
    setTyped('');
    onDeleted();
  };

  return (
    <AlertDialog open={!!employee} onOpenChange={open => !open && close()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Apagar {employee?.name}?</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-2 text-sm">
              <p>
                Isso apaga <strong>de vez</strong> o login e todos os dados da pessoa: registros de ponto,
                atestados (e arquivos antigos, se houver), tarefas, premiações e escalas. Não dá para desfazer.
              </p>
              <p>
                Registros de ponto costumam ter que ser guardados por anos. Se a pessoa só saiu da empresa,
                prefira <strong>Desativar</strong>, que bloqueia o acesso e mantém o histórico, ou exporte o espelho antes.
              </p>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="confirm-delete" className="text-xs">Digite o nome <strong>{employee?.name}</strong> para confirmar</Label>
          <Input id="confirm-delete" value={typed} onChange={e => setTyped(e.target.value)} autoComplete="off" />
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Cancelar</AlertDialogCancel>
          <Button variant="destructive" disabled={!matches || busy} onClick={confirm}>
            {busy ? 'Apagando...' : 'Apagar de vez'}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
