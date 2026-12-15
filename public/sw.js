// Service worker: Web Push only. Intentionally no fetch/caching handler to avoid stale builds.
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (e) {
    payload = {};
  }
  const title = payload.title || 'QBC Workflow';
  const options = {
    body: payload.body || '',
    icon: '/icons/icon-192.png',
    badge: '/icons/badge-72.png',
    tag: payload.tag || undefined,
    renotify: !!payload.tag,
    data: { url: payload.url || '/' },
  };
  // Always show a notification (iOS revokes subscriptions otherwise).
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (new URL(client.url).origin === self.location.origin) {
          return client.focus().then((focused) => {
            const target = focused || client;
            if (typeof target.navigate === 'function') {
              return target.navigate(url).catch(() => target.postMessage({ type: 'navigate', url }));
            }
            target.postMessage({ type: 'navigate', url });
            return undefined;
          });
        }
      }
      return self.clients.openWindow(url);
    })
  );
});
