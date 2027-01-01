// SPDX-License-Identifier: AGPL-3.0-or-later

import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { handleSignaling, type Invitation, type InvitationSlot } from "./preview-signaling.ts";
import { localPreviewPath, signalRoute } from "./signal.ts";

const assets = new Map<string, Response>();
const invitations = new Map<string, Invitation>();

function getLocalSlot(id: string): InvitationSlot {
  function getInvitation() {
    const invitation = invitations.get(id);
    return invitation && invitation.expiresAt > Date.now() ? invitation : null;
  }
  return {
    getInvitation,
    createInvitation(invitation) {
      const now = Date.now();
      for (const [key, existing] of invitations) {
        if (existing.expiresAt <= now) {
          invitations.delete(key);
        }
      }
      if (invitations.has(id)) {
        return 409;
      }
      if (invitations.size >= 32) {
        return 429;
      }
      invitations.set(id, invitation);
      return 201;
    },
    saveAnswer(answer) {
      const invitation = getInvitation();
      if (!invitation) {
        return 404;
      }
      if (invitation.answer && invitation.answer.sdp !== answer.sdp) {
        return 409;
      }
      invitation.answer = answer;
      return 204;
    },
  };
}

for (const project of ["connection-test", "1000km"]) {
  const directory = resolve("dist", project);
  if (!existsSync(directory)) continue;
  for (const name of new Bun.Glob("**/*").scanSync({ cwd: directory, onlyFiles: true })) {
    const file = Bun.file(resolve(directory, name));
    const headers = new Headers({ "Cache-Control": "no-cache, no-transform" });
    if (name.endsWith(".webmanifest")) headers.set("Content-Type", "application/manifest+json");
    if (name.endsWith(".wasm")) headers.set("Content-Type", "application/wasm");
    assets.set(`/${project}/${name}`, new Response(file, { headers }));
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
      return handleSignaling(request, new URL(localPreviewPath, url), getLocalSlot);
    }
    if (pathname === "/health") {
      return new Response("OK");
    }
    if (pathname === "/" || pathname === "/connection-test") {
      return new Response(null, { status: 302, headers: { Location: "/connection-test/" } });
    }
    if (pathname === "/1000km") {
      return new Response(null, { status: 302, headers: { Location: "/1000km/" + url.search } });
    }
    const path = pathname.endsWith("/") ? `${pathname}index.html` : pathname;
    return assets.get(path)?.clone() ?? new Response("Not found", { status: 404 });
  },
});

console.log(`Connection test preview: ${server.url}connection-test/`);
console.log(`Game preview: ${server.url}1000km/`);
