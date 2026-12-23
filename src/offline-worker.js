// The verified build supplies a digest for each reader file.
const scope = self.registration.scope;
const prefix = "edm-reader:" + scope + "|";
const cacheName = prefix + BUILD_ID;
const files = new Map(
  Object.entries(DIGESTS).map(([file, integrity]) => [new URL(file, scope).href, integrity]),
);

async function saveReader() {
  const cache = await caches.open(cacheName);
  await cache.addAll([...files].map(([url, integrity]) =>
    new Request(url, { integrity, cache: "no-store", redirect: "error" }),
  ));
}

// Check the active worker’s own list, even when an older tab asks.
self.addEventListener("message", (event) => {
  const [port] = event.ports;
  if (!port || !["check-reader", "repair-reader"].includes(event.data)) return;
  event.waitUntil((async () => {
    try {
      if (event.data === "repair-reader") await saveReader();
      const entries = await Promise.all([...files.keys()].map((url) =>
        caches.match(url, { cacheName }),
      ));
      port.postMessage(entries.every(Boolean));
    } catch {
      port.postMessage(false);
    }
  })());
});

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    try {
      await saveReader();
    } catch (error) {
      await caches.delete(cacheName);
      throw error;
    }
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys())
      if (name.startsWith(prefix) && name !== cacheName) await caches.delete(name);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const [path] = request.url.split("#");
  const url = path === scope ? scope + "index.html" : path;
  if (request.method !== "GET" || !files.has(url)) return;
  // Respect HTTP errors and withdrawals. Only a network failure uses the copy.
  event.respondWith(fetch(request, { cache: "no-store" }).catch(async (error) => {
    const copy = await caches.match(url, { cacheName });
    if (!copy) throw error;
    return copy;
  }));
});
