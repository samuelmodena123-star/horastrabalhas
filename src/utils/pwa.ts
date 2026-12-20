/**
 * Registra o service worker (app instalável + lembretes).
 * Só no app publicado: no preview do Lovable (dentro de um iframe) e no `npm run dev`
 * ele atrapalharia as atualizações.
 */
export function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  if (window.self !== window.top) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(err => console.error('Service worker não registrado:', err));
  });
}
