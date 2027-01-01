// SPDX-License-Identifier: AGPL-3.0-or-later

declare const __ASSETS__: Record<string, string>, __CACHE_ID__: string;
const worker = self as unknown as ServiceWorkerGlobalScope;
const base = new URL(worker.registration.scope);
const assets = new Map(
  Object.entries(__ASSETS__).map(([name, hash]) => [new URL(name, base).href, hash]),
);
const cacheName = "1000km:assets:" + __CACHE_ID__;
let firstInstall = false;

async function download(cache: Cache, href: string, digest: string) {
  const response = await fetch(href, {
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(20_000),
  });
  if (response.status !== 200) throw new Error("Incomplete download");
  const bytes = await response.clone().arrayBuffer();
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  const actual = Array.from(hash, (byte) => byte.toString(16).padStart(2, "0")).join("");
  if (actual !== digest) throw new Error("Asset integrity check failed");
  await cache.put(href, response.clone());
  return response;
}

async function fill(cache: Cache, existing: readonly Request[] = []) {
  const cached = new Set(existing.map((request) => request.url));
  const missing = [...assets].filter(([href]) => !cached.has(href));
  await Promise.all(missing.map(([href, digest]) => download(cache, href, digest)));
}

async function install() {
  firstInstall = !worker.registration.active;
  const cache = await caches.open(cacheName);
  try {
    await fill(cache);
  } catch (error) {
    await caches.delete(cacheName);
    throw error;
  }
}

worker.addEventListener("install", (event) => event.waitUntil(install()));

worker.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      // Keep the previous shell for in-flight requests and never touch other games.
      const older = (await caches.keys()).filter(
        (name) => /^1000km:assets:[0-9a-f]{64}$/.test(name) && name !== cacheName,
      );
      await Promise.all(older.slice(0, -1).map((name) => caches.delete(name)));
      if (firstInstall) await worker.clients.claim();
    })(),
  );
});

function isRoot(url: URL) {
  return (
    url.origin === base.origin &&
    (url.pathname === base.pathname || url.pathname === base.pathname + "index.html")
  );
}

async function gameClients() {
  const clients = await worker.clients.matchAll({ type: "window", includeUncontrolled: true });
  return clients.filter((client) => isRoot(new URL(client.url)));
}

function canReload(client: WindowClient): Promise<boolean> {
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    const timeout = setTimeout(() => finish(false), 3_000);
    function finish(ready: boolean) {
      clearTimeout(timeout);
      port1.close();
      resolve(ready);
    }
    port1.onmessage = (event) => finish(event.data === true);
    client.postMessage("1000km:prepare", [port2]);
  });
}

async function prepareUpdate() {
  const participants = await gameClients();
  if (!(await Promise.all(participants.map(canReload))).every(Boolean)) return;
  const ids = new Set(participants.map((client) => client.id));
  if ((await gameClients()).every((client) => ids.has(client.id))) await worker.skipWaiting();
}

worker.addEventListener("message", (event) => {
  if (event.data === "prepare") event.waitUntil(prepareUpdate());
  if (event.data === "1000km:verify") {
    event.waitUntil(
      (async () => {
        try {
          const cache = await caches.open(cacheName);
          await fill(cache, await cache.keys());
          event.source?.postMessage("1000km:ready");
        } catch {
          event.source?.postMessage("1000km:incomplete");
        }
      })(),
    );
  }
});

worker.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  const href = isRoot(url) ? base.href : url.href;
  const digest = assets.get(href);
  if (!digest) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(cacheName);
      const cached = await cache.match(href);
      if (cached) return cached;
      if (href === base.href) {
        // Storage pressure can evict data without unregistering the worker.
        // Keep serving available assets if offline repair has to wait.
        await fill(cache, await cache.keys()).catch(() => undefined);
      }
      return (await cache.match(href)) ?? download(cache, href, digest);
    })(),
  );
});
