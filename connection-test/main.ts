// SPDX-License-Identifier: AGPL-3.0-or-later

import { createPeer, gather, readSignal, selectedPath, signalLink } from "./rtc.ts";
import { hostedPreviewPath, isId, newId, parseSignal, signalSegment, type Mode, type Signal } from "./signal.ts";
import { messages, type Language, type Text } from "./text.ts";

type Session = {
  peer: RTCPeerConnection;
  channel?: RTCDataChannel;
  id: string;
  mode: Mode;
  role: "host" | "guest";
  accepted: boolean;
  qr: boolean;
  http: AbortController;
  deadline?: number;
};

const languageMenu = document.querySelector<HTMLSelectElement>("#language")!;
const modeMenu = document.querySelector<HTMLSelectElement>("#mode")!;
const invite = document.querySelector<HTMLButtonElement>("#invite")!;
const accept = document.querySelector<HTMLButtonElement>("#accept")!;
const reset = document.querySelector<HTMLButtonElement>("#reset")!;
const qrSetup = document.querySelector<HTMLElement>("#qr-setup")!;
const qrImage = document.querySelector<HTMLImageElement>("#qr-code")!;
const qrModeMenu = document.querySelector<HTMLSelectElement>("#qr-mode")!;
const qrCreate = document.querySelector<HTMLButtonElement>("#qr-create")!;
const qrReset = document.querySelector<HTMLButtonElement>("#qr-reset")!;
const manual = document.querySelector<HTMLDetailsElement>("#manual")!;
const manualMessage = document.querySelector<HTMLElement>("#manual-message")!;
const copy = document.querySelector<HTMLButtonElement>("#copy")!;
const send = document.querySelector<HTMLButtonElement>("#send")!;
const incoming = document.querySelector<HTMLTextAreaElement>("#received-link")!;
const outgoing = document.querySelector<HTMLTextAreaElement>("#share-link")!;
const message = document.querySelector<HTMLInputElement>("#message")!;
const copyFeedback = document.querySelector<HTMLElement>("#copy-feedback")!;
const status = document.querySelector<HTMLElement>("#status")!;
const path = document.querySelector<HTMLElement>("#path")!;
const received = document.querySelector<HTMLElement>("#received")!;

const supported = typeof RTCPeerConnection === "function";
const signalRoute = new URL(signalSegment, location.href).pathname;
qrModeMenu.value = location.pathname === hostedPreviewPath ? "internet" : "lan";
const probePing = "1000km:qr:ping";
const probePong = "1000km:qr:pong";
let session: Session | undefined;
let busy = false;
let language: Language = navigator.languages[0]?.toLowerCase().split("-")[0] === "de" ? "de" : "en";
let statusText: Text = supported ? "ready" : "unsupported";
let pathUnavailable = false;

function render() {
  status.textContent = messages[language][statusText];
  if (pathUnavailable) {
    path.textContent = messages[language].unavailable;
  }
  invite.disabled = !supported || Boolean(session) || busy;
  accept.disabled = !supported || busy || statusText === "connected";
  reset.disabled = busy;
  qrCreate.disabled = invite.disabled;
  qrModeMenu.disabled = modeMenu.disabled;
  qrReset.disabled = busy;
  qrReset.hidden = !qrImage.hasAttribute("src");
  modeMenu.disabled = Boolean(session) || busy;
  copy.disabled = outgoing.value === "";
  send.disabled = statusText !== "connected" || session?.channel?.readyState !== "open";
}

function translate() {
  document.documentElement.lang = language;
  languageMenu.value = language;
  document.title = messages[language].title;
  copyFeedback.textContent = "";
  for (const element of document.querySelectorAll<HTMLElement>("[data-text]")) {
    const key = element.dataset.text as Text;
    element.textContent = messages[language][key];
  }
  qrImage.alt = messages[language].qrAlt;
  render();
}

function setStatus(key: Text) {
  statusText = key;
  render();
}

function endConnection() {
  const active = session;
  session = undefined;
  if (active) {
    window.clearTimeout(active.deadline);
    active.http.abort();
    active.channel?.close();
    active.peer.close();
  }
}

function waitForChannel(active: Session) {
  window.clearTimeout(active.deadline);
  active.deadline = window.setTimeout(() => {
    if (session === active && active.channel?.readyState !== "open") {
      endConnection();
      setStatus("failed");
    }
  }, 24_000);
}

async function showPath(active: Session) {
  for (let attempt = 0; attempt < 8 && session === active; attempt++) {
    const route = await selectedPath(active.peer).catch(() => null);
    if (session !== active) {
      return;
    }
    if (route) {
      pathUnavailable = false;
      path.textContent = route;
      return;
    }
    await new Promise<void>((resolve) => window.setTimeout(resolve, 350));
  }
  if (session === active) {
    pathUnavailable = true;
    render();
  }
}

function observeChannel(active: Session, channel: RTCDataChannel) {
  active.channel = channel;
  const opened = () => {
    if (session === active) {
      window.clearTimeout(active.deadline);
      setStatus("connected");
      void showPath(active);
      if (active.qr && active.role === "guest") {
        channel.send(probePing);
      }
    }
  };
  channel.addEventListener("close", () => {
    if (session === active && statusText !== "failed") {
      setStatus("closed");
    }
  });
  channel.addEventListener("message", (event) => {
    if (session !== active || typeof event.data !== "string" || event.data.length > 200) {
      return;
    }
    if (active.qr && active.role === "host" && event.data === probePing) {
      received.textContent = "Ping";
      channel.send(probePong);
      return;
    }
    received.textContent = active.qr && event.data === probePong ? "Pong" : event.data;
  });
  if (channel.readyState === "open") {
    opened();
  } else {
    channel.addEventListener("open", opened, { once: true });
  }
}

function startSession(mode: Mode, id: string, role: Session["role"], qr = false): Session {
  const active: Session = {
    peer: createPeer(mode), id, mode, role, accepted: false, qr, http: new AbortController(),
  };
  session = active;
  active.peer.addEventListener("connectionstatechange", () => {
    if (session !== active) {
      return;
    }
    switch (active.peer.connectionState) {
      case "connected":
        if (active.channel?.readyState === "open" && statusText === "disconnected") {
          setStatus("connected");
          void showPath(active);
        }
        break;
      case "disconnected":
        setStatus("disconnected");
        break;
      case "failed":
        window.clearTimeout(active.deadline);
        setStatus("failed");
        break;
    }
  });
  return active;
}

async function makeAnswer(active: Session, offer: Signal): Promise<Signal> {
  active.peer.addEventListener("datachannel", ({ channel }) => observeChannel(active, channel));
  await active.peer.setRemoteDescription({ type: "offer", sdp: offer.sdp });
  const sdp = await gather(active.peer, await active.peer.createAnswer(), active.mode);
  return { version: 1, mode: active.mode, id: active.id, type: "answer", sdp };
}

async function applyAnswer(active: Session, answer: Signal) {
  setStatus("connecting");
  await active.peer.setRemoteDescription({ type: "answer", sdp: answer.sdp });
  active.accepted = true;
  waitForChannel(active);
}

async function prepareLink(operation: () => Promise<void>) {
  busy = true;
  render();
  try {
    await operation();
  } catch {
    endConnection();
    outgoing.value = "";
    setStatus("setupFailed");
  } finally {
    busy = false;
    render();
  }
}

async function pollQrAnswer(active: Session, hostKey: string) {
  try {
    while (session === active) {
      const response = await fetch(`${signalRoute}${active.id}/answer`, {
        headers: { Authorization: `Bearer ${hostKey}` },
        signal: active.http.signal,
      });
      if (session !== active) {
        return;
      }
      if (response.status === 204) {
        await new Promise<void>((resolve) => window.setTimeout(resolve, 450));
        continue;
      }
      if (!response.ok) {
        endConnection();
        qrImage.removeAttribute("src");
        qrImage.hidden = true;
        setStatus("qrUnavailable");
        return;
      }
      const answer = parseSignal(await response.json());
      if (!answer || answer.id !== active.id || answer.mode !== active.mode || answer.type !== "answer") {
        throw new Error("Invalid QR answer");
      }
      if (session === active) {
        await prepareLink(() => applyAnswer(active, answer));
      }
      return;
    }
  } catch {
    if (session === active) {
      endConnection();
      qrImage.removeAttribute("src");
      qrImage.hidden = true;
      setStatus("qrUnavailable");
    }
  }
}

qrCreate.addEventListener("click", () => {
  void prepareLink(async () => {
    const mode: Mode = qrModeMenu.value === "internet" ? "internet" : "lan";
    const active = startSession(mode, newId(), "host", true);
    observeChannel(active, active.peer.createDataChannel("1000km-test"));
    setStatus("gathering");
    const sdp = await gather(active.peer, await active.peer.createOffer(), active.mode);
    const offer: Signal = { version: 1, mode: active.mode, id: active.id, type: "offer", sdp };
    const response = await fetch(signalRoute, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(offer),
    });
    if (!response.ok) {
      throw new Error("Could not publish the QR invitation");
    }
    const { hostKey, image } = await response.json();
    if (!isId(hostKey) || typeof image !== "string" || !image.startsWith("data:image/")) {
      throw new Error("Invalid QR invitation");
    }
    qrImage.src = image;
    qrImage.hidden = false;
    setStatus("qrWaiting");
    void pollQrAnswer(active, hostKey);
  });
});

async function openQrInvite(id: string) {
  manual.hidden = true;
  manualMessage.hidden = true;
  if (!supported) {
    return;
  }
  setStatus("connecting");
  const result = await fetch(`${signalRoute}${id}`).catch(() => null);
  const offer = result?.ok ? parseSignal(await result.json().catch(() => null)) : null;
  if (!offer || offer.id !== id || offer.type !== "offer") {
    setStatus("qrUnavailable");
    return;
  }
  await prepareLink(async () => {
    const active = startSession(offer.mode, offer.id, "guest", true);
    const answer = await makeAnswer(active, offer);
    if (active.channel?.readyState !== "open") {
      waitForChannel(active);
    }
    const response = await fetch(`${signalRoute}${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(answer),
      signal: active.http.signal,
    });
    if (!response.ok) {
      endConnection();
      setStatus("qrUnavailable");
    }
  });
}

invite.addEventListener("click", () => {
  void prepareLink(async () => {
    const mode: Mode = modeMenu.value === "internet" ? "internet" : "lan";
    const active = startSession(mode, newId(), "host");
    observeChannel(active, active.peer.createDataChannel("1000km-test"));
    setStatus("gathering");
    const sdp = await gather(active.peer, await active.peer.createOffer(), mode);
    outgoing.value = signalLink(new URL(location.href), { version: 1, mode, id: active.id, type: "offer", sdp });
    setStatus("inviteReady");
  });
});

accept.addEventListener("click", () => {
  const signal = readSignal(incoming.value);
  if (!signal) {
    setStatus("invalid");
    return;
  }
  if (signal.type === "offer") {
    if (session) {
      setStatus("wrongOffer");
      return;
    }
    void prepareLink(async () => {
      const active = startSession(signal.mode, signal.id, "guest");
      modeMenu.value = signal.mode;
      setStatus("gathering");
      outgoing.value = signalLink(new URL(location.href), await makeAnswer(active, signal));
      setStatus("replyReady");
    });
    return;
  }
  const active = session;
  if (!active || active.role !== "host" || active.accepted || active.id !== signal.id || active.mode !== signal.mode) {
    setStatus("wrongReply");
    return;
  }
  void prepareLink(() => applyAnswer(active, signal));
});

function resetConnection() {
  endConnection();
  incoming.value = "";
  outgoing.value = "";
  path.textContent = "—";
  pathUnavailable = false;
  received.textContent = "—";
  copyFeedback.textContent = "";
  qrImage.removeAttribute("src");
  qrImage.hidden = true;
  setStatus(supported ? "ready" : "unsupported");
}

reset.addEventListener("click", resetConnection);
qrReset.addEventListener("click", resetConnection);

copy.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(outgoing.value);
    copyFeedback.textContent = messages[language].copied;
  } catch {
    outgoing.focus();
    outgoing.select();
    copyFeedback.textContent = messages[language].copyManually;
  }
});

send.addEventListener("click", () => {
  if (session?.channel?.readyState === "open" && message.value.trim()) {
    try {
      session.channel.send(message.value);
    } catch {
      setStatus("disconnected");
    }
  }
});

languageMenu.addEventListener("change", () => {
  language = languageMenu.value === "de" ? "de" : "en";
  translate();
});

const url = new URL(location.href);
const join = new URLSearchParams(url.hash.slice(1)).get("join");
if (url.hash) {
  if (join === null) {
    incoming.value = url.href;
  }
  url.hash = "";
  history.replaceState(null, "", url);
}

translate();

if (join !== null) {
  if (isId(join)) {
    void openQrInvite(join);
  } else {
    manual.hidden = true;
    manualMessage.hidden = true;
    setStatus("qrUnavailable");
  }
} else if (!incoming.value) {
  void fetch(signalRoute).then((response) => {
    if (response.status === 204) {
      // Do not collapse a section the user has already started using.
      if (!session && !incoming.value && !manual.contains(document.activeElement)) {
        manual.open = false;
      }
      qrSetup.hidden = false;
    }
  }).catch(() => {});
}
