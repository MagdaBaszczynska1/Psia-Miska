/* Psia miska: cache confined to this app's scope, including on GitHub Pages. */
'use strict';
const SCOPE = self.registration.scope;
const CACHE_PREFIX = 'psia-miska-groteska:' + SCOPE + ':';
const CACHE_NAME = CACHE_PREFIX + 'v2';
const INDEX = new URL('index.html', SCOPE).href;
const ROOT = new URL(SCOPE);
const INDEX_PATH = new URL(INDEX).pathname;
const FILES = [
  'index.html', 'manifest.json', 'icon-180.png', 'icon-192.png',
  'icon-512.png', 'icon-maskable-512.png'
].map(path => new URL(path, SCOPE).href);
const FILE_SET = new Set(FILES);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // If a resource is unavailable, installation fails rather than claiming offline support.
    await cache.addAll(FILES);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(n => n.startsWith(CACHE_PREFIX) && n !== CACHE_NAME)
      .map(n => caches.delete(n)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== ROOT.origin || !url.pathname.startsWith(ROOT.pathname)) return;
  const isEntry = url.pathname === ROOT.pathname || url.pathname === INDEX_PATH;
  if (request.mode === 'navigate' && isEntry) {
    // Network first: online refresh gets the newest app; offline loads its saved copy.
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request);
        if (response.ok) {
          try { await cache.put(INDEX, response.clone()); }
          catch (_) { /* A failed cache write must not interrupt a valid online response. */ }
          return response;
        }
        const cached = await cache.match(INDEX);
        return cached || response;
      } catch (_) {
        return (await cache.match(INDEX)) || new Response(
          'Psia miska — otwórz aplikację po raz pierwszy z dostępem do Internetu.',
          {status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}}
        );
      }
    })());
    return;
  }
  // Serve only the explicit static resources; do not capture API calls or other sites.
  const key = new URL(url.pathname, url.origin).href;
  if (!FILE_SET.has(key)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(key);
    if (cached) return cached;
    const response = await fetch(request);
    if (response.ok) {
      try { await cache.put(key,response.clone()); } catch (_) {}
    }
    return response;
  })());
});
