// Keeps the app working without internet. FILES and VERSION are filled in by the build (vite.config.ts).
const FILES = self.FILES, VERSION = self.VERSION;
const APP = "app-" + VERSION, ENGINE = "engine-" + self.ENGINE, SHARED = "shared";
const here = (p) => new URL(p, self.registration.scope).href;

self.addEventListener("install", (ev) => {
  ev.waitUntil(caches.open(APP).then((c) => c.addAll(FILES.map((f) => new Request(here(f), { cache: "reload" })))));
});
// a new version waits here until the page says it is a good moment (src/update.ts)
self.addEventListener("message", (ev) => { if (ev.data === "go") self.skipWaiting(); });
self.addEventListener("activate", (ev) => {
  ev.waitUntil((async () => {
    // the last version stays too: another tab may still be running it
    const old = (await caches.keys()).filter((k) => k.startsWith("app-") && k !== APP).slice(-1);
    for (const k of await caches.keys()) if (![APP, ENGINE, SHARED, ...old].includes(k)) await caches.delete(k);
    await self.clients.claim();
  })());
});

// engine threads need a cross-origin isolated page; a plain static host can't send these headers, so they are added here
function isolate(r) {
  if (!r || r.type === "opaque" || r.status === 0 || r.status === 304) return r;
  const h = new Headers(r.headers);
  h.set("Cross-Origin-Opener-Policy", "same-origin");
  h.set("Cross-Origin-Embedder-Policy", "require-corp");
  return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h });
}

// a voice note shared from Telegram or WhatsApp: kept until the page takes it
async function receive(req) {
  const c = await caches.open(SHARED), files = (await req.formData()).getAll("files"), list = [];
  let n = 0;
  for (const f of files) {
    if (typeof f === "string") continue;
    const url = here(`shared/${Date.now()}-${n++}`);
    await c.put(url, new Response(f));
    list.push({ url, name: f.name, type: f.type });
  }
  await c.put(here("shared/list"), new Response(JSON.stringify(list)));
  return Response.redirect(here("./?shared=1"), 303);
}

self.addEventListener("fetch", (ev) => {
  const req = ev.request, url = new URL(req.url), root = new URL(self.registration.scope).pathname;
  if (url.origin !== location.origin || !url.pathname.startsWith(root)) return;
  const path = url.pathname.slice(root.length);
  if (path.startsWith("packs/") || url.searchParams.has("fresh")) return; // big, and kept by the page itself
  if (path === "shared/" && req.method === "POST") { ev.respondWith(receive(req)); return; }
  if (path === "shared/clear") { ev.respondWith(caches.delete(SHARED).then(() => new Response("ok"))); return; }
  if (path.startsWith("shared/")) {
    ev.respondWith(caches.open(SHARED).then((c) => c.match(url.origin + url.pathname)).then((r) => r || new Response("[]")));
    return;
  }
  if (req.method !== "GET") return;
  ev.respondWith((async () => {
    if (path.startsWith("engine/")) {
      const c = await caches.open(ENGINE), hit = await c.match(url.href);
      if (hit) return isolate(hit);
      const r = await fetch(req);
      if (r.ok) await c.put(url.href, r.clone());
      return isolate(r);
    }
    const c = await caches.open(APP);
    const hit = await c.match(req.mode === "navigate" ? here("index.html") : url.href) || await caches.match(url.href);
    return isolate(hit || await fetch(req));
  })());
});
