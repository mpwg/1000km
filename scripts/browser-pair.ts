// SPDX-License-Identifier: AGPL-3.0-or-later

import { chromium, webkit } from "@playwright/test";

// The two browsers on the Ubuntu runner cannot reliably resolve each other's mDNS names.
// Give WebKit a numeric host candidate for the local test connection in either direction.
export const chromiumOptions =
  process.env.GITHUB_ACTIONS === "true" && process.env.RUNNER_OS === "Linux"
    ? { args: ["--disable-features=WebRtcHideLocalIpsWithMdns"] }
    : {};

export function launchGuest(host: string) {
  // Playwright also applies the host project's launch options to guest browsers.
  return host === "chromium" ? webkit.launch({ args: [] }) : chromium.launch(chromiumOptions);
}
