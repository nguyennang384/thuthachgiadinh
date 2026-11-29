// Service worker: cache vỏ app để mở được khi mất mạng. Không cache gọi Gemini.
const VERSION = "ttgd-v2.0.0";
const SHELL = [
  "./", "./index.html", "./css/app.css", "./manifest.webmanifest",
  "./js/app.js", "./js/store.js", "./js/domain.js", "./js/ai.js", "./js/ui.js", "./js/quiz.js",
  "./js/media.js", "./js/parser.js", "./js/prompts.js", "./js/env.js",
  "./icons/icon-192.png", "./icons/icon-512.png",
];
self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  // Mạng trước (luôn nhận bản mới khi deploy), mất mạng thì lấy bản đã cache
  e.respondWith(fetch(req).then(r => {
    if (r.ok) { const cp = r.clone(); caches.open(VERSION).then(c => c.put(req.mode === "navigate" ? "./index.html" : req, cp)); }
    return r;
  }).catch(() => caches.match(req.mode === "navigate" ? "./index.html" : req, { ignoreSearch: true })));
});
