'use strict';

const cachePrefix = 'breathing-room:' + self.registration.scope;
const cacheName = cachePrefix + 'valley-backdrops-2';
const indexUrl = new URL('./index.html', self.registration.scope).href;
const files = new Set([
  './index.html', './manifest.webmanifest',
  './styles.css?v=valley-backdrops-2', './practice-scenes.css?v=valley-backdrops-2', './bee.css?v=twilight-flight',
  './practice.js?v=kitten-shadow', './practice-settings.js?v=daily-practice', './practice-audio.js?v=daily-practice',
  './bee.js?v=twilight-flight', './audio-lab.js?v=procedural-audio',
  './assets/dm-sans.woff2', './assets/instrument-serif.woff2', './assets/instrument-serif-italic.woff2',
  './assets/manali-dawn.webp', './assets/manali-dawn-mobile.webp',
  './assets/manali-dusk.webp', './assets/manali-dusk-mobile.webp',
  './assets/card-circle.webp', './assets/card-box.webp', './assets/bee-twilight-preview.webp',
  './assets/circle-valley.webp', './assets/box-glade.webp', './assets/tide-lake.webp', './assets/nostril-valley.webp',
  './assets/bee-twilight.webp', './assets/bee-body.webp', './assets/bee-wing.webp',
  './assets/card-tide.webp', './assets/card-nostril.webp',
  './assets/belly-preview.webp', './assets/belly-backdrop.webp', './assets/belly-mound.webp',
  './assets/belly-mound-relief.png', './assets/belly-kitten-motion.webp',
  './assets/kitten-meow.mp3', './assets/icon-180.png', './assets/icon-192.png', './assets/icon-512.png'
].map(file => new URL(file, self.registration.scope).href));

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache =>
    cache.addAll([...files].map(url => new Request(url, { cache: 'reload' })))
  ));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(cachePrefix) && key !== cacheName)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (request.mode === 'navigate' && (url.origin + url.pathname === self.registration.scope ||
      url.origin + url.pathname === indexUrl)) {
    event.respondWith(fetch(request).catch(async () => {
      const cache = await caches.open(cacheName);
      return cache.match(indexUrl);
    }));
    return;
  }
  if (files.has(request.url)) {
    event.respondWith((async () => {
      const cache = await caches.open(cacheName);
      return (await cache.match(request)) ?? fetch(request);
    })());
  }
});
