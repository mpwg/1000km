// SPDX-License-Identifier: AGPL-3.0-or-later

import { createPeer, gather, newId, readSignal, selectedPath, signalLink, type Mode } from "./rtc.ts";
import { messages, type Language, type Text } from "./text.ts";

type Session = {
  peer: RTCPeerConnection;
  channel?: RTCDataChannel;
  id: string;
  mode: Mode;
  role: "host" | "guest";
  accepted: boolean;
  deadline?: number;
};

const languageMenu = document.querySelector<HTMLSelectElement>("#language")!;
const modeMenu = document.querySelector<HTMLSelectElement>("#mode")!;
const invite = document.querySelector<HTMLButtonElement>("#invite")!;
const accept = document.querySelector<HTMLButtonElement>("#accept")!;
const reset = document.querySelector<HTMLButtonElement>("#reset")!;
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
  channel.addEventListener("open", () => {
    if (session === active) {
      window.clearTimeout(active.deadline);
      setStatus("connected");
      void showPath(active);
    }
  });
  channel.addEventListener("close", () => {
    if (session === active && statusText !== "failed") {
      setStatus("closed");
    }
  });
  channel.addEventListener("message", (event) => {
    if (session === active && typeof event.data === "string" && event.data.length <= 200) {
      received.textContent = event.data;
    }
  });
}

function startSession(mode: Mode, id: string, role: Session["role"]): Session {
  const active: Session = { peer: createPeer(mode), id, mode, role, accepted: false };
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
      active.peer.addEventListener("datachannel", ({ channel }) => observeChannel(active, channel));
      setStatus("gathering");
      await active.peer.setRemoteDescription({ type: "offer", sdp: signal.sdp });
      const sdp = await gather(active.peer, await active.peer.createAnswer(), signal.mode);
      outgoing.value = signalLink(new URL(location.href), {
        version: 1, mode: signal.mode, id: signal.id, type: "answer", sdp,
      });
      setStatus("replyReady");
    });
    return;
  }
  const active = session;
  if (!active || active.role !== "host" || active.accepted || active.id !== signal.id || active.mode !== signal.mode) {
    setStatus("wrongReply");
    return;
  }
  void prepareLink(async () => {
    setStatus("connecting");
    await active.peer.setRemoteDescription({ type: "answer", sdp: signal.sdp });
    active.accepted = true;
    waitForChannel(active);
  });
});

reset.addEventListener("click", () => {
  endConnection();
  incoming.value = "";
  outgoing.value = "";
  path.textContent = "—";
  pathUnavailable = false;
  received.textContent = "—";
  copyFeedback.textContent = "";
  setStatus(supported ? "ready" : "unsupported");
});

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

if (location.hash) {
  const url = new URL(location.href);
  incoming.value = url.href;
  url.hash = "";
  history.replaceState(null, "", url);
}

translate();
