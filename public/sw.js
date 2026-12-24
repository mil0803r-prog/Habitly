self.addEventListener('push', (e) => {
  const data = e.data?.json() ?? {};
  e.waitUntil(self.registration.showNotification(data.title || 'Habitly', {
    body: data.body, tag: data.tag, icon: '/icon.svg', data: { url: data.url || '/' },
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: 'window' }).then((list) => (list[0] ? list[0].focus() : clients.openWindow(e.notification.data.url))));
});
