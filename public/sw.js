const CACHE_NAME = "tft-set19-pwa-v1.5.0";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // 정적 아트워크 에셋(초상화·스플래시·아이콘)은 캐시 우선으로 모바일 로딩 속도 극대화
  const isMediaAsset =
    url.pathname.includes("/assets/units/") ||
    url.pathname.includes("/assets/splashes/") ||
    url.pathname.includes("/assets/items/") ||
    url.pathname.includes("/assets/traits/") ||
    url.pathname.includes("/assets/augments/") ||
    url.pathname.includes("/assets/monsters/") ||
    url.pathname.endsWith(".png") ||
    url.pathname.endsWith(".svg");

  if (isMediaAsset) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const resp = await fetch(req);
        if (resp && resp.ok) {
          cache.put(req, resp.clone());
        }
        return resp;
      }),
    );
    return;
  }

  // 앱 셸(HTML/JS/CSS)은 최신 버전 네트워크 우선 + 오프라인 캐시 폴백
  event.respondWith(
    fetch(req)
      .then((resp) => {
        if (resp && resp.ok) {
          const copy = resp.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy));
        }
        return resp;
      })
      .catch(() => caches.match(req)),
  );
});
