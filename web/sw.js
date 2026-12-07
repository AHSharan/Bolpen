/* global self, caches, fetch, URL, Request, Response, setTimeout, clearTimeout */
// Bolpen's service worker: keeps the built app on this laptop, so it opens with no internet
// after one visit. The build (vite.config.ts) fills in the list of every built file and a
// version made from their contents. Answers never pass through here: /api is never cached.

const VERSION = /*__VERSION__*/ 'dev';
const PRECACHE = /*__PRECACHE__*/ [];
const CACHE = `bolpen-${VERSION}`;
const INDEX = '/index.html';
// On a slow connection the page should not hang: after this long, the saved copy opens.
const NAVIGATION_TIMEOUT_MS = 4000;
// The reading voices' engine (about 34 MB) is not in PRECACHE: the page saves it in this cache
// with the first Piper voice, and it is kept across new versions (it is not named "bolpen-…").
// The voices themselves come from Hugging Face, another site, which this worker never touches;
// the page keeps them in the "piper-voices" cache. vite.config.ts has the same pattern.
const ENGINE_CACHE = 'piper-engine';
const VOICE_ENGINE = /^\/assets\/(?:ort-wasm|piper_phonemize)[^/]*$/;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      // `reload` skips the browser's HTTP cache, so index.html is the one this build made.
      .then((cache) => cache.addAll(PRECACHE.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('bolpen-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // Submissions, the centre key and verification always go to the server.
  if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return;
  if (url.pathname === '/sw.js') return;
  if (req.mode === 'navigate') {
    event.respondWith(networkFirst(req));
    return;
  }
  if (VOICE_ENGINE.test(url.pathname)) {
    event.respondWith(engineFile(req));
    return;
  }
  if (url.pathname.startsWith('/assets/') || PRECACHE.includes(url.pathname)) event.respondWith(cacheFirst(req));
});

/** Every screen is index.html: the newest from the server, or the saved copy when offline. */
async function networkFirst(req) {
  const cache = await caches.open(CACHE);
  try {
    const res = await withTimeout(fetch(req), NAVIGATION_TIMEOUT_MS);
    if (res.ok || !(await cache.match(INDEX))) return res;
  } catch {
    /* offline, or too slow: the saved copy below */
  }
  return (
    (await cache.match(INDEX)) ??
    new Response('Bolpen is offline and was not saved on this laptop yet.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
  );
}

/** Built files have their content hash in the name, so a saved copy is always right. */
async function cacheFirst(req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req, { ignoreSearch: true });
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok && new URL(req.url).pathname.startsWith('/assets/')) await cache.put(req, res.clone());
  return res;
}

/** The voice engine: the saved copy, or the server's (then saved, so it works offline next time). */
async function engineFile(req) {
  const cache = await caches.open(ENGINE_CACHE);
  const hit = await cache.match(req, { ignoreSearch: true });
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok && res.status === 200) await cache.put(req, res.clone());
  return res;
}

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}
