// Service worker do Ponto Fiscal: permite instalar o app e mostrar lembretes.
// De propósito, NÃO guarda o app em cache para uso offline: assim uma versão nova
// publicada no Lovable aparece na hora, sem ficar presa numa cópia antiga.
// Sem internet, mostra só uma página avisando.
const OFFLINE_HTML = `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Ponto Fiscal</title><body style="font-family:system-ui;background:#000;color:#fff;display:grid;place-items:center;min-height:100vh;margin:0;text-align:center">
<div><h1 style="font-size:1.2rem">Sem conexão</h1><p>O ponto precisa de internet para registrar as batidas.<br>Confira a conexão e tente de novo.</p>
<button onclick="location.reload()" style="padding:.6rem 1.2rem;border-radius:.5rem;border:0;background:#FFC107;font-weight:600">Tentar de novo</button></div></body></html>`;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', event => {
  if (event.request.mode !== 'navigate') return; // o resto vai direto para a rede
  event.respondWith(fetch(event.request).catch(() => new Response(OFFLINE_HTML, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })));
});

// Tocar no lembrete abre (ou traz para frente) o app.
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const open = all.find(c => new URL(c.url).origin === self.location.origin);
    // Notificação de push leva para a tela certa (ex.: /?aba=register).
    const url = event.notification.data?.url || '/';
    if (open) { await open.focus(); if (url !== '/' && 'navigate' in open) await open.navigate(url); return; }
    return self.clients.openWindow(url);
  })());
});

// Notificação enviada pela gestão (aviso novo, mudança de escala, pedido de folga).
self.addEventListener('push', event => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { title: 'Ponto Fiscal', body: event.data?.text() }; }
  event.waitUntil(self.registration.showNotification(data.title || 'Ponto Fiscal', {
    body: data.body || '',
    icon: '/icon-512.png',
    badge: '/icon-512.png',
    data: { url: data.url || '/' },
  }));
});
