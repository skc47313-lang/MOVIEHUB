// Service worker: makes the site installable (PWA) and caches the app shell.
// Bump the version whenever CSS/JS changes so visitors get the new files.
const V = "mh-v3";
const SHELL = ["./", "index.html", "movie.html", "assets/css/style.css", "assets/css/player.css",
  "assets/js/config.js", "assets/js/data.js", "assets/js/links.js", "assets/js/ui.js", "assets/js/home.js", "assets/js/movie.js", "assets/js/player.js",
  "assets/img/icon-192.png", "assets/img/poster-fallback.svg", "manifest.json"];
self.addEventListener("install", e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).catch(() => {})); self.skipWaiting(); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return; // never touch Firebase / Drive / video
  // network first, cache fallback (so updates show immediately)
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match("index.html"))));
});
