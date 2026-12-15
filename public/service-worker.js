const CACHE_NAME = 'camfed-shell-v1';
const SHELL_FILES = ['/index.html','/admin-login.html','/user-login.html','/register.html','/success.html','/attendee-details.html','/404.html','/style.css','/app.js','/favicon.svg','/images/camfed-logo.png'];
const PAGE_FALLBACKS = new Map([
  ['/','/index.html'], ['/admin','/admin-login.html'], ['/user','/user-login.html'],
  ['/admin/dashboard','/admin.html'], ['/user/dashboard','/user-dashboard.html'],
  ['/registration-success','/success.html'], ['/registration-details','/attendee-details.html']
]);
function fallbackFor(pathname) {
  if (PAGE_FALLBACKS.has(pathname)) return PAGE_FALLBACKS.get(pathname);
  if (pathname === '/register' || pathname.startsWith('/register/')) return '/register.html';
  return null;
}
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.allSettled(SHELL_FILES.map(file => cache.add(file)));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith('camfed-shell-') && name !== CACHE_NAME).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (request.mode === 'navigate') {
    const shell = fallbackFor(url.pathname);
    if (!shell) return;
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(shell);
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5000);
        const network = fetch(request, {signal: controller.signal}).then(response => {
          clearTimeout(timer);
          if (response.ok && !url.search) cache.put(shell, response.clone()).catch(() => {});
          return response;
        });
        return await network;
      } catch {
        return cached || await cache.match('/404.html') || new Response('You are offline. Reconnect and try again.', {status: 503, headers: {'Content-Type':'text/plain; charset=utf-8'}});
      }
    })());
    return;
  }
  if (url.pathname.endsWith('.css') || url.pathname.endsWith('.js') || url.pathname.startsWith('/images/') || url.pathname === '/favicon.svg') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);
      const update = fetch(request).then(response => { if (response.ok) cache.put(request, response.clone()).catch(() => {}); return response; });
      if (cached) { event.waitUntil(update.then(() => undefined).catch(() => {})); return cached; }
      try {
        return await update;
      } catch {
        return new Response('', {status: 503, statusText: 'Offline'});
      }
    })());
  }
});