/* sw.js: lets a Vana'diel Lofi studio open without a connection after the first visit (added 2026-12-04).
   Canonical copy: Vanadiel-Lofi-Hub/shared/sw.js (sync-vanadiel.py copies it; make-site.py ships it).
   - The page itself: network first, the saved copy when offline.
   - Scripts, art, manifest: the saved copy at once, refreshed in the background.
   - Not saved: Suno (another site), MP3s and video clips (streamed in pieces), HEAD checks. */
const CACHE = "vana-lofi:" + self.registration.scope;
const PAGE = new URL("./", self.registration.scope).href;
self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll([PAGE, "manifest.webmanifest"])).catch(() => {}));
  self.skipWaiting();
});
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== location.origin || !u.href.startsWith(self.registration.scope)) return;
  if (r.headers.has("range") || /\.(mp3|m4a|wav|ogg|flac|mp4|webm|mov)$/i.test(u.pathname)) return;
  if (r.mode === "navigate") {
    e.respondWith(fetch(r).then(res => {
      if (res.ok) { const c = res.clone(); caches.open(CACHE).then(x => x.put(PAGE, c)); }
      return res;
    }).catch(() => caches.match(PAGE)));
    return;
  }
  e.respondWith(caches.open(CACHE).then(c => c.match(r).then(hit => {
    const net = fetch(r).then(res => { if (res.ok && res.type === "basic") c.put(r, res.clone()); return res; });
    if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
    return net;
  })));
});
