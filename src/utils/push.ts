import { supabase } from '@/integrations/supabase/client';

/**
 * Notificações no celular (web push). O aparelho se inscreve no serviço de push do navegador
 * com a chave pública do app, e a inscrição fica guardada no banco (push_subscriptions).
 * Quem envia é a função `enviar-push`, no servidor.
 *
 * No iPhone, só funciona com o app instalado na tela inicial (iOS 16.4 ou mais novo).
 */
export function pushSupported(): boolean {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

/** A chave pública vem em base64 "de URL"; o navegador quer os bytes. */
export function urlBase64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const padded = (base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

async function registration() {
  // O service worker só existe no app publicado (veja pwa.ts).
  const reg = await navigator.serviceWorker.getRegistration();
  if (!reg) throw new Error('Abra o app publicado (não o preview) para ligar as notificações.');
  return reg;
}

export async function currentPushSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return reg ? reg.pushManager.getSubscription() : null;
}

export async function enablePush(userId: string): Promise<void> {
  if (!pushSupported()) throw new Error('Este navegador não recebe notificações.');
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('O navegador bloqueou as notificações. Libere nas configurações do site.');
  const { data, error } = await supabase.functions.invoke('enviar-push', { body: { action: 'key' } });
  if (error || !data?.publicKey) throw new Error('Não foi possível preparar as notificações agora.');
  const reg = await registration();
  const sub = (await reg.pushManager.getSubscription())
    ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToBytes(data.publicKey) });
  const json = sub.toJSON();
  const { error: saveError } = await supabase.from('push_subscriptions').insert({
    user_id: userId, endpoint: sub.endpoint, p256dh: json.keys?.p256dh ?? '', auth: json.keys?.auth ?? '',
  });
  // 23505 = este aparelho já estava inscrito.
  if (saveError && saveError.code !== '23505') throw saveError;
}

export async function disablePush(): Promise<void> {
  const sub = await currentPushSubscription();
  if (!sub) return;
  await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
  await sub.unsubscribe();
}

export type PushTarget =
  | { userIds: string[] }
  | { audience: 'todos' }
  | { audience: 'setor'; sector: string }
  | { audience: 'pessoa'; targetUser: string };

/**
 * Manda uma notificação (só a gestão). Não trava a tela nem mostra erro: a notificação é um
 * extra; o aviso no mural continua sendo o registro oficial da comunicação.
 */
export function sendPush(target: PushTarget, title: string, body: string, url = '/'): void {
  void supabase.functions.invoke('enviar-push', { body: { action: 'send', ...target, title, body, url } })
    .then(({ error }) => { if (error) console.warn('Notificação não enviada:', error.message); })
    .catch(err => console.warn('Notificação não enviada:', err));
}

/** Avisa a gestão (e o colega, numa troca) de um pedido novo de folga ou troca. */
export function notifyScheduleRequest(requestId: string): void {
  void supabase.functions.invoke('enviar-push', { body: { action: 'notify_request', requestId } })
    .catch(err => console.warn('Notificação não enviada:', err));
}
