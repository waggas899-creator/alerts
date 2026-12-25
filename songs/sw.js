/* Needed so phones offer "install". It stores nothing: every request goes to the network,
   so supervisors always get the newest version. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => { e.respondWith(fetch(e.request)); });
