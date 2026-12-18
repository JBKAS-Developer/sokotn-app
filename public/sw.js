/* SokoTN — service worker des notifications push. */
self.addEventListener('install', () => self.skipWaiting());
// Supprime l'ancien cache hors connexion laissé par la version installable.
self.addEventListener('activate', event => event.waitUntil(caches.keys()
  .then(names => Promise.all(names.filter(name => name.startsWith('sokotn-')).map(name => caches.delete(name))))
  .then(() => self.clients.claim())));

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
    icon: '/sokotn.svg',
    badge: '/sokotn.svg',
    tag: data.tag || undefined,
    renotify: Boolean(data.tag),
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
