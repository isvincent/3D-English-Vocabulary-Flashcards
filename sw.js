/* =========================================================================
 * Service Worker — 3D 英文單字卡沉浸式學習園區
 *  ・安裝時預先快取 App Shell 與 three.js / Tone.js（離線也能開啟 3D 場景）
 *  ・網頁：Network First（有網路拿最新版，離線用快取）
 *  ・靜態資源／CDN／字型：Stale-While-Revalidate
 *  ・更新網站內容時，請把 CACHE_VERSION 加 1，使用者會看到「立即更新」提示
 * ========================================================================= */
const CACHE_VERSION = "v2.1.0";
const PRECACHE = `vocab3d-precache-${CACHE_VERSION}`;
const RUNTIME = `vocab3d-runtime-${CACHE_VERSION}`;

const APP_SHELL = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./css/tailwind.css",
  "./css/style.css",
  "./js/data.js",
  "./js/app.js",
  "./icons/favicon.svg",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/maskable-192.png",
  "./icons/maskable-512.png",
  "./icons/apple-touch-icon.png"
];

const CDN_ASSETS = [
  "https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/tone/14.8.49/Tone.js"
];

const RUNTIME_HOSTS = ["cdnjs.cloudflare.com", "fonts.googleapis.com", "fonts.gstatic.com"];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(PRECACHE);
    await cache.addAll(APP_SHELL);
    // CDN 資源個別快取：單一失敗不影響安裝
    await Promise.all(CDN_ASSETS.map(async (url) => {
      try {
        const res = await fetch(new Request(url, { mode: "cors", credentials: "omit" }));
        if (res.ok) await cache.put(url, res);
      } catch (err) {
        console.warn("[SW] 無法預先快取", url, err);
      }
    }));
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((k) => k.startsWith("vocab3d-") && k !== PRECACHE && k !== RUNTIME)
        .map((k) => caches.delete(k))
    );
    if (self.registration.navigationPreload) {
      await self.registration.navigationPreload.enable();
    }
    await self.clients.claim();
  })());
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  // 1) 頁面導覽：Network First → 快取的 index.html
  if (request.mode === "navigate") {
    event.respondWith(networkFirstPage(event));
    return;
  }

  // 2) 同源靜態資源與白名單 CDN：Stale-While-Revalidate
  if (url.origin === self.location.origin || RUNTIME_HOSTS.includes(url.hostname)) {
    event.respondWith(staleWhileRevalidate(event));
  }
});

async function networkFirstPage(event) {
  try {
    const preload = await event.preloadResponse;
    if (preload) return preload;
    const res = await fetch(event.request);
    if (res && res.ok) {
      const cache = await caches.open(RUNTIME);
      cache.put(event.request, res.clone());
    }
    return res;
  } catch (err) {
    const cached =
      (await caches.match(event.request, { ignoreSearch: true })) ||
      (await caches.match("./index.html")) ||
      (await caches.match("./"));
    return cached || new Response("<h1>目前離線</h1><p>請連上網路後再試一次。</p>", {
      status: 503,
      headers: { "Content-Type": "text/html; charset=utf-8" }
    });
  }
}

async function staleWhileRevalidate(event) {
  const { request } = event;
  const sameOrigin = new URL(request.url).origin === self.location.origin;
  const cached = await caches.match(request, { ignoreSearch: sameOrigin });

  const networkFetch = fetch(request)
    .then(async (res) => {
      // 只快取成功（或跨域不透明）的回應；同源檔案直接更新預快取，
      // 即使忘了調整 CACHE_VERSION，下次開啟也會拿到新版
      if (res && (res.ok || res.type === "opaque")) {
        const cache = await caches.open(sameOrigin ? PRECACHE : RUNTIME);
        await cache.put(request, res.clone());
      }
      return res;
    })
    .catch(() => undefined);

  if (cached) {
    event.waitUntil(networkFetch);
    return cached;
  }
  const res = await networkFetch;
  return res || new Response("", { status: 504, statusText: "Offline" });
}
