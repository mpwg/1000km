// SPDX-License-Identifier: AGPL-3.0-or-later

export type Mode = "lan" | "internet";

export type Signal = {
  version: 1;
  mode: Mode;
  id: string;
  type: "offer" | "answer";
  sdp: string;
};

export const signalSegment = "_signal/";
export const localPreviewPath = "/connection-test/";
export const gamePath = "/1000km/";
export const hostedPreviewPath = gamePath + "connection-test/";
export const signalRoute = localPreviewPath + signalSegment;
export const invitationLifetime = 5 * 60_000;

export function isId(value: unknown): value is string {
  return typeof value === "string" && /^[a-f0-9]{32}$/.test(value);
}

export function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function parseSignal(value: unknown): Signal | null {
  const signal = value as Partial<Signal> | null;
  if (
    !signal ||
    signal.version !== 1 ||
    (signal.mode !== "lan" && signal.mode !== "internet") ||
    (signal.type !== "offer" && signal.type !== "answer") ||
    !isId(signal.id) ||
    typeof signal.sdp !== "string" ||
    !signal.sdp.startsWith("v=0")
  ) {
    return null;
  }
  return {
    version: 1,
    mode: signal.mode,
    id: signal.id,
    type: signal.type,
    sdp: signal.sdp,
  };
}
