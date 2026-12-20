import { useRef, useState } from 'react';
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
  type Announcement,
  AnnouncementAudience,
} from '@/hooks/useAnnouncements';
import { formatShortDate, getTodayDate } from '@/utils/timeUtils';
import { AnnouncementAttachment } from '@/components/AnnouncementAttachment';
import { validateAnnouncementFile } from '@/lib/announcementAttachments';
import { toast } from 'sonner';
import { sendPush, type PushTarget } from '@/utils/push';
import { useAnnouncementReads } from '@/hooks/useAnnouncementReads';

interface Props {
  employees: Employee[];
}

export function AnnouncementsManager({ employees }: Props) {
  const { announcements, loading, error, reload, create, remove, togglePin } = useAnnouncements(true);

  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [type, setType] = useState<AnnouncementType>('aviso');
  const [audience, setAudience] = useState<AnnouncementAudience>('todos');
  const [targetSector, setTargetSector] = useState('assistente_administrativo');
  const [targetUser, setTargetUser] = useState('');
  const [pinned, setPinned] = useState(false);
  const [startsAt, setStartsAt] = useState(getTodayDate());
  const [expiresAt, setExpiresAt] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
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
    if (!startsAt || (expiresAt && expiresAt < startsAt)) {
      toast.error('A expiração deve ser igual ou posterior à publicação.');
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
    }, file);
    setSaving(false);
    // Aviso que já está valendo hoje também vai para o celular de quem tem as notificações ligadas.
    if (ok && startsAt <= getTodayDate()) {
      const target: PushTarget = audience === 'pessoa' ? { audience: 'pessoa', targetUser }
        : audience === 'setor' ? { audience: 'setor', sector: targetSector } : { audience: 'todos' };
      sendPush(target, title.trim(), message.trim().slice(0, 180), '/?aba=register');
    }
    if (ok) {
      setTitle('');
      setMessage('');
      setPinned(false);
      setExpiresAt('');
      setFile(null);
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  const nameOf = (id: string | null) => employees.find(e => e.user_id === id)?.name || 'Colaborador';
  const { available: readsAvailable, reads } = useAnnouncementReads();
  /** Quem deveria ler: os ativos e aprovados do público do aviso. */
  const recipientsOf = (a: Announcement) => employees.filter(e => e.active && e.approvalStatus === 'aprovado' && (
    a.audience === 'todos' || (a.audience === 'setor' && e.sector === a.target_sector) || (a.audience === 'pessoa' && e.user_id === a.target_user)));

  return (
    <div className="space-y-6">
      <Card className="border-primary/20">
        <CardContent className="pt-6 space-y-4">
          <div className="flex items-center gap-2 text-sm font-medium">
            <Megaphone className="h-4 w-4 text-primary" /> Nova mensagem
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="announcement-title">Título</Label>
              <Input id="announcement-title" value={title} onChange={e => setTitle(e.target.value)} placeholder="Ex: Feriado na sexta-feira" maxLength={120} />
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
            <Label htmlFor="announcement-message">Mensagem</Label>
            <Textarea id="announcement-message" value={message} onChange={e => setMessage(e.target.value)} rows={3} placeholder="Escreva a mensagem que todos verão no painel" maxLength={1000} />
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

          <div className="space-y-2 rounded-lg border border-dashed p-4">
            <Label htmlFor="announcement-file">Anexo (PNG, JPG, JPEG ou PDF)</Label>
            <Input id="announcement-file" ref={fileInput} type="file" accept="image/png,image/jpeg,application/pdf,.png,.jpg,.jpeg,.pdf" disabled={saving} onChange={e => {
              const selected = e.target.files?.[0];
              if (!selected) { setFile(null); return; }
              const invalid = validateAnnouncementFile(selected);
              if (invalid) { toast.error(invalid); e.target.value = ''; setFile(null); return; }
              setFile(selected);
            }} />
            <p className="text-xs text-muted-foreground">Um anexo por aviso, até 10 MB. Visível somente para os destinatários da mensagem.</p>
            {file && <Button variant="ghost" size="sm" disabled={saving} onClick={() => { setFile(null); if (fileInput.current) fileInput.current.value = ''; }}>Remover anexo selecionado</Button>}
          </div>

          <div className="flex flex-wrap gap-3 items-center justify-between">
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
        {loading && <p className="text-sm text-muted-foreground">Carregando avisos...</p>}
        {error && <p className="text-sm text-destructive">Não foi possível carregar os avisos. <Button variant="link" onClick={() => reload()}>Tentar novamente</Button></p>}
        {!loading && !error && announcements.length === 0 && (
          <p className="text-sm text-muted-foreground text-center py-6">Nenhuma mensagem publicada ainda.</p>
        )}
        {announcements.map(a => (
          <Card key={a.id} className="border-border/60">
            <CardContent className="pt-4 pb-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{a.title}</span>
                    <Badge variant="outline" className={`text-xs ${ANNOUNCEMENT_COLORS[a.type]}`}>
                      {ANNOUNCEMENT_LABELS[a.type]}
                    </Badge>
                    {a.pinned && <Badge variant="secondary" className="text-xs">Fixado</Badge>}
                  </div>
                  <p className="text-sm text-muted-foreground whitespace-pre-line">{a.message}</p>
                  <AnnouncementAttachment announcement={a} />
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
                  {readsAvailable && <ReadStatus readers={reads.filter(r => r.announcementId === a.id).map(r => r.userId)} recipients={recipientsOf(a)} />}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <Button variant="ghost" size="icon" onClick={() => togglePin(a.id, !a.pinned)} aria-label={a.pinned ? 'Desafixar' : 'Fixar'} title={a.pinned ? 'Desafixar' : 'Fixar'}>
                    {a.pinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => remove(a.id)} aria-label="Excluir aviso" title="Excluir">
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

/** "Lido por 3 de 5", com quem ainda não leu ao tocar. */
function ReadStatus({ readers, recipients }: { readers: string[]; recipients: Employee[] }) {
  const read = recipients.filter(e => readers.includes(e.user_id));
  const missing = recipients.filter(e => !readers.includes(e.user_id));
  if (recipients.length === 0) return null;
  return (
    <details className="text-xs">
      <summary className="cursor-pointer text-muted-foreground">
        Lido por <strong className={missing.length === 0 ? 'text-success' : 'text-foreground'}>{read.length} de {recipients.length}</strong>
      </summary>
      <div className="mt-1 space-y-0.5 pl-3">
        {read.length > 0 && <p><span className="text-success">Leram:</span> {read.map(e => e.name).join(', ')}</p>}
        {missing.length > 0 && <p><span className="text-warning">Ainda não leram:</span> {missing.map(e => e.name).join(', ')}</p>}
      </div>
    </details>
  );
}
