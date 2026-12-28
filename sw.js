/* PULSE service worker: caches the whole app so it runs offline.
   Bump VERSION whenever you change any file, so phones pick up the update. */
const VERSION = 'pulse-v21';
// Recorded coach voice: its own cache so the clips survive app updates and download only once
const VOICE = 'pulse-voice';
const ASSETS = [
  './',
  'index.html',
  'css/app.css',
  'js/figure.js',
  'js/poses.js',
  'js/coach.js',
  'js/data.js',
  'js/voice.js',
  'js/motion.js',
  'js/link.js',
  'js/sync.js',
  'js/app.js',
  'manifest.webmanifest',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/favicon.png',
  'trainer.html',
  'css/trainer.css',
  'js/trainer.js',
  'manifest-trainer.webmanifest',
  'icons/trainer-192.png',
  'icons/trainer-512.png',
  'icons/trainer-apple-touch-icon.png'
];

self.addEventListener('install', e => {
  // cache: 'reload' skips the browser's HTTP cache so a new version never stores stale files
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' }))))
    .then(() => cacheVoice().catch(() => {})) // optional: the app falls back to the system voice
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== VOICE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Download any voice clips not cached yet, and drop clips the new list no longer uses
async function cacheVoice() {
  const c = await caches.open(VOICE);
  const res = await fetch('audio/voice/index.json', { cache: 'reload' });
  if (!res.ok) return;
  const idx = await res.clone().json();
  await c.put('audio/voice/index.json', res);
  const want = new Set(Object.values(idx.clips || {}).map(f => new URL('audio/voice/' + f, self.registration.scope).href));
  for (const req of await c.keys()) if (/\.m4a$/.test(req.url) && !want.has(req.url)) await c.delete(req);
  const have = new Set((await c.keys()).map(r => r.url));
  const todo = [...want].filter(u => !have.has(u));
  for (let i = 0; i < todo.length; i += 12) await Promise.all(todo.slice(i, i + 12).map(u => c.add(u).catch(() => {})));
}

// Cache first, then network; refresh the cache in the background.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  // the clip list: network first so new clips show up, cached copy when offline
  if (url.pathname.endsWith('/audio/voice/index.json')) {
    e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(VOICE).then(c => c.put('audio/voice/index.json', copy)); return r; })
      .catch(() => caches.match('audio/voice/index.json')));
    return;
  }
  // clips never change (their names are content hashes): serve from the voice cache
  if (url.pathname.includes('/audio/voice/')) {
    e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(VOICE).then(c => c.put(e.request, copy)); } return r; })));
    return;
  }
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then(hit => {
      const net = fetch(e.request).then(res => {
        if (res && res.ok && new URL(e.request.url).origin === location.origin) {
          const copy = res.clone();
          caches.open(VERSION).then(c => c.put(e.request, copy));
        }
        return res;
      }).catch(() => hit);
      return hit || net;
    })
  );
});
