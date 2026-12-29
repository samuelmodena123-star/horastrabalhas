import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useBirthday } from '@/hooks/useBirthdays';
import { isValidBirthDate } from '@/utils/birthdays';
import { getPunchToday } from '@/utils/punchRules';
import { describeDbError } from '@/utils/dbErrors';

/** Na edição do colaborador: a gestão preenche ou corrige a data de nascimento. Salva à parte. */
export function BirthdayAdminField({ userId }: { userId: string }) {
  const { birthday, available, loaded, save } = useBirthday(userId);
  const [value, setValue] = useState('');
  const [share, setShare] = useState(true);
  useEffect(() => {
    setValue(birthday?.birth_date ?? '');
    setShare(birthday?.share_with_team ?? true);
  }, [birthday]);
  if (!available || !loaded) return null;

  const today = getPunchToday();
  const changed = value !== (birthday?.birth_date ?? '') || share !== (birthday?.share_with_team ?? true);
  const submit = () => {
    if (!isValidBirthDate(value, today)) return toast.error('Confira a data de nascimento.');
    save.mutate({ birthDate: value, share }, {
      onSuccess: () => toast.success('Data de nascimento salva.'),
      onError: e => toast.error(describeDbError(e as { code?: string; message?: string })),
    });
  };

  return (
    <div className="space-y-2 rounded-lg border p-3">
      <Label htmlFor={`birth-${userId}`}>Data de nascimento</Label>
      <div className="flex gap-2">
        <Input id={`birth-${userId}`} type="date" min="1900-01-01" max={today} value={value} onChange={e => setValue(e.target.value)} />
        <Button type="button" variant="outline" onClick={submit} disabled={!changed || !value || save.isPending}>Salvar</Button>
      </div>
      {!birthday && <p className="text-xs text-warning">Ainda não informada.</p>}
      <label className="flex items-center justify-between gap-3 text-sm">
        Avisar a equipe no aniversário
        <Switch checked={share} onCheckedChange={setShare} />
      </label>
    </div>
  );
}
