/* Guia da Duodécima · service worker só de notificações (iMessage).
   Não intercepta páginas nem guarda nada em cache: o site continua carregando normalmente.
   - push: mostra o aviso. Com o Principia aberto e em primeiro plano, só avisa a página (que já
     mostra a mensagem), menos no iPhone/iPad, que exige um aviso para cada push.
   - clique: traz o Principia para a frente e abre a conversa (ou abre o site, se estiver fechado). */
const ICONE = 'assets/principia/brand/icon-180.png';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

const ios = () => /iPhone|iPad|iPod/.test(self.navigator.userAgent) || (/Macintosh/.test(self.navigator.userAgent) && self.navigator.maxTouchPoints > 1);

self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { titulo: 'iMessage', corpo: e.data ? e.data.text() : '' }; }
  e.waitUntil((async () => {
    const janelas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    janelas.forEach(c => c.postMessage({ tipo: 'imsg-push', dados: d }));
    const naFrente = janelas.some(c => c.visibilityState === 'visible' && c.focused);
    if (naFrente && !ios() && !d.chamar) return;
    const opcoes = {
      body: d.corpo || '',
      icon: ICONE,
      badge: ICONE,
      tag: d.tag || 'imsg',
      renotify: true,
      timestamp: Date.parse(d.em) || Date.now(),
      data: { url: d.url || 'principia.html?abrir=imessage', imsg: d.imsg, acta: d.acta, perfil: d.perfil },
      // Chamar a atenção: vibra forte e longo (Android) e fica na tela até a pessoa tocar.
      vibrate: d.chamar ? [600, 150, 600, 150, 900, 200, 400, 100, 400, 100, 1200] : [160, 80, 160],
      requireInteraction: !!d.chamar,
      silent: false
    };
    await self.registration.showNotification(d.titulo || 'iMessage', opcoes);
  })());
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const { url, imsg, acta, perfil } = e.notification.data || {};
  e.waitUntil((async () => {
    const janelas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const site = janelas.find(c => /principia\.html/.test(c.url)) || janelas[0];
    if (site) {
      await site.focus().catch(() => {});
      site.postMessage(acta != null ? { tipo: 'acta-abrir', acta, perfil } : { tipo: 'imsg-abrir', imsg, perfil });
      return;
    }
    await self.clients.openWindow(url || 'principia.html');
  })());
});

// O navegador trocou a inscrição sozinho: avisa a página para registrar a nova quando abrir.
self.addEventListener('pushsubscriptionchange', e => {
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(l => l.forEach(c => c.postMessage({ tipo: 'imsg-reinscrever' }))));
});
