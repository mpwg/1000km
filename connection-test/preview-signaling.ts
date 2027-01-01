// SPDX-License-Identifier: AGPL-3.0-or-later

import encodeQR from "qr";
import { invitationLifetime, isId, newId, parseSignal, signalSegment, type Signal } from "./signal.ts";

export type Invitation = {
  offer: Signal;
  hostKey: string;
  expiresAt: number;
  answer?: Signal;
};

export interface InvitationSlot {
  getInvitation(): Promise<Invitation | null> | Invitation | null;
  createInvitation(value: Invitation): Promise<201 | 409 | 429> | 201 | 409 | 429;
  saveAnswer(answer: Signal): Promise<204 | 404 | 409> | 204 | 404 | 409;
}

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

export async function handleSignaling(
  request: Request,
  page: URL,
  getSlot: (id: string) => InvitationSlot,
): Promise<Response> {
  const origin = request.headers.get("Origin");
  if (origin && origin !== page.origin) {
    return empty(403);
  }

  const { method } = request;
  const path = new URL(request.url).pathname.slice(new URL(signalSegment, page).pathname.length);
  if (!path) {
    if (method === "GET") {
      return empty(204);
    }
    if (method !== "POST") {
      return empty(405);
    }
    const offer = await readJsonSignal(request);
    if (!offer || offer.type !== "offer") {
      return empty(400);
    }
    const hostKey = newId();
    const saved = await getSlot(offer.id).createInvitation({ offer, hostKey, expiresAt: Date.now() + invitationLifetime });
    if (saved !== 201) {
      return empty(saved);
    }
    const join = new URL(page);
    join.hash = `join=${offer.id}`;
    const image = encodeQR(join.href, "data-url", { border: 4, scale: 8, ecc: "medium" });
    return Response.json({ hostKey, image }, { status: 201, headers });
  }

  const [id, action, extra] = path.split("/");
  if (!isId(id) || extra !== undefined) {
    return empty(404);
  }
  const slot = getSlot(id);
  const invitation = await slot.getInvitation();
  if (!invitation) {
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
    return empty(await slot.saveAnswer(answer));
  }
  return empty(405);
}
