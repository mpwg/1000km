// SPDX-License-Identifier: AGPL-3.0-or-later

import { DurableObject } from "cloudflare:workers";
import {
  handleSignaling,
  type Invitation,
  type InvitationSlot,
} from "../connection-test/preview-signaling.ts";
import {
  gamePath,
  hostedPreviewPath,
  signalSegment,
  type Signal,
} from "../connection-test/signal.ts";

type Env = {
  ASSETS: Fetcher;
  INVITATIONS: DurableObjectNamespace<QrInvitation>;
};

const mediaTypes = new Map([
  ["html", "text/html; charset=utf-8"],
  ["js", "text/javascript; charset=utf-8"],
  ["css", "text/css; charset=utf-8"],
  ["webmanifest", "application/manifest+json"],
  ["wasm", "application/wasm"],
  ["png", "image/png"],
  ["svg", "image/svg+xml"],
  ["webp", "image/webp"],
  ["woff2", "font/woff2"],
  ["txt", "text/plain; charset=utf-8"],
  ["LICENSE", "text/plain; charset=utf-8"],
]);

const fingerprinted = /-[a-z0-9]{8,64}\.(?:js|css|wasm|webmanifest|png|svg|webp|woff2)$/i;

export class QrInvitation extends DurableObject<Env> implements InvitationSlot {
  getInvitation(): Invitation | null {
    const invitation = this.ctx.storage.kv.get<Invitation>("invitation");
    return invitation && invitation.expiresAt > Date.now() ? invitation : null;
  }

  async createInvitation(invitation: Invitation): Promise<201 | 409> {
    if (this.getInvitation()) {
      return 409;
    }
    this.ctx.storage.kv.put("invitation", invitation);
    await this.ctx.storage.setAlarm(invitation.expiresAt);
    return 201;
  }

  saveAnswer(answer: Signal): 204 | 404 | 409 {
    const invitation = this.getInvitation();
    if (!invitation) {
      return 404;
    }
    if (invitation.answer && invitation.answer.sdp !== answer.sdp) {
      return 409;
    }
    this.ctx.storage.kv.put("invitation", { ...invitation, answer });
    return 204;
  }

  alarm(): void {
    if (!this.getInvitation()) {
      this.ctx.storage.kv.delete("invitation");
    }
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    if (
      !path.startsWith(gamePath) ||
      path === hostedPreviewPath.slice(0, -1) ||
      path.startsWith(hostedPreviewPath)
    ) {
      return new Response("Not found", { status: 404 });
    }
    if (path.startsWith(gamePath + signalSegment)) {
      return handleSignaling(request, new URL(gamePath, url), (id) =>
        env.INVITATIONS.getByName(id),
      );
    }
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response(null, { status: 405 });
    }

    if (path === gamePath) url.pathname += "index.html";
    const asset = await env.ASSETS.fetch(new Request(url, request));
    if (!asset.ok && asset.status !== 304) return asset;
    const headers = new Headers(asset.headers);
    const name = url.pathname.slice(gamePath.length);
    const mediaType = mediaTypes.get(name.slice(name.lastIndexOf(".") + 1));
    if (mediaType) headers.set("Content-Type", mediaType);
    headers.delete("X-Robots-Tag");
    headers.set(
      "Cache-Control",
      fingerprinted.test(name)
        ? "public, max-age=31536000, immutable, no-transform"
        : "no-cache, no-transform",
    );
    return new Response(asset.body, { status: asset.status, headers });
  },
} satisfies ExportedHandler<Env>;
