// Babak notebook: opens at once (also offline) from this device; a newer version is fetched from the web page in the background.
const VERSION = "164b7ddf5333";
const CACHE = "babak-web-" + VERSION;
const SHELL = ["./", "manifest.webmanifest", "icon-192.png", "icon-512.png", "apple-touch-icon.png"];
// libraries and learner languages (files next to the page): fetched once, kept across app versions
const KEEP = ["lib-pdfjs.js?v=9fab0c910b", "lib-pdfjs-worker.js?v=bc0d1b88ea", "lib-jszip.js?v=acc7e41455", "lib-h2c.js?v=b507744e7a", "lib-marked.js?v=c1c583b799", "lang-ar.js?v=478aa84fb6", "lang-tr.js?v=45015e7932", "lang-uk.js?v=0ea326b066", "lang-en.js?v=c05a1edbdc", "lang-de.js?v=3c1bac1080", "bd-fa.js?v=6f8a9d9c09", "bd-en.js?v=80b03aac9a", "bd-de.js?v=e44498ca02", "bd-ar.js?v=a76c584d21", "bd-tr.js?v=e52f7d1867", "bd-uk.js?v=1b7b98a458"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => caches.open("babak-lib")).then((c) => Promise.all(KEEP.map((u) => c.match(u).then((h) => h || c.add(u)).catch(() => {}))))); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("babak-web-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("message", (e) => { if (e.data === "skipWaiting") self.skipWaiting(); });
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method === "POST" && url.origin === location.origin && url.pathname.endsWith("/share-target")) {
    // a file or text shared from another app: keep it for the page, then open the notebook
    e.respondWith((async () => {
      const scope = self.registration.scope;
      try {
        const fd = await e.request.formData(), c = await caches.open("babak-share"), meta = { title: fd.get("title") || "", text: fd.get("text") || "", url: fd.get("url") || "", files: [] };
        let i = 0;
        for (const f of fd.getAll("files")) {
          if (!f || typeof f === "string" || !f.size) continue;
          const key = scope + "__share/" + (i++);
          await c.put(key, new Response(f, { headers: { "content-type": f.type || "application/octet-stream" } }));
          meta.files.push({ key, name: f.name || ("file-" + i), type: f.type || "" });
        }
        await c.put("meta", new Response(JSON.stringify(meta), { headers: { "content-type": "application/json" } }));
      } catch (err) {}
      return Response.redirect(scope + "?share=1", 303);
    })());
    return;
  }
  if (e.request.method !== "GET" || url.origin !== location.origin) return; // Google sign-in and Drive always go straight to Google
  const scope = new URL(self.registration.scope);
  const rel = url.pathname.slice(scope.pathname.length);
  if (rel === "gconfig.json") return; // always fresh
  if (rel === "" || rel === "index.html" || (e.request.mode === "navigate" && !/\.html$/.test(rel))) {
    e.respondWith(caches.open(CACHE).then(async (c) => {
      const hit = await c.match("./");
      const net = fetch(e.request, { cache: "no-cache" }).then((r) => { if (r.ok && r.type === "basic") c.put("./", r.clone()); return r; });
      if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
      return net;
    }));
    return;
  }
  if (/^(lib-[\w-]+|lang-[a-z]{2}|bd-[a-z]{2})\.js$/.test(rel)) {
    e.respondWith(caches.open("babak-lib").then(async (c) => {
      const hit = await c.match(e.request); if (hit) return hit;
      const r = await fetch(e.request);
      if (r.ok) { const ks = await c.keys(); await Promise.all(ks.filter((k) => new URL(k.url).pathname === url.pathname).map((k) => c.delete(k))); await c.put(e.request, r.clone()); }
      return r;
    }).catch(() => fetch(e.request)));
    return;
  }
  if (/^wz-(\d+|ar|tr|uk|en|de)\.json$/.test(rel)) {
    // vocabulary data: kept in its own cache across app versions, replaced when its ?v= stamp changes
    e.respondWith(caches.open("babak-wz").then(async (c) => {
      const hit = await c.match(e.request); if (hit) return hit;
      const r = await fetch(e.request);
      if (r.ok) { const ks = await c.keys(); await Promise.all(ks.filter((k) => new URL(k.url).pathname === url.pathname).map((k) => c.delete(k))); await c.put(e.request, r.clone()); }
      return r;
    }).catch(() => fetch(e.request)));
    return;
  }
  e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request)));
});
