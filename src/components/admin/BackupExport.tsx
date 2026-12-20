import { useState } from 'react';
import { toast } from 'sonner';
import { HardDriveDownload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { exportBackup } from '@/utils/backup';
import { describeDbError } from '@/utils/dbErrors';

/** Gestão: baixa uma cópia de tudo numa planilha, para guardar fora do Lovable Cloud. */
export function BackupExport() {
  const [busy, setBusy] = useState<string | null>(null);
  const run = async () => {
    setBusy('Preparando…');
    try {
      const { sheets, rows } = await exportBackup(sheet => setBusy(`Lendo ${sheet}…`));
      toast.success(`Cópia baixada: ${sheets} abas, ${rows} linhas`);
    } catch (err) {
      toast.error(describeDbError(err as { code?: string; message?: string }, 'Não foi possível gerar a cópia'));
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="rounded-lg border bg-muted/30 p-4 space-y-3">
      <div className="font-medium flex items-center gap-2"><HardDriveDownload className="h-4 w-4" /> Cópia de segurança</div>
      <p className="text-xs text-muted-foreground">
        Baixa todos os dados do app (pontos, escalas, avisos, pedidos, configurações) numa planilha Excel, uma aba por assunto.
        Guarde num lugar seguro: ela tem dados de todos os colaboradores. Anexos não entram.
      </p>
      <Button onClick={() => void run()} disabled={!!busy}>{busy ?? 'Baixar cópia de segurança'}</Button>
    </div>
  );
}
