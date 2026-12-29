import { useState } from 'react';
import { Cake } from 'lucide-react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useBirthday } from '@/hooks/useBirthdays';
import { useAuth } from '@/hooks/useAuth';
import { isValidBirthDate } from '@/utils/birthdays';
import { getPunchToday } from '@/utils/punchRules';
import { describeDbError } from '@/utils/dbErrors';

/**
 * Para quem já tinha conta antes dos aniversários (0031): pede a data de nascimento uma vez.
 * "Lembrar depois" fecha só até a próxima vez que a pessoa abrir o app (fica guardado na sessão).
 */
export function BirthdayPrompt() {
  const { user, isAdmin, profile } = useAuth();
  const { birthday, available, loaded, save } = useBirthday();
  const postponeKey = `ponto:aniversario-depois:${user?.id ?? ''}`;
  const [postponed, setPostponed] = useState(() => sessionStorage.getItem(postponeKey) === '1');
  const [value, setValue] = useState('');
  const [share, setShare] = useState(true);
  const today = getPunchToday();

  // Só para quem já está liberado (cadastro aprovado e ativo): antes disso o banco nem deixa gravar.
  const approved = isAdmin || (profile?.approval_status === 'aprovado' && profile?.active !== false);
  const open = !!user && approved && available && loaded && !birthday && !postponed;
  const later = () => { sessionStorage.setItem(postponeKey, '1'); setPostponed(true); };
  const submit = () => {
    if (!isValidBirthDate(value, today)) return toast.error('Confira a data de nascimento.');
    save.mutate({ birthDate: value, share }, {
      onSuccess: () => toast.success('Data salva. Obrigado!'),
      onError: e => toast.error(describeDbError(e as { code?: string; message?: string })),
    });
  };

  return (
    <Dialog open={open} onOpenChange={o => !o && later()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Cake className="h-5 w-5 text-primary" />Quando é o seu aniversário?</DialogTitle>
          <DialogDescription>
            O app passa a lembrar a equipe e a gestão do seu dia. Os colegas veem só o dia e o mês; o ano fica só com você e a gestão.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="my-birth-date">Data de nascimento</Label>
            <Input id="my-birth-date" type="date" min="1900-01-01" max={today} value={value} onChange={e => setValue(e.target.value)} />
          </div>
          <label className="flex items-center justify-between gap-3 text-sm">
            Avisar a equipe no meu aniversário
            <Switch checked={share} onCheckedChange={setShare} />
          </label>
        </div>
        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="ghost" onClick={later}>Lembrar depois</Button>
          <Button onClick={submit} disabled={save.isPending || !value}>Salvar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
