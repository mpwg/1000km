<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

# 1000km

## WebRTC connection test

The test page exchanges messages between two browsers over a WebRTC data channel. It has a LAN mode with no ICE servers and an internet mode that uses Google's public STUN endpoint to help find a direct path. Both modes use a manual invitation and reply. The preview serves static files.

```sh
bun install --frozen-lockfile
bun run typecheck
bun run build
bun run preview
```

Open [the connection test](http://127.0.0.1:4173/connection-test/) in two browser profiles. For two devices on a WLAN, load the built page on both from a trusted HTTPS origin. The local HTTP preview can also bind to the computer's LAN address with `CONNECTION_TEST_HOST`; a browser may block WebRTC on a non-localhost HTTP origin. For devices on separate internet connections, use a static HTTPS origin both can access. Each side can also load the same build from its own origin and paste the exchanged link into the already open page.

1. The host chooses the network mode, creates an invitation and shares the link.
2. The guest opens the link or pastes it into **Received link**, selects **Use link**, and returns the reply.
3. The host pastes the reply into the original tab and selects **Use link**.
4. Once both pages show **Direct connection open**, send a distinct test message from each side. Record the ICE path, device, browser version and network for each attempt.

To check LAN without internet, load the page on both devices before disconnecting the network's internet uplink. Leave both devices connected to the WLAN and create a fresh invitation in **Same LAN** mode. To check a network change, switch one device from WLAN to mobile data during an open connection and record the displayed state. A fresh attempt starts with **Reset** on both devices.

To run the browser checks, install the Playwright browser binaries with `bunx playwright install chromium webkit`, then run `bun run test`. The data-channel check pairs Chromium and WebKit with each engine taking a turn as host. Two local Playwright WebKit instances gathered candidates but did not connect on the initial test machine. Browser automation on a single computer does not cover the separate-device or separate-network scenarios.
