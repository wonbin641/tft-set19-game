/**
 * 오프라인 저장소.
 *
 * 아래 BUILD 값은 빌드할 때 vite.config.ts 의 swPrecache 플러그인이 채웁니다.
 * 파일 내용으로 만든 번호라서 내용이 바뀌면 저절로 바뀌고, 손으로 올릴 필요가 없습니다.
 */
const BUILD = {"shellVersion":"381737ce799a","mediaVersion":"8f7b13c87a86","shellFiles":["./","./apple-touch-icon.png","./assets/index-CCnXrMle.css","./assets/index-EDKjwFFL.js","./assets/training.worker-CB5eyqZo.js","./index.html","./manifest.webmanifest","./pwa-192.png","./pwa-512.png"]};

/** 게임을 여는 데 꼭 필요한 파일(HTML·JS·CSS·앱 아이콘). 첫 방문 때 모두 받아 둡니다. */
const SHELL_CACHE = `tft-set19-shell-${BUILD.shellVersion}`;
/** 그림. 모두 받으면 20MB가 넘어서 화면에 나온 것만 저장합니다. 못 받은 그림은 대체 그림으로 나옵니다. */
const MEDIA_CACHE = `tft-set19-media-${BUILD.mediaVersion}`;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) =>
        cache.addAll(BUILD.shellFiles.map((file) => new Request(file, { cache: "reload" }))),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("tft-set19-") && k !== SHELL_CACHE && k !== MEDIA_CACHE)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

const MEDIA_PATH = /\/assets\/(units|splashes|items|traits|augments|monsters)\//;

async function mediaFirst(req) {
  const cache = await caches.open(MEDIA_CACHE);
  const hit = await cache.match(req);
  if (hit) return hit;
  const resp = await fetch(req);
  if (resp.ok) await cache.put(req, resp.clone());
  return resp;
}

async function networkFirst(req) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const resp = await fetch(req);
    if (resp.ok) await cache.put(req, resp.clone());
    return resp;
  } catch (err) {
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    // `?mode=ai_spectate` 같은 바로가기 주소도 같은 첫 화면으로 엽니다.
    if (req.mode === "navigate") {
      const index = await cache.match("./index.html");
      if (index) return index;
    }
    throw err;
  }
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(MEDIA_PATH.test(url.pathname) ? mediaFirst(req) : networkFirst(req));
});
