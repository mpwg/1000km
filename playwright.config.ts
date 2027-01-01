// SPDX-License-Identifier: AGPL-3.0-or-later

import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./connection-test",
  timeout: 45_000,
  use: {
    baseURL: "http://127.0.0.1:4173",
    locale: "en-US",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
  webServer: {
    command: "bun run preview",
    url: "http://127.0.0.1:4173/health",
  },
});
