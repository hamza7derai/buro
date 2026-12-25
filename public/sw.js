// Lets the back office open without internet. Pages always come from the
// network first, so a new version is never hidden by an old copy.
const CACHE = 'younasser-app-1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);
  await self.clients.claim();
})()));

self.addEventListener('message', e => {
  if (e.data?.type !== 'keep') return;
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const wanted = new Set(e.data.urls);
    // Files of older versions are dropped once the new ones are listed.
    for (const req of await cache.keys()) {
      if (new URL(req.url).pathname.startsWith('/assets/') && !wanted.has(req.url)) await cache.delete(req);
    }
    await Promise.all(e.data.urls.map(async url => {
      if (!(await cache.match(url))) await cache.add(url).catch(() => {});
    }));
  })());
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;

  if (e.request.mode === 'navigate') {
    if (!url.pathname.startsWith('/admin')) return;
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        // GitHub Pages has one real page, "/": the app reads the address itself.
        const page = await fetch('/', { cache: 'no-cache' });
        if (page.ok) await cache.put('/', page.clone());
        return page;
      } catch {
        return (await cache.match('/')) || Response.error();
      }
    })());
    return;
  }

  if (url.pathname.startsWith('/assets/')) {
    e.respondWith((async () => (await caches.match(e.request)) || fetch(e.request))());
  }
});
