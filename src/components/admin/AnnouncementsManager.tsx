import { useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Megaphone, Pin, PinOff, Trash2 } from 'lucide-react';
import { Employee, SECTOR_LABELS } from '@/hooks/useEmployees';
import {
  useAnnouncements,
  ANNOUNCEMENT_LABELS,
  ANNOUNCEMENT_COLORS,
  AnnouncementType,
  AnnouncementAudience,
} from '@/hooks/useAnnouncements';
import { formatShortDate, getTodayDate } from '@/utils/timeUtils';
import { toast } from 'sonner';

interface Props {
  employees: Employee[];
}

export function AnnouncementsManager({ employees }: Props) {
  const { announcements, create, remove, togglePin } = useAnnouncements(true);

  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [type, setType] = useState<AnnouncementType>('aviso');
  const [audience, setAudience] = useState<AnnouncementAudience>('todos');
  const [targetSector, setTargetSector] = useState('assistente_administrativo');
  const [targetUser, setTargetUser] = useState('');
  const [pinned, setPinned] = useState(false);
  const [startsAt, setStartsAt] = useState(getTodayDate());
  const [expiresAt, setExpiresAt] = useState('');
  const [saving, setSaving] = useState(false);

  const handleCreate = async () => {
    if (!title.trim() || !message.trim()) {
      toast.error('Preencha título e mensagem');
      return;
    }
    if (audience === 'pessoa' && !targetUser) {
      toast.error('Selecione o colaborador');
      return;
    }
    setSaving(true);
    const ok = await create({
      title: title.trim(),
      message: message.trim(),
      type,
      pinned,
      audience,
      target_sector: audience === 'setor' ? targetSector : null,
      target_user: audience === 'pessoa' ? targetUser : null,
      starts_at: startsAt,
      expires_at: expiresAt || null,
    });
    setSaving(false);
    if (ok) {
      setTitle('');
      setMessage('');
      setPinned(false);
      setExpiresAt('');
    }
  };

  const nameOf = (id: string | null) => employees.find(e => e.user_id === id)?.name || 'Colaborador';

  return (
    <div className="space-y-6">
      <Card className="border-primary/20">
        <CardContent className="pt-6 space-y-4">
          <div className="flex items-center gap-2 text-sm font-medium">
            <Megaphone className="h-4 w-4 text-primary" /> Nova mensagem
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Título</Label>
              <Input value={title} onChange={e => setTitle(e.target.value)} placeholder="Ex: Feriado na sexta-feira" maxLength={120} />
            </div>
            <div className="space-y-2">
              <Label>Tipo</Label>
              <Select value={type} onValueChange={v => setType(v as AnnouncementType)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(ANNOUNCEMENT_LABELS).map(([k, v]) => (
                    <SelectItem key={k} value={k}>{v}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label>Mensagem</Label>
            <Textarea value={message} onChange={e => setMessage(e.target.value)} rows={3} placeholder="Escreva a mensagem que todos verão no painel" maxLength={1000} />
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label>Para quem</Label>
              <Select value={audience} onValueChange={v => setAudience(v as AnnouncementAudience)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos</SelectItem>
                  <SelectItem value="setor">Um setor</SelectItem>
                  <SelectItem value="pessoa">Uma pessoa</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {audience === 'setor' && (
              <div className="space-y-2">
                <Label>Setor</Label>
                <Select value={targetSector} onValueChange={setTargetSector}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(SECTOR_LABELS).map(([k, v]) => (
                      <SelectItem key={k} value={k}>{v}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {audience === 'pessoa' && (
              <div className="space-y-2">
                <Label>Colaborador</Label>
                <Select value={targetUser} onValueChange={setTargetUser}>
                  <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                  <SelectContent>
                    {employees.map(e => (
                      <SelectItem key={e.user_id} value={e.user_id}>{e.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-2">
              <Label>Publicar em</Label>
              <Input type="date" value={startsAt} onChange={e => setStartsAt(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Expira em (opcional)</Label>
              <Input type="date" value={expiresAt} onChange={e => setExpiresAt(e.target.value)} />
            </div>
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Switch checked={pinned} onCheckedChange={setPinned} id="pinned" />
              <Label htmlFor="pinned" className="text-sm font-normal">Fixar no topo</Label>
            </div>
            <Button onClick={handleCreate} disabled={saving}>
              {saving ? 'Publicando...' : 'Publicar mensagem'}
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="space-y-3">
        {announcements.length === 0 && (
          <p className="text-sm text-muted-foreground text-center py-6">Nenhuma mensagem publicada ainda.</p>
        )}
        {announcements.map(a => (
          <Card key={a.id} className="border-border/60">
            <CardContent className="pt-4 pb-4">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{a.title}</span>
                    <Badge variant="outline" className={`text-xs ${ANNOUNCEMENT_COLORS[a.type]}`}>
                      {ANNOUNCEMENT_LABELS[a.type]}
                    </Badge>
                    {a.pinned && <Badge variant="secondary" className="text-xs">Fixado</Badge>}
                  </div>
                  <p className="text-sm text-muted-foreground whitespace-pre-line">{a.message}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatShortDate(a.starts_at)}
                    {a.expires_at ? ` até ${formatShortDate(a.expires_at)}` : ''}
                    {' · '}
                    {a.audience === 'todos'
                      ? 'Todos'
                      : a.audience === 'setor'
                        ? SECTOR_LABELS[a.target_sector || ''] || 'Setor'
                        : nameOf(a.target_user)}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <Button variant="ghost" size="icon" onClick={() => togglePin(a.id, !a.pinned)} title={a.pinned ? 'Desafixar' : 'Fixar'}>
                    {a.pinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => remove(a.id)} title="Excluir">
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
