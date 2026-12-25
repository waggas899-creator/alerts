/* Needed so phones offer "install". It stores nothing: every request goes to the network,
   so supervisors always get the newest version. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || (r.cache === 'only-if-cached' && r.mode !== 'same-origin')) return;
  e.respondWith(fetch(r));
});
