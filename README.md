<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

# 1000km

1000km is a mobile electric rally card game for two to four drivers, licensed under [AGPL-3.0-or-later](LICENSE). The app includes German and English interfaces and original SVG scenes in [art.ts](game/art.ts) and [motifs.ts](game/motifs.ts). See [third-party notices](THIRD-PARTY.txt) for the bundled fonts and libraries.

## Play the rally

Use Rust stable with rustup and Bun 1.5.0 in a Git checkout. The repository toolchain file selects the Wasm target.

```sh
bun install --frozen-lockfile
bun run build
bun run preview
```

Open [the local game](http://127.0.0.1:4173/1000km/). Choose two, three or four seats and start immediately to race bots. With four seats, choose individual or team scoring. In team mode, drivers 1 and 3 share one car and drivers 2 and 4 share the other. Each driver keeps a private hand.

For a second device, start the preview with `CONNECTION_TEST_HOST` set to the computer's LAN IP and open `http://<LAN-IP>:4173/1000km/` on the host. Choose **QR code** next to a bot to invite a human instead. That person scans the code and opens the link. Repeat with a fresh code for each remaining human. Press **Start rally** once everyone has joined. Use the same procedure to reconnect a missing driver to their original seat.

The phone must be able to reach the page and the signaling endpoint. A private LAN preview requires a shared local network. Internet mode adds STUN for path discovery. A publicly reachable HTTPS deployment is required to scan from a different network. Direct paths can fail on restrictive networks. There is no TURN fallback. Installation and offline caching require a secure context such as localhost or HTTPS. After a successful first load, a local race against bots can start and finish offline.

## Rules

Choose **Individual** for a 700 km rally, or **Teams** with four drivers for 1,000 km. The host can allow an extension before starting an individual rally. Each game is one scored rally. When all humans choose **Rematch**, a new rally starts at zero on the same connections, with the same lineup and a rotating first driver.

Each driver gets six private cards. At the start of each turn the engine draws one more if possible. Choose one legal play or discard one card face up if no card can be played. Tap a car to inspect its public distance cards, trumps and point breakdown. The discard pile never returns to the deck. When the pile runs out, play the remaining hands until a car finishes or everyone runs out of cards.

The deck contains 110 cards across 19 designs. Start with **Go** or **Right of way**. Drive with 25 km (12 copies), 50 km (11), 75 km (11), 100 km (12) or 200 km (4). Each car may use at most two 200 km cards. All distance counts, including the final card in full.

| Hazard | Remedy | Permanent trump |
| --- | --- | --- |
| Flat tire ×3 | Spare tire ×6, then Go | Rally service ×1 |
| Motor failure ×3 | Repair kit ×6, then Go | Garage ×1 |
| Flat battery ×3 | Spare battery ×6, then Go | Fast charger ×1 |
| Stop ×5 | Go ×14 | Right of way ×1 |
| Speed limit ×4 | End of speed limit ×6 | Right of way (same card) |

Target a moving, unprotected opponent with no active hazard. Speed limits allow only 25 km and 50 km. Other hazards stop the car. A matching trump clears a hazard and protects the car for the rest of the rally. Right of way also waives the need for Go after repairs.

An attack pauses play without a timer. The affected driver can accept with **Continue** or use a matching trump immediately. In teams the next eligible partner responds. An instant counter discards the attack and gives the responding driver the next turn, skipping intervening seats. The engine draws a replacement and a normal card if available.

### Scoring

The first car across the finish wins the rally. The points ranking is separate, with equal totals sharing a place. Tap a result to see its breakdown.

| Award | Points |
| --- | ---: |
| Per kilometer | 1 |
| Rally win | 400 |
| Per trump | 100 |
| All four trumps | 300 extra |
| Each instant counter | 200 extra |
| Win without playing a 200 km card | 300 extra |
| Each opponent still at 0 km | 500 for the winner |
| Extension | 200 |

If enabled, the first driver to reach 700 km may secure the win or extend the race to 1,000 km. The eventual winner earns both the win bonus and the extension bonus. If nobody finishes, there is no win bonus. In an unsuccessful extension, every opponent of the caller earns 200 points.

## Architecture and verification

- The Rust core in [src/lib.rs](src/lib.rs) owns the seeded draw pile, private hands, legal actions, reactions, bot choice and scoring. [Match handling](src/matches.rs) validates saves, actions and rematches. The guide reads the deck and scoring schedule from the same Rust definitions. [The Wasm boundary](src/wasm.rs) accepts a bounded replay. Bots use the public board and their own legal options.
- The host browser is trusted. [The room](game/table.ts) assigns each WebRTC channel one seat and sends each guest only the public table and their own cards and choices. Signaling exchanges one offer and answer per invitation for up to five minutes. It never receives rally moves. Local preview signaling lives under `/connection-test/_signal/`. The hosted path is `/1000km/connection-test/_signal/` on games.gehri.xyz.
- The host saves confirmed actions in IndexedDB. Save schema 2 stores seat assignments, the extension setting, start seed, choices, votes and rally ID. The move count is the revision. The replay format depends on the shuffle algorithm, card order and legal action order. Migrate the schema before changing any of them. A stale tab cannot replace a newer save. The former five-type prototype used an incompatible deck. Schema 1 and unreadable records are preserved for export until the player explicitly resets them.
- The installed app scopes its manifest, service worker and verified assets to `/1000km/`. An update waits for a safe point in every tab. Version metadata comes from `package.json` and Git. For a release build, set both `RELEASE_TAG=vX.Y.Z` and `SOURCE_REVISION` to the checked-out commit. The build does not publish.
- The visual system uses Outfit for controls, Racing Sans One for the wordmark and distances, a warm light canvas with navy type, red primary actions and teal driving controls. Shared controls and mobile layout rules live in [style.css](game/style.css).

```sh
bunx playwright install chromium webkit
bun run lint
bun run typecheck
bunx prettier --check 'game/*.{ts,css,html}'
bun run test
```

The suite covers native Rust, release Wasm, storage conflicts, the signaling Worker, direct browser pairs, four browser profiles, reconnection during a team response, offline touch and keyboard play, and multi-tab updates. Browser automation runs on one computer. Verify iOS Safari and Android Chrome on real devices, including Wi-Fi and cellular, before publishing.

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
