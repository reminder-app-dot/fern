// Network first, so updates arrive; cache as the offline fallback.
const C = 'fern-13', FILES = ['./', 'index.html', 'app.js', 'engine.js', 'store.js', 'live.js', 'remind.js', 'feel.js', 'care.js', 'art.js', 'motion.js', 'style.css', 'icon.png', 'manifest.webmanifest'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('fern-') && x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => { if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin || new URL(e.request.url).pathname.match(/^\/(s|r|dev)\//)) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) { const k = r.clone(); caches.open(C).then(c => c.put(e.request, k)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true }))); });
// Reminders arrive encrypted and are opened here, on the phone.
self.addEventListener('push', e => { let d = {}; try { d = e.data.json(); } catch { /* still show something */ }
  e.waitUntil(self.registration.showNotification('Fern', { body: typeof d.b === 'string' ? d.b : 'Time to check in with Fern.', icon: 'icon.png', tag: `fern-${d.a || 0}` })); });
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: 'window' }).then(c => c[0] ? c[0].focus() : self.clients.openWindow('./'))); });
