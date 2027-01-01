// SPDX-License-Identifier: AGPL-3.0-or-later

import { chromium, expect, test, webkit, type Locator } from "@playwright/test";
import decodeQR from "qr/decode.js";

async function decodeInvitation(qr: Locator): Promise<string> {
  await expect(qr).toBeVisible({ timeout: 15_000 });
  const pixels = await qr.evaluate(async (image: HTMLImageElement) => {
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext("2d")!;
    context.drawImage(image, 0, 0);
    return {
      width: canvas.width,
      height: canvas.height,
      data: Array.from(context.getImageData(0, 0, canvas.width, canvas.height).data),
    };
  });
  return decodeQR({ ...pixels, data: Uint8Array.from(pixels.data) });
}

for (const mode of ["lan", "internet"] as const) {
  test(`opening the scanned QR URL connects automatically in ${mode} mode`, async ({ page: host, browserName }) => {
    const guestBrowser = await (browserName === "chromium" ? webkit : chromium).launch();
    const guest = await guestBrowser.newPage({ locale: "en-US" });
    try {
      await host.goto("/connection-test/");
      const show = host.getByRole("button", { name: "Show QR code" });
      await expect(show).toBeVisible();
      if (mode === "internet") {
        await host.getByLabel("QR connection network").selectOption("internet", { timeout: 5000 });
      }
      const offerRequest = host.waitForRequest((request) =>
        request.method() === "POST" && request.url().endsWith("/_signal/")
      );
      await show.click();
      expect((await offerRequest).postDataJSON().mode).toBe(mode);
      const link = await decodeInvitation(host.getByRole("img", { name: "Invitation QR code" }));
      expect(new URL(link).hash).toMatch(/^#join=[a-f0-9]{32}$/);
      const answerRequest = guest.waitForRequest((request) =>
        request.method() === "PUT" && request.url().includes("/_signal/")
      );
      await guest.goto(link);
      expect((await answerRequest).postDataJSON().mode).toBe(mode);
      await expect(guest.getByRole("status")).toHaveText("Direct connection open", { timeout: 15_000 });
      await expect(host.getByRole("status")).toHaveText("Direct connection open", { timeout: 15_000 });
      await expect(host.getByTestId("received")).toHaveText("Ping");
      await expect(guest.getByTestId("received")).toHaveText("Pong");
      await expect(guest.getByRole("button", { name: "Use link" })).toBeHidden();
    } finally {
      await guestBrowser.close();
    }
  });
}

test("opening an expired QR URL explains why it cannot connect", async ({ page }) => {
  await page.goto("/connection-test/#join=0123456789abcdef0123456789abcdef");
  await expect(page.getByRole("status")).toHaveText("This invitation has expired or is no longer available.");
});

test("Chromium and WebKit exchange test messages over a direct connection", async ({ page: host, browserName }) => {
  const guestBrowser = await (browserName === "chromium" ? webkit : chromium).launch();
  const guest = await guestBrowser.newPage({ locale: "en-US" });

  try {
    const response = await host.goto("/connection-test/");
    expect(response?.status()).toBe(200);
    await expect(host.getByRole("button", { name: "Show QR code" })).toBeVisible();
    await host.getByText("Copy links manually", { exact: true }).click();
    await host.getByRole("button", { name: "Create invitation" }).click();
    const invitation = host.getByLabel("Link to share");
    await expect(invitation).not.toHaveValue("");
    await guest.goto(await invitation.inputValue());
    await guest.getByRole("button", { name: "Use link" }).click();
    const reply = guest.getByLabel("Link to share");
    await expect(reply).not.toHaveValue("");

    const replyLink = await reply.inputValue();
    const mismatched = new URL(replyLink);
    const fragment = new URLSearchParams(mismatched.hash.slice(1));
    const signal = JSON.parse(fragment.get("signal")!);
    fragment.set("signal", JSON.stringify({ ...signal, id: "0123456789abcdef0123456789abcdef" }));
    mismatched.hash = fragment.toString();
    await host.getByLabel("Received link").fill(mismatched.href);
    await host.getByRole("button", { name: "Use link" }).click();
    await expect(host.getByRole("status")).toHaveText("This reply does not match the current invitation.");

    await host.getByLabel("Received link").fill(replyLink);
    await host.getByRole("button", { name: "Use link" }).click();
    await expect(host.getByRole("status")).toHaveText("Direct connection open", { timeout: 12_000 });
    await expect(guest.getByRole("status")).toHaveText("Direct connection open", { timeout: 12_000 });
    await expect(host.getByTestId("path")).toContainText("host", { timeout: 5000 });

    await host.getByLabel("Test message").fill("From the host");
    await host.getByRole("button", { name: "Send test message" }).click();
    await expect(guest.getByTestId("received")).toHaveText("From the host");

    await guest.getByLabel("Test message").fill("From the guest");
    await guest.getByRole("button", { name: "Send test message" }).click();
    await expect(host.getByTestId("received")).toHaveText("From the guest");

    await guest.getByRole("button", { name: "Reset" }).click();
    await expect(guest.getByRole("status")).toHaveText("Ready");
    await expect(host.getByRole("button", { name: "Send test message" })).toBeDisabled({ timeout: 12_000 });
  } finally {
    await guestBrowser.close();
  }
});

test("the test page fits a mobile viewport and switches to German", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/connection-test/");
  await page.getByLabel("Language").selectOption("de");
  await expect(page.getByRole("heading", { name: "1000km · Verbindungstest" })).toBeVisible();
  await expect(page.getByRole("button", { name: "QR-Code anzeigen" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Alle Spiele" })).toHaveAttribute("href", "https://games.gehri.xyz/");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});

test("rejects a malformed link without preventing a fresh invitation", async ({ page }) => {
  const response = await page.goto("/connection-test/");
  expect(response?.status()).toBe(200);
  await expect(page.getByRole("button", { name: "Show QR code" })).toBeVisible();
  await page.getByText("Copy links manually", { exact: true }).click();
  await page.getByLabel("Received link").fill("https://example.test/connection-test/#signal=broken");
  await page.getByRole("button", { name: "Use link" }).click();
  await expect(page.getByRole("status")).toHaveText("This link does not contain valid connection data.");

  await page.getByRole("button", { name: "Create invitation" }).click();
  await expect(page.getByLabel("Link to share")).not.toHaveValue("");
});
