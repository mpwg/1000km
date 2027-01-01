// SPDX-License-Identifier: AGPL-3.0-or-later

import { parseSignal, type Mode, type Signal } from "./signal.ts";

type CandidateStats = RTCStats & { candidateType?: RTCIceCandidateType };

export function signalLink(url: URL, signal: Signal): string {
  const link = new URL(url);
  link.hash = new URLSearchParams({ signal: JSON.stringify(signal) }).toString();
  return link.href;
}

export function readSignal(value: string): Signal | null {
  if (value.length > 64_000) {
    return null;
  }
  try {
    const url = new URL(value.trim(), location.href);
    if (url.protocol !== "http:" && url.protocol !== "https:" && url.protocol !== "file:") {
      return null;
    }
    const raw = new URLSearchParams(url.hash.slice(1)).get("signal");
    if (!raw) {
      return null;
    }
    return parseSignal(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function createPeer(mode: Mode): RTCPeerConnection {
  return new RTCPeerConnection({
    iceServers: mode === "internet" ? [{ urls: "stun:stun.l.google.com:19302" }] : [],
  });
}

export async function gather(
  peer: RTCPeerConnection,
  description: RTCSessionDescriptionInit,
  mode: Mode,
): Promise<string> {
  await peer.setLocalDescription(description);
  if (peer.iceGatheringState !== "complete") {
    await new Promise<void>((resolve, reject) => {
      const finish = (error?: Error) => {
        window.clearTimeout(timeout);
        peer.removeEventListener("icegatheringstatechange", check);
        peer.removeEventListener("signalingstatechange", check);
        error ? reject(error) : resolve();
      };
      const check = () => {
        if (peer.signalingState === "closed") {
          finish(new Error("Connection closed"));
        } else if (peer.iceGatheringState === "complete") {
          finish();
        }
      };
      // Some engines report usable candidates but leave gathering open.
      const timeout = window.setTimeout(finish, mode === "lan" ? 2800 : 10_000);
      peer.addEventListener("icegatheringstatechange", check);
      peer.addEventListener("signalingstatechange", check);
      check();
    });
  }
  const sdp = peer.localDescription?.sdp;
  if (!sdp?.includes("\na=candidate:")) {
    throw new Error("No ICE candidates gathered");
  }
  return sdp;
}

export async function selectedPath(peer: RTCPeerConnection): Promise<string | null> {
  const stats = await peer.getStats();
  const entries = Array.from(stats.values()) as RTCStats[];
  const transport = entries.find((entry): entry is RTCTransportStats => entry.type === "transport");
  const pair = transport?.selectedCandidatePairId
    ? stats.get(transport.selectedCandidatePairId) as RTCIceCandidatePairStats | undefined
    : entries.filter((entry): entry is RTCIceCandidatePairStats => entry.type === "candidate-pair")
      .find((entry) => entry.nominated && entry.state === "succeeded");
  if (!pair) {
    return null;
  }
  const local = pair.localCandidateId && (stats.get(pair.localCandidateId) as CandidateStats | undefined);
  const remote = pair.remoteCandidateId && (stats.get(pair.remoteCandidateId) as CandidateStats | undefined);
  if (!local || !remote || !local.candidateType || !remote.candidateType) {
    return null;
  }
  return `${local.candidateType} → ${remote.candidateType}`;
}
