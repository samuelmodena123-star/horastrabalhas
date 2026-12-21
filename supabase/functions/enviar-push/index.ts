// Notificações no celular (web push).
//
// Como funciona: cada aparelho que liga as notificações guarda uma "inscrição" na tabela
// push_subscriptions. Para mandar uma notificação, o servidor assina a mensagem com um par
// de chaves (VAPID) e entrega ao serviço de push do navegador (Google, Apple, Mozilla).
// As chaves são criadas aqui mesmo no primeiro uso e guardadas em push_keys, que só o
// servidor lê. Assim não é preciso configurar segredo nenhum no Lovable Cloud.
//
// Ações:
//   key             qualquer pessoa aprovada: devolve a chave pública (o app precisa dela para se inscrever).
//   send            só a gestão: manda título e texto para uma lista de pessoas ou para um público (todos/setor/pessoa).
//   notify_request  quem fez um pedido de folga/troca: avisa a gestão e o colega da troca (texto fixo).
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const clip = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Método não permitido.' }, 405);

  // Quem está chamando: conferido com o login da própria pessoa.
  const userClient = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data: { user } } = await userClient.auth.getUser();
  if (!user) return json({ error: 'Faça login novamente.' }, 401);

  // A partir daqui, o servidor lê o que precisa com a chave de serviço.
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: me } = await admin.from('profiles').select('name, approval_status, active').eq('user_id', user.id).maybeSingle();
  const { data: roles } = await admin.from('user_roles').select('role').eq('user_id', user.id);
  const isAdmin = (roles ?? []).some(r => r.role === 'admin');
  // O papel de administrador não mantém acesso depois que a conta é desativada ou perde a aprovação.
  if (me?.approval_status !== 'aprovado' || !me?.active) return json({ error: 'Cadastro não aprovado.' }, 403);

  const body = await req.json().catch(() => ({}));

  // Chaves VAPID: cria uma vez e reaproveita.
  let { data: keys } = await admin.from('push_keys').select('public_key, private_key').eq('id', 1).maybeSingle();
  if (!keys) {
    const created = webpush.generateVAPIDKeys();
    await admin.from('push_keys').upsert({ id: 1, public_key: created.publicKey, private_key: created.privateKey }, { onConflict: 'id', ignoreDuplicates: true });
    // Lê de novo: se duas chamadas criarem ao mesmo tempo, vale a que foi gravada primeiro.
    ({ data: keys } = await admin.from('push_keys').select('public_key, private_key').eq('id', 1).maybeSingle());
  }
  if (!keys) return json({ error: 'Não foi possível preparar as notificações.' }, 500);
  if (body.action === 'key') return json({ publicKey: keys.public_key });

  let recipients: string[] = [];
  let title = '';
  let text = '';
  let url = '/';

  if (body.action === 'send') {
    if (!isAdmin) return json({ error: 'Apenas a gestão envia notificações.' }, 403);
    title = clip(body.title, 80);
    text = clip(body.body, 200);
    url = typeof body.url === 'string' && body.url.startsWith('/') ? body.url.slice(0, 100) : '/';
    if (!title) return json({ error: 'Falta o título.' }, 400);
    let q = admin.from('profiles').select('user_id').eq('approval_status', 'aprovado').eq('active', true);
    if (Array.isArray(body.userIds)) q = q.in('user_id', body.userIds.filter((v: unknown) => typeof v === 'string').slice(0, 200));
    else if (body.audience === 'setor' && typeof body.sector === 'string') q = q.eq('sector', body.sector);
    else if (body.audience === 'pessoa' && typeof body.targetUser === 'string') q = q.eq('user_id', body.targetUser);
    else if (body.audience !== 'todos') return json({ error: 'Para quem?' }, 400);
    const { data } = await q;
    recipients = (data ?? []).map(p => p.user_id);
  } else if (body.action === 'notify_request') {
    // Texto fixo: o colaborador não escolhe o que a notificação diz.
    const { data: request } = await admin.from('schedule_requests').select('user_id, kind, swap_with, status').eq('id', body.requestId).maybeSingle();
    if (!request || request.user_id !== user.id || request.status !== 'pendente') return json({ error: 'Pedido não encontrado.' }, 404);
    const { data: admins } = await admin.from('user_roles').select('user_id').eq('role', 'admin');
    recipients = [...(admins ?? []).map(a => a.user_id), ...(request.swap_with ? [request.swap_with] : [])];
    title = request.kind === 'folga' ? 'Novo pedido de folga' : 'Novo pedido de troca';
    text = `${me?.name ?? 'Um colaborador'} fez um pedido. Veja em Administração → Escalas.`;
  } else {
    return json({ error: 'Ação desconhecida.' }, 400);
  }

  recipients = [...new Set(recipients)].filter(id => id !== user.id);
  if (recipients.length === 0) return json({ sent: 0 });
  const { data: subs } = await admin.from('push_subscriptions').select('id, endpoint, p256dh, auth').in('user_id', recipients);

  webpush.setVapidDetails('https://horastrabalhas.lovable.app', keys.public_key, keys.private_key);
  const payload = JSON.stringify({ title, body: text, url });
  let sent = 0;
  const gone: string[] = [];
  await Promise.all((subs ?? []).map(async s => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 60 * 60 * 24 });
      sent++;
    } catch (err) {
      // 404/410: o aparelho desligou as notificações ou desinstalou o app. A inscrição sai da lista.
      const status = (err as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) gone.push(s.id);
      else console.error('Falha ao enviar push', status);
    }
  }));
  if (gone.length) await admin.from('push_subscriptions').delete().in('id', gone);
  return json({ sent });
});
