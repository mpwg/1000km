// SPDX-License-Identifier: AGPL-3.0-or-later

import encodeQR from "qr";
import { invitationLifetime, isId, newId, parseSignal, signalRoute, type Signal } from "./signal.ts";

type Invitation = {
  offer: Signal;
  hostKey: string;
  expiresAt: number;
  answer?: Signal;
};

const invitations = new Map<string, Invitation>();
const headers = { "Cache-Control": "no-store" };

function empty(status: number): Response {
  return new Response(null, { status, headers });
}

async function readJsonSignal(request: Request): Promise<Signal | null> {
  if (request.headers.get("Content-Type")?.split(";", 1)[0] !== "application/json") {
    return null;
  }
  return parseSignal(await request.json().catch(() => null));
}

export async function handleSignaling(request: Request, url: URL): Promise<Response> {
  const origin = request.headers.get("Origin");
  if (origin && origin !== url.origin) {
    return empty(403);
  }

  const now = Date.now();
  for (const [id, invitation] of invitations) {
    if (invitation.expiresAt <= now) {
      invitations.delete(id);
    }
  }

  const { method } = request;
  const path = url.pathname.slice(signalRoute.length);
  if (!path) {
    if (method === "GET") {
      return empty(204);
    }
    if (method !== "POST") {
      return empty(405);
    }
    const offer = await readJsonSignal(request);
    if (!offer || offer.type !== "offer" || offer.mode !== "lan") {
      return empty(400);
    }
    if (invitations.has(offer.id)) {
      return empty(409);
    }
    if (invitations.size >= 32) {
      return empty(429);
    }
    const hostKey = newId();
    const join = new URL("/connection-test/", url);
    join.hash = `join=${offer.id}`;
    const image = encodeQR(join.href, "data-url", { border: 4, scale: 8, ecc: "medium" });
    invitations.set(offer.id, { offer, hostKey, expiresAt: now + invitationLifetime });
    return Response.json({ hostKey, image }, { status: 201, headers });
  }

  const [id, action, extra] = path.split("/");
  const invitation = isId(id) && invitations.get(id);
  if (!invitation || extra !== undefined) {
    return empty(404);
  }
  if (action === "answer" && method === "GET") {
    if (request.headers.get("Authorization") !== `Bearer ${invitation.hostKey}`) {
      return empty(403);
    }
    return invitation.answer ? Response.json(invitation.answer, { headers }) : empty(204);
  }
  if (action !== undefined) {
    return empty(404);
  }
  if (method === "GET") {
    return invitation.answer ? empty(410) : Response.json(invitation.offer, { headers });
  }
  if (method === "PUT") {
    const answer = await readJsonSignal(request);
    if (!answer || answer.type !== "answer" || answer.id !== id || answer.mode !== invitation.offer.mode) {
      return empty(400);
    }
    if (invitation.answer && invitation.answer.sdp !== answer.sdp) {
      return empty(409);
    }
    invitation.answer = answer;
    return empty(204);
  }
  return empty(405);
}
