// SPDX-License-Identifier: AGPL-3.0-or-later

import { expect, test } from "@playwright/test";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const base = "https://games.gehri.xyz/1000km/";
const directory = resolve("dist/1000km");

function createWorker() {
  const files = new Map(
    readdirSync(directory).map((name) => [
      "/1000km/" + name,
      readFileSync(resolve(directory, name)),
    ]),
  );
  return new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      scriptPath: resolve("dist/worker/worker.js"),
      compatibilityDate: "2026-12-29",
      durableObjects: { INVITATIONS: { className: "QrInvitation", useSQLite: true } },
      serviceBindings: {
        ASSETS: (request) => {
          const path = new URL(request.url).pathname;
          // Simulate stale assets retained during a rollout.
          if (path.includes("connection-test")) return new Response("Obsolete probe");
          const bytes = files.get(path);
          if (!bytes) return new Response(null, { status: 404 });
          return new Response(request.method === "HEAD" ? null : bytes, {
            headers: { "Content-Type": "application/octet-stream" },
          });
        },
      },
    }),
  );
}

test.skip(
  ({ browserName }) => browserName !== "chromium",
  "The Worker runtime is independent of the browser engine.",
);

test("the production game serves every build file with the right cache and media type", async () => {
  const worker = createWorker();
  const types: Record<string, string> = {
    html: "text/html",
    js: "text/javascript",
    css: "text/css",
    wasm: "application/wasm",
    webmanifest: "application/manifest+json",
    png: "image/png",
    txt: "text/plain",
    LICENSE: "text/plain",
  };
  const fresh = new Set([
    "index.html",
    "sw.js",
    "LICENSE",
    "THIRD-PARTY.txt",
    "icon-192.png",
    "icon-512.png",
  ]);
  try {
    for (const name of readdirSync(directory)) {
      const request = await worker.dispatchFetch(base + name);
      expect(request.status, name).toBe(200);
      expect(request.headers.get("Content-Type")?.split(";")[0], name).toBe(
        types[name.split(".").at(-1)!],
      );
      expect(request.headers.get("Cache-Control"), name).toBe(
        fresh.has(name)
          ? "no-cache, no-transform"
          : "public, max-age=31536000, immutable, no-transform",
      );
      expect(request.headers.get("X-Robots-Tag"), name).toBeNull();
      expect(
        Buffer.from(await request.arrayBuffer()).equals(readFileSync(resolve(directory, name))),
        name,
      ).toBe(true);
    }
    const root = await worker.dispatchFetch(base + "?from=shelf");
    expect(root.headers.get("Cache-Control")).toBe("no-cache, no-transform");
    expect(await root.text()).toBe(readFileSync(resolve(directory, "index.html"), "utf8"));
    const head = await worker.dispatchFetch(base, { method: "HEAD" });
    expect(head.status).toBe(200);
    expect(await head.text()).toBe("");
    expect((await worker.dispatchFetch(base, { method: "POST" })).status).toBe(405);
    expect((await worker.dispatchFetch(base + "missing.wasm")).status).toBe(404);
  } finally {
    await worker.dispose();
  }
});

test("the production worker retires the probe and all its subpaths", async () => {
  const worker = createWorker();
  try {
    for (const suffix of [
      "",
      "/",
      "/index.html",
      "/old.js",
      "/_signal/",
      "/_signal/0123456789abcdef0123456789abcdef",
    ]) {
      const response = await worker.dispatchFetch(base + "connection-test" + suffix);
      expect([404, 410], suffix).toContain(response.status);
    }
    expect(
      (await worker.dispatchFetch(base + "connection-test/_signal/", { method: "POST" })).status,
    ).toBe(404);
  } finally {
    await worker.dispose();
  }
});

test("the hosted worker shares an internet invitation across isolated requests", async () => {
  const worker = createWorker();
  const api = `${base}_signal/`;
  const id = "0123456789abcdef0123456789abcdef";
  const offer = { version: 1, id, type: "offer", mode: "internet", sdp: "v=0\r\ns=offer\r\n" };
  const answer = { ...offer, type: "answer", sdp: "v=0\r\ns=answer\r\n" };
  const headers = { "Content-Type": "application/json", Origin: new URL(base).origin };
  try {
    const created = await worker.dispatchFetch(api, {
      method: "POST",
      headers,
      body: JSON.stringify(offer),
    });
    expect(created.status).toBe(201);
    const { hostKey, image } = (await created.json()) as { hostKey: string; image: string };
    expect(image).toMatch(/^data:image\//);
    expect(await (await worker.dispatchFetch(`${api}${id}`)).json()).toEqual(offer);
    expect((await worker.dispatchFetch(`${api}${id}/answer`)).status).toBe(403);
    const pollHeaders = { Authorization: `Bearer ${hostKey}` };
    expect(
      (await worker.dispatchFetch(`${api}${id}/answer`, { headers: pollHeaders })).status,
    ).toBe(204);
    const accepted = await worker.dispatchFetch(`${api}${id}`, {
      method: "PUT",
      headers,
      body: JSON.stringify(answer),
    });
    expect(accepted.status).toBe(204);
    expect((await worker.dispatchFetch(`${api}${id}`)).status).toBe(410);
    const delivered = await worker.dispatchFetch(`${api}${id}/answer`, { headers: pollHeaders });
    expect(delivered.headers.get("Cache-Control")).toBe("no-store");
    expect(await delivered.json()).toEqual(answer);
    const second = await worker.dispatchFetch(`${api}${id}`, {
      method: "PUT",
      headers,
      body: JSON.stringify({ ...answer, sdp: "v=0\r\ns=other\r\n" }),
    });
    expect(second.status).toBe(409);
    expect((await worker.dispatchFetch("https://games.gehri.xyz/")).status).toBe(404);
  } finally {
    await worker.dispose();
  }
});
