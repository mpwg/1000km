// SPDX-License-Identifier: AGPL-3.0-or-later

import { expect, test } from "@playwright/test";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";
import { resolve } from "node:path";

test("the hosted worker shares an internet invitation across isolated requests", async ({ browserName }) => {
  test.skip(browserName !== "chromium", "This check uses the Workers runtime rather than a browser engine.");
  const worker = new Miniflare(convertV4MiniflareOptions({
    modules: true,
    scriptPath: resolve("dist/worker/worker.js"),
    compatibilityDate: "2026-12-29",
    durableObjects: { INVITATIONS: { className: "QrInvitation", useSQLite: true } },
    serviceBindings: { ASSETS: () => new Response("Preview assets") },
  }));
  const base = "https://games.gehri.xyz/1000km/connection-test/";
  const api = `${base}_signal/`;
  const id = "0123456789abcdef0123456789abcdef";
  const offer = { version: 1, id, type: "offer", mode: "internet", sdp: "v=0\r\ns=offer\r\n" };
  const answer = { ...offer, type: "answer", sdp: "v=0\r\ns=answer\r\n" };
  const headers = { "Content-Type": "application/json", Origin: new URL(base).origin };
  try {
    expect(await (await worker.dispatchFetch(base)).text()).toBe("Preview assets");
    const created = await worker.dispatchFetch(api, { method: "POST", headers, body: JSON.stringify(offer) });
    expect(created.status).toBe(201);
    const { hostKey, image } = await created.json() as { hostKey: string; image: string };
    expect(image).toMatch(/^data:image\//);
    expect(await (await worker.dispatchFetch(`${api}${id}`)).json()).toEqual(offer);
    expect((await worker.dispatchFetch(`${api}${id}/answer`)).status).toBe(403);
    const pollHeaders = { Authorization: `Bearer ${hostKey}` };
    expect((await worker.dispatchFetch(`${api}${id}/answer`, { headers: pollHeaders })).status).toBe(204);
    const accepted = await worker.dispatchFetch(`${api}${id}`, {
      method: "PUT", headers, body: JSON.stringify(answer),
    });
    expect(accepted.status).toBe(204);
    expect((await worker.dispatchFetch(`${api}${id}`)).status).toBe(410);
    const delivered = await worker.dispatchFetch(`${api}${id}/answer`, { headers: pollHeaders });
    expect(delivered.headers.get("Cache-Control")).toBe("no-store");
    expect(await delivered.json()).toEqual(answer);
    const second = await worker.dispatchFetch(`${api}${id}`, {
      method: "PUT", headers, body: JSON.stringify({ ...answer, sdp: "v=0\r\ns=other\r\n" }),
    });
    expect(second.status).toBe(409);
    expect((await worker.dispatchFetch("https://games.gehri.xyz/")).status).toBe(404);
  } finally {
    await worker.dispose();
  }
});
