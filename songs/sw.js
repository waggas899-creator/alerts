/* Needed so phones offer "install". It stores nothing: every request goes to the network,
   and the page itself is always fetched fresh, so supervisors get the newest version. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || (r.cache === 'only-if-cached' && r.mode !== 'same-origin')) return;
  if (r.mode === 'navigate') { e.respondWith(fetch(r.url, { cache: 'no-store', credentials: 'same-origin' }).catch(() => fetch(r))); return; }
  e.respondWith(fetch(r));
});
