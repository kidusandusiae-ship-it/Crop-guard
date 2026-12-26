/* CropGuard Service Worker — enables full offline use after first load */
const CACHE_NAME = "cropguard-v6";
const MODEL_CACHE = "cropguard-models-v1";

const APP_SHELL = [
  "/",
  "/index.html",
  "/styles.css",
  "/app.js",
  "/manifest.webmanifest",
  "/icon.svg",
  "/data/diseases.json",
  "/data/diseases_am.json",
  "/models/plantvillage-mobilenetv3/class_names.json",
  "/models/plantvillage-mobilenetv3/model_meta.json",
  "/vendor/ort/ort.wasm.min.js",
];

const HEAVY_ASSETS = [
  "/models/plantvillage-mobilenetv3/model_single.onnx",
  "/vendor/ort/ort-wasm-simd-threaded.wasm",
  "/vendor/ort/ort-wasm-simd-threaded.mjs",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== CACHE_NAME && k !== MODEL_CACHE)
          .map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);

  if (url.pathname.startsWith("/api/")) return;
  if (req.method !== "GET" || url.origin !== self.location.origin) return;

  const isHeavy = HEAVY_ASSETS.some((p) => url.pathname === p);
  if (isHeavy) {
    event.respondWith(
      caches.open(MODEL_CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const resp = await fetch(req);
        if (resp && resp.ok) cache.put(req, resp.clone());
        return resp;
      })
    );
    return;
  }

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const hit = await cache.match(req);
      const network = fetch(req)
        .then((resp) => {
          if (resp && resp.ok) cache.put(req, resp.clone());
          return resp;
        })
        .catch(() => hit);
      return hit || network;
    })
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "PRECACHE_MODEL") {
    event.waitUntil(
      caches.open(MODEL_CACHE).then(async (cache) => {
        for (const path of HEAVY_ASSETS) {
          const hit = await cache.match(path);
          if (!hit) {
            const resp = await fetch(path);
            if (resp && resp.ok) await cache.put(path, resp);
          }
        }
        if (event.source) {
          event.source.postMessage({ type: "PRECACHE_DONE" });
        }
      })
    );
  }
});
