// U.G.E.M | FLSH Web Push Handlers (loaded by the Workbox PWA Service Worker)
self.addEventListener('push', (event) => {
  let payload = {
    title: 'تذكير بالمداومة — U.G.E.M | FLSH',
    body: 'لديك تذكير جديد بخصوص موعد مداومتك.',
    url: '/student/notifications',
    tag: 'ugem-duty-reminder',
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = {
        ...payload,
        ...parsed,
        icon: parsed.icon || '/pwa-192x192.png',
        badge: parsed.badge || '/pwa-192x192.png',
      };
    } catch {
      payload.body = event.data.text() || payload.body;
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: payload.icon,
      badge: payload.badge,
      tag: payload.tag,
      dir: 'rtl',
      lang: 'ar',
      renotify: true,
      data: {
        url: payload.url || '/student/notifications',
      },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl =
    (event.notification && event.notification.data && event.notification.data.url) ||
    '/student/notifications';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.focus();
          if ('navigate' in client) {
            return client.navigate(targetUrl);
          }
          return client;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
