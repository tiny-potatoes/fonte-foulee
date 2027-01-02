// Service worker : fonctionnement hors-ligne. N'intercepte QUE les fichiers du site (jamais l'API).
const CACHE = 'fonte-v2.5.0';
const ASSETS = ['./', 'index.html', 'css/app.css', 'js/app.js', 'js/util.js', 'js/store.js', 'js/logic.js', 'js/charts.js', 'js/coach.js', 'js/config.js', 'js/sync.js', 'js/push.js', 'js/exercises.js', 'js/game.js', 'js/voice.js', 'js/mic.js', 'js/mic-worklet.js', 'js/nutri.js', 'js/mobil.js', 'js/mobui.js', 'js/imgs.js', 'js/perso.js', 'js/carnet.js',
  'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/big.webp', 'icons/big-noel.webp', 'icons/i3-home.webp', 'icons/i3-dumbbell.webp', 'icons/i3-shoe.webp', 'icons/i3-scale.webp', 'icons/i3-ruler.webp'];

// Planches d'images des exercices : cache à part, gardé d'une version à l'autre (changer le numéro si les images changent)
const IMG_CACHE = 'fonte-img-5';
const IMAGE_OK = /^img\/exos-[a-z0-9-]{1,30}\.webp(\?v=\d+)?$/;

self.addEventListener('install', (e) => {
  // cache: 'reload' = on ignore le cache HTTP de GitHub Pages (10 min) pour bien prendre la nouvelle version
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== IMG_CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// Réseau d'abord (mises à jour immédiates), cache en secours hors-ligne.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.includes('/img/exos-')) {
    e.respondWith(caches.open(IMG_CACHE).then((c) => c.match(e.request).then((hit) => hit || fetch(e.request).then((res) => { if (res.ok) c.put(e.request, res.clone()); return res; }))));
    return;
  }
  e.respondWith(
    fetch(e.request.mode === 'navigate' ? e.request.url : e.request, { cache: 'no-cache' }).then((res) => {
      if (res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('index.html')))
  );
});
// Notifications envoyées par le relais (bilan du dimanche, rappels de pesée)
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data?.text() }; }
  const title = typeof d.title === 'string' ? d.title.slice(0, 80) : 'Fonte & Foulée';
  const body = typeof d.body === 'string' ? d.body.slice(0, 200) : '';
  const hash = ['bilan', 'peser', 'mob', 'eau'].includes(d.go) ? '#' + d.go : '';
  e.waitUntil(self.registration.showNotification(title, { body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: d.go || 'ff', data: { hash } }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = self.registration.scope + (e.notification.data?.hash || '');
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => {
    const c = cs.find((x) => x.url.startsWith(self.registration.scope));
    if (c) return c.focus().then((w) => (w && e.notification.data?.hash ? w.navigate(url) : w));
    return self.clients.openWindow(url);
  }));
});

// Images en arrière-plan, à la demande de l'appli : l'activation n'attend jamais ces quelques Mo
self.addEventListener('message', (e) => {
  const list = Array.isArray(e.data?.images) ? e.data.images.filter((u) => typeof u === 'string' && IMAGE_OK.test(u)).slice(0, 200) : [];
  if (!list.length) return;
  e.waitUntil(caches.open(IMG_CACHE).then(async (c) => {
    for (const u of list) { try { if (!(await c.match(u))) await c.add(u); } catch { /* prochaine fois */ } }
  }));
});
