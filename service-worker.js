/* Selagi Coffee — service worker: cache offline + push notification */
const VERSION = 'selagi-v5';
const CORE = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './badge-72.png'];
const SKIP_HOSTS = ['firebaseio.com', 'firestore.googleapis.com', 'identitytoolkit.googleapis.com', 'securetoken.googleapis.com', 'fcmregistrations.googleapis.com', 'fcm.googleapis.com', 'firebaseinstallations.googleapis.com'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then(c => Promise.all(CORE.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

/* HTML: rangkaian dulu (supaya kemas kini app terus sampai), cache bila offline.
   Aset lain: cache dulu, kemas kini di belakang. */
self.addEventListener('fetch', (ev) => {
  const req = ev.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (SKIP_HOSTS.some(h => url.hostname.endsWith(h))) return;
  const isPage = req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html');
  if (isPage) {
    ev.respondWith(fetch(req).then(r => { const copy = r.clone(); caches.open(VERSION).then(c => c.put(req, copy)); return r; })
      .catch(() => caches.match(req).then(c => c || caches.match('./index.html'))));
    return;
  }
  ev.respondWith(caches.match(req).then(cached => {
    const net = fetch(req).then(r => {
      if (r && r.status === 200 && (r.type === 'basic' || r.type === 'cors')) { const copy = r.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
      return r;
    }).catch(() => cached);
    return cached || net;
  }));
});

/* Paparan notifikasi (dari app sendiri atau dari Firebase Cloud Messaging) */
function showNotif(d) {
  const title = d.title || 'Selagi Coffee';
  return self.registration.showNotification(title, {
    body: d.body || '',
    tag: d.id || undefined,            /* tag sama = tiada notifikasi berganda */
    renotify: false,
    icon: 'icon-192.png',
    badge: 'badge-72.png',
    vibrate: [80, 40, 80],
    timestamp: Number(d.ts) || Date.now(),
    data: { type: d.type || '', id: d.id || '' }
  });
}

self.addEventListener('push', (event) => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch (e) { payload = { body: event.data && event.data.text() }; }
  const d = payload.data || payload.notification || payload;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      /* App sedang dibuka di skrin: app sendiri tunjuk notifikasi dalam app */
      if (list.some(c => c.visibilityState === 'visible')) return;
      return showNotif(d);
    })
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.kind === 'show-notification') event.waitUntil(showNotif(event.data.payload || {}));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const type = (event.notification.data && event.notification.data.type) || '';
  const target = new URL('./?n=' + encodeURIComponent(type), self.registration.scope).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      for (const c of list) {
        if ('focus' in c) { c.postMessage({ kind: 'open', type }); return c.focus(); }
      }
      return self.clients.openWindow(target);
    })
  );
});
