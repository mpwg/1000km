// SPDX-License-Identifier: AGPL-3.0-or-later

import { createPeer, gather } from "../connection-test/rtc.ts";
import {
  hostedPreviewPath,
  invitationLifetime,
  isId,
  newId,
  parseSignal,
  signalRoute,
  signalSegment,
  type Mode,
  type Signal,
} from "../connection-test/signal.ts";

export type Link = {
  send: (message: unknown) => void;
  close: () => void;
};

type Reason = "closed" | "expired" | "failed";
export type Hooks = {
  open: () => void;
  message: (value: unknown) => void;
  close: (reason: Reason) => void;
};

const endpoint =
  location.hostname === "games.gehri.xyz" ? hostedPreviewPath + signalSegment : signalRoute;
const label = "1000km";

function invitationId(url: string): string | null {
  const link = URL.parse(url, location.href);
  if (!link || link.origin !== location.origin) return null;
  const id = new URLSearchParams(link.hash.slice(1)).get("join");
  return isId(id) ? id : null;
}

export function hasInvite(url: string): boolean {
  return invitationId(url) !== null;
}

function directSignal(data: unknown, id: string, type: Signal["type"]): Signal {
  const signal = parseSignal(data);
  if (signal?.id !== id || signal.type !== type || /\btyp\s+relay\b/i.test(signal.sdp)) {
    throw new Error("Expected a direct connection");
  }
  return signal;
}

class DirectLink implements Link {
  private readonly controller = new AbortController();
  private peer?: RTCPeerConnection;
  private channel?: RTCDataChannel;
  private deadline?: number;

  constructor(private readonly hooks: Hooks) {
    this.armDeadline();
  }

  private armDeadline(delay = 24_000, reason: Reason = "failed") {
    window.clearTimeout(this.deadline);
    this.deadline = window.setTimeout(() => this.close(reason), delay);
  }

  close(reason: Reason = "closed") {
    if (this.controller.signal.aborted) return;
    this.controller.abort();
    window.clearTimeout(this.deadline);
    const peer = this.peer;
    if (peer && this.channel?.readyState === "open" && reason === "closed") {
      // Let SCTP deliver queued messages and the channel close before ICE stops.
      const deadline = window.setTimeout(() => peer.close(), 1000);
      this.channel.addEventListener(
        "close",
        () => {
          window.clearTimeout(deadline);
          peer.close();
        },
        { once: true },
      );
      this.channel.close();
    } else {
      peer?.close();
    }
    this.hooks.close(reason);
  }

  send(message: unknown) {
    if (this.channel?.readyState !== "open") return;
    try {
      this.channel.send(JSON.stringify(message));
    } catch {
      this.close("failed");
    }
  }

  private watch(channel: RTCDataChannel) {
    this.channel = channel;
    const { signal } = this.controller;
    channel.addEventListener("close", () => this.close(), { signal });
    channel.addEventListener("error", () => this.close("failed"), { signal });
    channel.addEventListener(
      "message",
      ({ data }) => {
        if (typeof data !== "string" || data.length > 64_000) return;
        let value: unknown;
        try {
          value = JSON.parse(data);
        } catch {
          return;
        }
        this.hooks.message(value);
      },
      { signal },
    );
    const opened = () => {
      window.clearTimeout(this.deadline);
      this.hooks.open();
    };
    if (channel.readyState === "open") opened();
    else channel.addEventListener("open", opened, { once: true, signal });
  }

  private connect(mode: Mode) {
    this.controller.signal.throwIfAborted();
    const peer = createPeer(mode);
    this.peer = peer;
    peer.addEventListener(
      "connectionstatechange",
      () => {
        if (peer.connectionState === "failed") this.close("failed");
        if (this.channel?.readyState !== "open") return;
        if (peer.connectionState === "disconnected") this.armDeadline(3000, "closed");
        if (peer.connectionState === "connected") window.clearTimeout(this.deadline);
      },
      { signal: this.controller.signal },
    );
    return peer;
  }

  private async request(path: string, init?: RequestInit): Promise<Response> {
    const response = await fetch(endpoint + path, {
      cache: "no-store",
      redirect: "error",
      signal: this.controller.signal,
      ...init,
    });
    if (path && [404, 409, 410].includes(response.status)) this.close("expired");
    if (!response.ok) throw new Error("Signaling failed");
    return response;
  }

  private publish(signal: Signal) {
    const inviting = signal.type === "offer";
    return this.request(inviting ? "" : signal.id, {
      method: inviting ? "POST" : "PUT",
      body: JSON.stringify(signal),
      headers: { "Content-Type": "application/json" },
    });
  }

  async offer(mode: Mode, ready: (url: string) => void) {
    const id = newId();
    const peer = this.connect(mode);
    this.watch(peer.createDataChannel(label));
    const sdp = await gather(peer, await peer.createOffer(), mode);
    const response = await this.publish({ version: 1, mode, id, type: "offer", sdp });
    const { hostKey } = await response.json();
    if (!isId(hostKey)) throw new Error("Missing host key");
    const link = new URL("./", location.href);
    link.hash = `join=${id}`;
    this.controller.signal.throwIfAborted();
    this.armDeadline(invitationLifetime, "expired");
    ready(link.href);

    while (!this.controller.signal.aborted) {
      const result = await this.request(`${id}/answer`, {
        headers: { Authorization: `Bearer ${hostKey}` },
      });
      if (result.status === 204) {
        await new Promise<void>((resolve) => window.setTimeout(resolve, 500));
        continue;
      }
      const answer = directSignal(await result.json(), id, "answer");
      if (answer.mode !== mode) throw new Error("Network mode mismatch");
      this.controller.signal.throwIfAborted();
      this.armDeadline();
      await peer.setRemoteDescription({ type: "answer", sdp: answer.sdp });
      return;
    }
  }

  async answer(url: string) {
    const id = invitationId(url);
    if (!id) throw new Error("Invalid invitation");
    const response = await this.request(id);
    const offer = directSignal(await response.json(), id, "offer");
    const peer = this.connect(offer.mode);
    peer.addEventListener(
      "datachannel",
      ({ channel }) => {
        if (channel.label !== label || this.channel) channel.close();
        else this.watch(channel);
      },
      { signal: this.controller.signal },
    );
    await peer.setRemoteDescription({ type: "offer", sdp: offer.sdp });
    const sdp = await gather(peer, await peer.createAnswer(), offer.mode);
    await this.publish({ version: 1, mode: offer.mode, id, type: "answer", sdp });
  }
}

export function invite(mode: Mode, ready: (url: string) => void, hooks: Hooks): Link {
  const link = new DirectLink(hooks);
  void link.offer(mode, ready).catch(() => link.close("failed"));
  return link;
}

export function join(url: string, hooks: Hooks): Link {
  const link = new DirectLink(hooks);
  void link.answer(url).catch(() => link.close("failed"));
  return link;
}
