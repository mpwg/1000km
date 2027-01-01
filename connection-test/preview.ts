// SPDX-License-Identifier: AGPL-3.0-or-later

import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { handleSignaling } from "./preview-signaling.ts";
import { signalRoute } from "./signal.ts";

const directory = resolve("dist/connection-test");
const assets = new Map<string, Response>();

if (existsSync(directory)) {
  for (const name of new Bun.Glob("*").scanSync({ cwd: directory, onlyFiles: true })) {
    const file = Bun.file(resolve(directory, name));
    assets.set(`/connection-test/${name}`, new Response(file));
  }
}

const server = Bun.serve({
  hostname: process.env.CONNECTION_TEST_HOST ?? "127.0.0.1",
  port: Number(process.env.CONNECTION_TEST_PORT ?? 4173),
  maxRequestBodySize: 64_000,
  fetch(request) {
    const url = new URL(request.url);
    const { pathname } = url;
    if (pathname.startsWith(signalRoute)) {
      return handleSignaling(request, url);
    }
    if (pathname === "/health") {
      return new Response("OK");
    }
    if (pathname === "/" || pathname === "/connection-test") {
      return new Response(null, { status: 302, headers: { Location: "/connection-test/" } });
    }
    const path = pathname === "/connection-test/" ? `${pathname}index.html` : pathname;
    return assets.get(path)?.clone() ?? new Response("Not found", { status: 404 });
  },
});

console.log(`Connection test preview: ${server.url}connection-test/`);
