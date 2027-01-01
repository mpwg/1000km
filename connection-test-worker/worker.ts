// SPDX-License-Identifier: AGPL-3.0-or-later

import { DurableObject } from "cloudflare:workers";
import { handleSignaling, type Invitation, type InvitationSlot } from "../connection-test/preview-signaling.ts";
import { hostedPreviewPath, signalSegment, type Signal } from "../connection-test/signal.ts";

type Env = {
  ASSETS: Fetcher;
  INVITATIONS: DurableObjectNamespace<QrInvitation>;
};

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
    if (!url.pathname.startsWith(hostedPreviewPath)) {
      return new Response("Not found", { status: 404 });
    }
    if (url.pathname.startsWith(hostedPreviewPath + signalSegment)) {
      return handleSignaling(request, new URL(hostedPreviewPath, url), (id) => env.INVITATIONS.getByName(id));
    }
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response(null, { status: 405 });
    }

    const entry = url.pathname === hostedPreviewPath;
    if (entry) {
      url.pathname += "index.html";
    }
    const asset = await env.ASSETS.fetch(new Request(url, request));
    const headers = new Headers(asset.headers);
    headers.set("X-Robots-Tag", "noindex");
    if (entry) {
      headers.set("Cache-Control", "no-store");
    }
    return new Response(asset.body, { status: asset.status, headers });
  },
} satisfies ExportedHandler<Env>;
