/* 離線使用：有網路時拿最新版，沒網路時用上次存的。同一個網域還有別的工具，只清自己的快取 */
const PRE = 'stitch-studio-', NAME = PRE + 'v1', FILES = ['./', 'tablet.css', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png', ...['engine', 'photo', 'fur', 'vector', 'text', 'layers', 'tools', 'pes', 'extra', 'pro', 'free', 'gaps', 'brush', 'tap', 'tablet', 'send', 'skitch', 'app'].map(f => f + '.js')];
self.addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(K => Promise.all(K.filter(k => k.startsWith(PRE) && k !== NAME).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(self.registration.scope)) return;
  const old = () => caches.open(NAME).then(c => c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true }));
  e.respondWith((async () => {
    const net = fetch(e.request, { cache: 'no-cache' }).then(async r => { if (r.ok) { const c = await caches.open(NAME); await c.put(e.request.mode === 'navigate' ? './' : e.request, r.clone()); } return r; });
    e.waitUntil(net.catch(() => {})); try { return await Promise.race([net, new Promise((_, no) => setTimeout(no, 4000))]); } catch (x) { return await old() || net; }
  })());
});
