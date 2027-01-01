<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

# 1000km

## WebRTC connection test

The test page exchanges messages between two browsers over a WebRTC data channel. Its LAN mode uses no ICE servers. The manual internet mode uses Google's public STUN endpoint to help find a direct path.

```sh
bun install --frozen-lockfile
bun run typecheck
bun run build
bun run preview
```

### QR connection in the local preview

Bind the preview to the computer's LAN address by setting `CONNECTION_TEST_HOST` and open that address on the Mac. Select **Show QR code**. On the iPhone, scan the image and open the link while both devices are on the same WLAN. The page connects automatically and sends **Ping** to the host. **Pong** on the iPhone confirms that the return trip worked.

The local preview stores each offer and answer in memory for up to five minutes. It uses the exchange to establish a direct data channel. Test messages travel through that channel. A static deployment without a signaling service offers manual connection.

### QR connection over different internet connections

The test deployment lives at [games.gehri.xyz/1000km/connection-test/](https://games.gehri.xyz/1000km/connection-test/). Open it on the Mac and select **Different internet connections**, then **Show QR code**. On the iPhone, switch off Wi‑Fi and any active VPN, scan the QR code, and open the link. **Pong** confirms the automatic round trip.

The Worker serves the test page and exchanges the WebRTC offer and answer. Each invitation has a separate Durable Object and expires after five minutes. The Worker does not carry the test messages. Internet mode uses STUN for direct candidate discovery. Some network pairs cannot establish a direct path.

Build the hosted test with `bun run build` and `bun run build:worker`. The dedicated Worker uses the `ASSETS` static-asset binding and the SQLite-backed `INVITATIONS` Durable Object namespace. Its route covers only `games.gehri.xyz/1000km/connection-test/*`.

### Manual connection

Open [the connection test](http://127.0.0.1:4173/connection-test/) in two browser profiles and expand **Copy links manually**. For devices on separate internet connections, use a static HTTPS origin both can access. Each side can also load the same build from its own origin and paste the exchanged link into the already open page.

1. The host chooses the network mode, creates an invitation and shares the link.
2. The guest opens the link or pastes it into **Received link**, selects **Use link**, and returns the reply.
3. The host pastes the reply into the original tab and selects **Use link**.
4. Once both pages show **Direct connection open**, send a distinct test message from each side. Record the ICE path, device, browser version and network for each attempt.

To check LAN without internet, load the page on both devices before disconnecting the network's internet uplink. Leave both devices connected to the WLAN and create a fresh invitation in **Same LAN** mode. To check a network change, switch one device from WLAN to mobile data during an open connection and record the displayed state. A fresh attempt starts with **Reset** on both devices.

To run the browser checks, install the Playwright browser binaries with `bunx playwright install chromium webkit`, then run `bun run test`. The checks pair Chromium and WebKit with each engine taking a turn as host. The QR checks decode the displayed image, open its link and verify the automatic exchange. Browser automation on a single computer does not cover the separate-device or separate-network scenarios.
