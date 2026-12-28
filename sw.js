// Keeps the whole game on the device, so it opens without the internet. Files carry their version in the address: a stored one never goes stale.
const BOX = 'hikari-files', versioned = u => /[?&][vm]=/.test(u.search);
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
const put = async (key, r) => { if (r.ok && r.type === 'basic') { try { await (await caches.open(BOX)).put(key, r.clone()); } catch { /* no room: the game still runs from the net */ } } return r; };
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || e.request.headers.has('range') || u.pathname.endsWith('.apk')) return;
  const page = new URL('./', self.registration.scope).href, fromNet = key => fetch(e.request).then(r => put(key, r));
  if (e.request.mode === 'navigate') { if (u.pathname !== new URL(page).pathname && !u.pathname.endsWith('/index.html')) return; // the page itself: fresh when there is a net, the stored one after four seconds
    e.respondWith((async () => { const old = await caches.match(page, { cacheName: BOX }), net = fromNet(page); if (!old) return net; return Promise.race([net.catch(() => old), new Promise(r => setTimeout(() => r(old), 4000))]); })()); return; }
  e.respondWith((async () => { const old = await caches.match(e.request, { cacheName: BOX }); if (old && versioned(u)) return old; if (old) { e.waitUntil(fromNet(e.request).catch(() => {})); return old; } return fromNet(e.request); })());
});
// the page tells what it needs; whatever is missing is fetched, whatever is left from older versions goes
self.addEventListener('message', e => { if (e.data?.t !== 'keep') return; e.waitUntil((async () => {
  const c = await caches.open(BOX), page = new URL('./', self.registration.scope).href, want = new Set([page, ...e.data.l]), have = new Set((await c.keys()).map(r => r.url)); let ok = true;
  for (const u of want) if (!have.has(u)) try { const r = await fetch(u); if (r.ok) await c.put(u, r); else ok = false; } catch { ok = false; }
  if (ok) for (const u of have) if (!want.has(u) && versioned(new URL(u))) await c.delete(u); e.source?.postMessage({ t: 'kept', ok, n: want.size });
})()); });
