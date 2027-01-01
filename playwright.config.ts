// SPDX-License-Identifier: AGPL-3.0-or-later

import { defineConfig, devices } from "@playwright/test";
import { chromiumOptions } from "./scripts/browser-pair";

export default defineConfig({
  testDir: ".",
  testMatch: ["connection-test/**/*.spec.ts", "game/**/*.spec.ts"],
  workers: 3,
  timeout: 45_000,
  use: {
    baseURL: "http://127.0.0.1:4173",
    locale: "en-US",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"], launchOptions: chromiumOptions } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
  webServer: {
    command: "bun run preview",
    url: "http://127.0.0.1:4173/health",
  },
});
