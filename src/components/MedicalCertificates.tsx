import { useCallback, useEffect, useState } from 'react';
import { HelpTip } from '@/components/HelpTip';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Employee } from '@/hooks/useEmployees';
import { getTodayDate } from '@/utils/timeUtils';
import { fmtDateBR } from '@/utils/mirrorUtils';
import { toast } from 'sonner';
import { Send, Eye, Check, X, Trash2 } from 'lucide-react';
import { describeDbError } from '@/utils/dbErrors';

interface Cert {
  id: string; user_id: string; start_date: string; end_date: string;
  /** Só em atestados antigos: o app não guarda mais o arquivo (dado de saúde fica com o RH). */
  file_path: string | null; note: string | null; status: string; created_at: string;
}

const STATUS: Record<string, { label: string; cls: string }> = {
  pendente: { label: 'Aguardando a gestão', cls: 'bg-warning/15 text-warning border-warning/30' },
  aprovado: { label: 'Aprovado', cls: 'bg-success/15 text-success border-success/30' },
  rejeitado: { label: 'Recusado', cls: 'bg-destructive/15 text-destructive border-destructive/30' },
};

function daysBetween(a: string, b: string): string[] {
  const out: string[] = [];
  const c = new Date(a + 'T00:00:00'); const e = new Date(b + 'T00:00:00');
  while (c <= e && out.length < 60) {
    out.push(`${c.getFullYear()}-${String(c.getMonth() + 1).padStart(2, '0')}-${String(c.getDate()).padStart(2, '0')}`);
    c.setDate(c.getDate() + 1);
  }
  return out;
}

interface Props {
  /** Modo administrador: vê todos, aprova e lança para qualquer colaborador. */
  admin?: boolean;
  employees?: Employee[];
  onApproved?: () => void;
  embedded?: boolean;
}

export function MedicalCertificates({ admin, employees = [], onApproved, embedded }: Props) {
  const { user } = useAuth();
  const [list, setList] = useState<Cert[]>([]);
  // Erro ao carregar fica na tela: lista vazia sem aviso parece "nenhum atestado".
  const [loadError, setLoadError] = useState<string | null>(null);
  const [form, setForm] = useState({ user_id: '', start: getTodayDate(), end: getTodayDate(), note: '' });
  const [busy, setBusy] = useState(false);
  const names = new Map(employees.map(e => [e.user_id, e.name]));

  const load = useCallback(async () => {
    if (!user) return;
    let q = supabase.from('medical_certificates').select('*').order('created_at', { ascending: false });
    if (!admin) q = q.eq('user_id', user.id);
    const { data, error } = await q;
    setLoadError(error ? `Não foi possível carregar os atestados. ${describeDbError(error)}` : null);
    setList((data || []) as Cert[]);
  }, [user, admin]);
  useEffect(() => { load(); }, [load]);

  const send = async () => {
    const target = admin ? form.user_id : user?.id;
    if (!target) return toast.error('Escolha o colaborador');
    if (form.end < form.start) return toast.error('A data final deve ser depois da inicial');
    setBusy(true);
    // Sem arquivo: o documento fica com o RH. Aqui só as datas, para o ponto não contar falta.
    const { data, error } = await supabase.from('medical_certificates').insert({
      user_id: target, start_date: form.start, end_date: form.end, file_path: null,
      note: form.note || null, created_by: user?.id,
    }).select().single();
    setBusy(false);
    if (error) return toast.error('Não foi possível registrar o atestado');
    toast.success(admin ? 'Atestado lançado' : 'Atestado avisado. Aguarde a aprovação da gestão.');
    setForm({ ...form, note: '' });
    if (admin && data) await approve(data as Cert);
    load();
  };

  const view = async (c: Cert) => {
    if (!c.file_path) return;
    // Abre a aba no gesto da pessoa e baixa com o login: não sobra um link assinado reutilizável.
    const popup = window.open('about:blank', '_blank');
    if (popup) popup.opener = null;
    const { data: blob, error } = await supabase.storage.from('atestados').download(c.file_path);
    if (error || !blob) {
      popup?.close();
      return toast.error('Não foi possível abrir o arquivo');
    }
    const url = URL.createObjectURL(blob);
    if (popup) {
      popup.location.href = url;
    } else {
      const link = document.createElement('a');
      link.href = url;
      link.download = c.file_path.split('/').pop() || 'atestado';
      link.click();
      toast.info('O navegador bloqueou a nova aba; o arquivo foi baixado.');
    }
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };

  const approve = async (c: Cert) => {
    const days = daysBetween(c.start_date, c.end_date).filter(d => new Date(d + 'T00:00:00').getDay() !== 0);
    const { data: existing } = await supabase.from('time_records').select('id, date')
      .eq('user_id', c.user_id).gte('date', c.start_date).lte('date', c.end_date);
    const byDate = new Map((existing || []).map(r => [r.date, r.id]));
    const note = `Atestado médico${c.note ? `: ${c.note}` : ''}`;
    for (const d of days) {
      const values = { day_type: 'medical', entry1: null, exit1: null, entry2: null, exit2: null, total_minutes: 0, justification: note };
      const id = byDate.get(d);
      const res = id
        ? await supabase.from('time_records').update(values).eq('id', id)
        : await supabase.from('time_records').insert({ ...values, user_id: c.user_id, date: d });
      if (res.error) return toast.error(`Erro ao lançar o dia ${fmtDateBR(d)}`);
    }
    await supabase.from('medical_certificates').update({ status: 'aprovado', reviewed_by: user?.id, reviewed_at: new Date().toISOString() }).eq('id', c.id);
    toast.success(`${days.length} dia(s) lançados como atestado`);
    load();
    onApproved?.();
  };

  const reject = async (c: Cert) => {
    await supabase.from('medical_certificates').update({ status: 'rejeitado', reviewed_by: user?.id, reviewed_at: new Date().toISOString() }).eq('id', c.id);
    load();
  };

  const remove = async (c: Cert) => {
    const msg = c.status === 'aprovado'
      ? 'Remover este atestado? Os dias lançados como atestado também serão apagados do ponto.'
      : 'Remover este atestado?';
    if (!window.confirm(msg)) return;
    if (c.status === 'aprovado') {
      const { error: recErr } = await supabase.from('time_records').delete()
        .eq('user_id', c.user_id).eq('day_type', 'medical')
        .gte('date', c.start_date).lte('date', c.end_date);
      if (recErr) return toast.error('Não foi possível apagar os dias do ponto');
    }
    const { error } = await supabase.from('medical_certificates').delete().eq('id', c.id);
    if (error) return toast.error('Não foi possível remover o atestado');
    if (c.file_path) await supabase.storage.from('atestados').remove([c.file_path]);
    toast.success('Atestado removido');
    load();
    onApproved?.();
  };

  // Arquivos de atestado enviados antes da mudança: a gestão apaga de uma vez (LGPD).
  const legacy = list.filter(c => c.file_path);
  const purgeFiles = async () => {
    if (!window.confirm(`Apagar ${legacy.length} arquivo(s) de atestado guardados no app? As datas dos atestados continuam.`)) return;
    const paths = legacy.map(c => c.file_path!);
    const { error } = await supabase.storage.from('atestados').remove(paths);
    if (error) return toast.error('Não foi possível apagar os arquivos');
    const { error: updateError } = await supabase.from('medical_certificates').update({ file_path: null }).in('id', legacy.map(c => c.id));
    if (updateError) return toast.error('Arquivos apagados, mas não foi possível atualizar a lista');
    toast.success('Arquivos de atestado apagados');
    load();
  };

  const Container = embedded ? 'section' : Card;
  return (
    <Container className={embedded ? 'space-y-4' : 'shadow-card'}>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-lg">
          {admin ? 'Atestados dos colaboradores' : 'Meus atestados'}
          <HelpTip>
            {admin
              ? 'O app não guarda mais o documento do atestado: ele fica com o RH. Aqui só as datas, para o ponto não contar falta.'
              : 'Avise as datas do atestado. O documento você entrega ao RH, como de costume; a gestão aprova aqui e os dias deixam de contar como falta.'}
          </HelpTip>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {loadError && <p className="text-sm text-destructive">{loadError}</p>}
        {admin && legacy.length > 0 && (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm flex-wrap">
            <span>{legacy.length} atestado(s) antigo(s) ainda têm arquivo guardado no app.</span>
            <Button size="sm" variant="outline" className="gap-1" onClick={() => void purgeFiles()}><Trash2 className="h-4 w-4" />Apagar arquivos antigos</Button>
          </div>
        )}
        <div className="rounded-lg border bg-muted/30 p-3 space-y-3">
          <div className="grid sm:grid-cols-2 gap-3">
            {admin && (
              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-xs">Colaborador</Label>
                <Select value={form.user_id} onValueChange={v => setForm({ ...form, user_id: v })}>
                  <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                  <SelectContent>{employees.map(e => <SelectItem key={e.user_id} value={e.user_id}>{e.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            )}
            <div className="space-y-1.5"><Label className="text-xs">De</Label>
              <Input type="date" value={form.start} onChange={e => setForm({ ...form, start: e.target.value, end: form.end < e.target.value ? e.target.value : form.end })} /></div>
            <div className="space-y-1.5"><Label className="text-xs">Até</Label>
              <Input type="date" value={form.end} onChange={e => setForm({ ...form, end: e.target.value })} /></div>
            <div className="space-y-1.5 sm:col-span-2"><Label className="text-xs">Observação</Label>
              <Input value={form.note} onChange={e => setForm({ ...form, note: e.target.value })} placeholder="Opcional" /></div>
          </div>
          <div className="flex justify-end">
            <Button onClick={send} disabled={busy} className="gap-1.5"><Send className="h-4 w-4" /> {admin ? 'Lançar atestado' : 'Avisar atestado'}</Button>
          </div>
        </div>

        <div className="space-y-2">
          {list.length === 0 && <p className="text-center text-sm text-muted-foreground py-4">Nenhum atestado avisado.</p>}
          {list.map(c => (
            <div key={c.id} className="flex items-center justify-between gap-3 rounded-lg border bg-card p-3 flex-wrap">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  {admin && <span className="font-medium">{names.get(c.user_id) || 'Colaborador'}</span>}
                  <span className="text-sm">{fmtDateBR(c.start_date)}{c.end_date !== c.start_date && ` a ${fmtDateBR(c.end_date)}`}</span>
                  <Badge variant="outline" className={`text-xs ${STATUS[c.status]?.cls || ''}`}>{STATUS[c.status]?.label || c.status}</Badge>
                </div>
                {c.note && <p className="text-xs text-muted-foreground">{c.note}</p>}
              </div>
              <div className="flex items-center gap-1">
                {admin && c.file_path && <Button variant="ghost" size="sm" className="gap-1" onClick={() => view(c)}><Eye className="h-4 w-4" /> Ver arquivo</Button>}
                {admin && c.status === 'pendente' && (
                  <>
                    <Button size="sm" className="gap-1" onClick={() => approve(c)}><Check className="h-4 w-4" /> Aprovar</Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => reject(c)} title="Recusar"><X className="h-4 w-4 text-destructive" /></Button>
                  </>
                )}
                {admin && (
                  <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => remove(c)} title="Remover atestado" aria-label="Remover atestado">
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Container>
  );
}
