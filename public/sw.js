// Service Worker for Calm Music PWA (Offline Shell + Audio Range Caching)
const APP_CACHE_NAME = 'calm-music-v7';
const AUDIO_CACHE_NAME = 'calm-music-audio-v1';
const ART_CACHE_NAME = 'calm-music-art-v1';

const KEEP_CACHES = new Set([APP_CACHE_NAME, AUDIO_CACHE_NAME, ART_CACHE_NAME]);

const ASSETS_TO_CACHE = [
  '/',
  '/search',
  '/library',
  '/manifest.json',
  '/icons/icon-192x192.png',
  '/icons/icon-512x512.png',
  '/icons/icon.svg',
];

function isDirectAudioHost(url) {
  return (
    url.includes('saavncdn.com') ||
    url.includes('jiosaavn.com') ||
    url.includes('audius.co') ||
    url.includes('jamendo.com')
  );
}

function isArtworkHost(url) {
  return (
    url.includes('images.unsplash.com') ||
    url.includes('c.saavncdn.com') ||
    url.includes('usercontent.jamendo.com') ||
    url.includes('ytimg.com')
  );
}

/**
 * Serves HTTP 206 Partial Content from a full cached Response so <audio> seeking works offline.
 */
async function buildRangeResponse(request, cachedResponse) {
  const rangeHeader = request.headers.get('range');
  if (!rangeHeader) return cachedResponse;

  try {
    const buffer = await cachedResponse.arrayBuffer();
    const total = buffer.byteLength;
    const match = /bytes=(\d*)-(\d*)/.exec(rangeHeader);
    if (!match) return cachedResponse;

    const start = match[1] ? Number(match[1]) : 0;
    const end = match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;

    if (start >= total || start > end) {
      return new Response(null, {
        status: 416,
        headers: { 'Content-Range': `bytes */${total}` },
      });
    }

    const sliced = buffer.slice(start, end + 1);
    const headers = new Headers(cachedResponse.headers);
    headers.set('Content-Range', `bytes ${start}-${end}/${total}`);
    headers.set('Content-Length', String(sliced.byteLength));
    headers.set('Accept-Ranges', 'bytes');

    return new Response(sliced, { status: 206, statusText: 'Partial Content', headers });
  } catch {
    return cachedResponse;
  }
}

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(APP_CACHE_NAME).then((cache) => {
      return cache.addAll(ASSETS_TO_CACHE).catch(() => {});
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.map((key) => {
            if (!KEEP_CACHES.has(key)) {
              return caches.delete(key);
            }
          })
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = request.url;

  if (request.method !== 'GET') return;

  // Never intercept API routes or uncacheable YouTube video streams
  if (url.includes('/api/') || url.includes('youtube.com') || url.includes('googlevideo.com')) {
    return;
  }

  // 1. Direct audio streams: stream natively online (preserves rock-solid background playback),
  //    and fall back to offline audio cache with Range support when the network fails.
  if (isDirectAudioHost(url) || request.destination === 'audio') {
    event.respondWith(
      fetch(request).catch(async () => {
        const cache = await caches.open(AUDIO_CACHE_NAME);
        const cached = await cache.match(url);
        if (cached) {
          return buildRangeResponse(request, cached);
        }
        return new Response('', { status: 504, statusText: 'Offline' });
      })
    );
    return;
  }

  // 2. Cover artwork: cache-first fallback so offline tracks still show crisp artwork
  if (isArtworkHost(url) || request.destination === 'image') {
    event.respondWith(
      caches.open(ART_CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        const networkFetch = fetch(request)
          .then((resp) => {
            if (resp && resp.ok) {
              cache.put(request, resp.clone()).catch(() => {});
            }
            return resp;
          })
          .catch(() => cached);
        return cached || networkFetch;
      })
    );
    return;
  }

  // 3. App shell & static assets: Network-First with offline fallback
  event.respondWith(
    fetch(request)
      .then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200) {
          const responseClone = networkResponse.clone();
          caches.open(APP_CACHE_NAME).then((cache) => {
            cache.put(request, responseClone).catch(() => {});
          });
        }
        return networkResponse;
      })
      .catch(() => {
        return caches.match(request).then((cachedResponse) => {
          if (cachedResponse) return cachedResponse;
          if (request.mode === 'navigate') return caches.match('/');
          return new Response('', { status: 504, statusText: 'Offline' });
        });
      })
  );
});
