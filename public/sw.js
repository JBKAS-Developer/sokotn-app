/* SokoTN — service worker : application installable, page hors connexion et notifications push. */
const OFFLINE_CACHE = 'sokotn-offline-v1';
const OFFLINE_FILES = ['/offline.html', '/sokotn-icon-192.png'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(OFFLINE_CACHE).then(cache => cache.addAll(OFFLINE_FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith('sokotn-') && name !== OFFLINE_CACHE).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

// Le site est toujours chargé depuis Internet (jamais de vieille version en cache) ;
// sans connexion, on affiche une page claire au lieu de l'erreur du navigateur.
self.addEventListener('fetch', event => {
  if (event.request.mode !== 'navigate') return;
  event.respondWith(fetch(event.request).catch(async () => (await caches.match('/offline.html')) || Response.error()));
});

self.addEventListener('push', event => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: 'SokoTN', body: event.data ? event.data.text() : '' };
  }
  const title = data.title || 'SokoTN';
  event.waitUntil(self.registration.showNotification(title, {
    body: data.body || '',
    icon: '/sokotn-icon-192.png',
    badge: '/sokotn-badge.png',
    tag: data.tag || undefined,
    renotify: Boolean(data.tag),
    vibrate: [180, 80, 180],
    timestamp: Date.now(),
    requireInteraction: false,
    data: { url: data.url || '/' }
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || '/', self.location.origin).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if (new URL(client.url).origin === self.location.origin) {
        await client.focus();
        if ('navigate' in client) await client.navigate(target);
        return;
      }
    }
    await self.clients.openWindow(target);
  })());
});
