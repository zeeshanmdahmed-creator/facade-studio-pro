// Facade Studio Pro service worker v10 (2026-12-15 v14.19 organized 3D toolbar).
// Previous versions were cache-first for EVERYTHING including index.html,
// so phones kept serving the old bundle (with the infinite-zoom bug) long
// after a fix was deployed. v4 is network-first for navigations/index so a
// new deploy is picked up on the next open; hashed assets are
// stale-while-revalidate. Offline still works from cache.
const C = 'facade-pro-v41';
self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(C)
      .then((c) => c.addAll(['./', './index.html']))
      .then(() => self.skipWaiting())
  );
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== C).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const isNavigation =
    req.mode === 'navigate' ||
    url.pathname.endsWith('/') ||
    url.pathname.endsWith('/index.html');
  if (isNavigation) {
    // Network-first: always try the freshest index.html (new bundle hashes),
    // fall back to cache only when offline.
    e.respondWith(
      fetch(req, { cache: 'no-store' })
        .then((res) => {
          const cl = res.clone();
          caches.open(C).then((c) => c.put('./index.html', cl));
          return res;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }
  // Hashed /assets/: cache-first (immutable). Icons/manifest: stale-while-revalidate.
  if (url.pathname.includes('/assets/')) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res && res.status === 200) { const cl = res.clone(); caches.open(C).then((c) => c.put(req, cl)); }
      return res;
    })));
    return;
  }
  e.respondWith(
    caches.match(req).then((hit) => {
      const network = fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const cl = res.clone();
            caches.open(C).then((c) => c.put(req, cl));
          }
          return res;
        })
        .catch(() => hit);
      return hit || network;
    })
  );
});
