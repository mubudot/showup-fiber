import assert from "node:assert/strict";
import type { Browser } from "playwright-core";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QRCodeSVG } from "qrcode.react";
import { camera } from "./camera.ts";
import { sandbox } from "./sandbox.ts";
import { advanceEvent } from "./workshops.ts";

export async function offlineDoor(browser: Browser) {
  const { server, engine, id, owner, door, paths } = await sandbox(0, 0);
  const addr = server.address();
  assert.ok(addr && typeof addr === "object");
  const base = "http://localhost:" + addr.port + "/#";
  const p = await browser.newPage({
    viewport: { width: 390, height: 830 },
    locale: "en-US",
  });
  const context = p.context();
  p.setDefaultTimeout(8000);
  const errors: string[] = [];
  p.on("pageerror", (err) => errors.push(err.message));
  async function check(name: string) {
    await p
      .locator(".entry")
      .filter({ hasText: name })
      .getByRole("button", { name: "Check in", exact: true })
      .click();
    await p
      .getByRole("dialog")
      .getByRole("button", { name: "Check in" })
      .click();
  }
  async function queue(name: string) {
    await check(name);
    await p
      .locator(".scan.queued")
      .getByText("Queued · not yet released")
      .waitFor();
    assert.equal(await p.locator(".scan.success").count(), 0);
    await p.locator(".overlay").waitFor({ state: "hidden" });
  }
  async function offline() {
    await p.getByLabel("Find a guest").waitFor();
    await context.setOffline(true);
    await p
      .locator(".connectivity")
      .filter({ hasText: /Offline/ })
      .waitFor();
  }
  async function lock(name: string) {
    const { ticket } = engine.register(id, name);
    await engine.confirm(ticket);
    await engine.pay(ticket, "alice");
    await engine.sweep();
    await p.locator(".entry").getByText(name, { exact: true }).waitFor();
  }
  try {
    await p.goto(base + paths.Alice);
    const svg = await p
      .locator(".admit svg")
      .evaluate((el) => new XMLSerializer().serializeToString(el));
    await p.goto(base + paths.Door);
    await offline();
    await p.evaluate(() => {
      const save = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k, v) {
        document.body.dataset.wrote = "yes";
        save.call(this, k, v);
      };
    });
    for (const prefix of ["fibt1", "fibd1"]) {
      await camera(
        p,
        renderToStaticMarkup(
          createElement(QRCodeSVG, {
            value: prefix + "q".repeat(80),
            marginSize: 4,
          }),
        ),
      );
      await p.getByRole("button", { name: "Scan a ticket" }).click();
      await p
        .locator(".overlay")
        .getByText("Payment invoice. Scan the door ticket instead.")
        .waitFor();
      await p.locator(".overlay").waitFor({ state: "hidden" });
      await p.getByText("Stop camera").click();
      assert.equal(
        await p.evaluate(() => document.body.dataset.wrote),
        undefined,
      );
    }
    await camera(p, svg);
    await p.getByRole("button", { name: "Scan a ticket" }).click();
    await p.locator(".overlay.queued").getByText("Alice").waitFor();
    assert.equal(await p.locator(".scan.success").count(), 0);
    // Leave the same QR in frame beyond the camera debounce.
    await p.waitForTimeout(2300);
    await p.getByText("Stop camera").click();
    await p.getByText("Offline · 1 queued").waitFor();
    await queue("Bob");
    await p.getByText("Offline · 2 queued").waitFor();
    await p.getByText("Checked in 1 / 3 · 2 queued").waitFor();
    const saved = await p.evaluate(() => JSON.stringify(sessionStorage));
    for (const value of [
      door,
      ...engine.roster(id, door).guests.map((g) => g.qr),
    ])
      assert.ok(!saved.includes(value));
    assert.equal(engine.roster(id, door).stats["Checked in"], 1);
    const sent: string[] = [];
    p.on("request", (r) => {
      if (r.url().endsWith("/check")) sent.push(r.postDataJSON().qr);
    });
    // A network interface can be up before the app is reachable.
    await p.route("**/roster", (route) =>
      route.fulfill({ status: 503, json: { error: "Unavailable" } }),
    );
    await context.setOffline(false);
    await p.getByText("Degraded · 2 queued").waitFor();
    assert.equal(sent.length, 0);
    await p.unroute("**/roster");
    await p.route("**/roster", (route) =>
      route.fulfill({
        status: 403,
        json: { error: "Untrusted host or origin." },
      }),
    );
    const forbidden = p.waitForResponse((r) => r.status() === 403);
    await p.getByText("Retry now").click();
    await forbidden;
    await p.getByText("Degraded · 2 queued").waitFor();
    assert.equal(await p.evaluate(() => JSON.stringify(sessionStorage)), saved);
    await p.unroute("**/roster");
    await p.evaluate(() => {
      Object.defineProperty(navigator, "onLine", {
        value: false,
        configurable: true,
      });
      window.dispatchEvent(new Event("offline"));
    });
    await p.getByText("Offline · 2 queued").waitFor();
    await p.getByText("Retry now").click();
    await p.getByText("Checked in 3 / 3").waitFor();
    await p.evaluate(() => {
      Reflect.deleteProperty(navigator, "onLine");
      window.dispatchEvent(new Event("online"));
    });
    await p.locator(".scan-log summary").click();
    await p
      .locator(".scan-log")
      .getByText(/Bob · Released/)
      .waitFor();
    assert.equal(
      await p
        .locator(".scan-log")
        .getByText(/· Released/)
        .count(),
      2,
    );
    assert.deepEqual(
      sent,
      engine
        .roster(id, door)
        .guests.slice(1, 3)
        .map((g) => g.qr),
    );
    // The server commits, then the response disappears. Replay after reload
    // must recover the saved scan without issuing another check.
    await lock("Echo");
    await p.route(
      "**/check",
      async (route) => {
        await route.fetch();
        await route.abort();
      },
      { times: 1 },
    );
    await check("Echo");
    await p.locator(".scan.queued").waitFor();
    await p.reload();
    await p
      .locator(".scan.duplicate")
      .getByText("Already checked in")
      .waitFor();
    assert.equal(sent.length, 3);
    assert.equal(engine.roster(id, door).stats["Checked in"], 4);
    assert.equal(await p.evaluate(() => sessionStorage.length), 0);
    await p.route(
      "**/roster",
      async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 2500));
        await route.continue();
      },
      { times: 1 },
    );
    await p.locator(".connectivity", { hasText: "Degraded" }).waitFor();
    await p.locator(".connectivity", { hasText: "Online" }).waitFor();
    await lock("Orbit");
    await lock("Pulse");
    await offline();
    await queue("Orbit");
    await queue("Pulse");
    const next = engine.rotateDoor(id, owner);
    await context.setOffline(false);
    await p.getByText(/Rejected · link revoked.*Orbit, Pulse/).waitFor();
    assert.equal(await p.evaluate(() => sessionStorage.length), 0);
    assert.equal(await p.getByLabel("Find a guest").count(), 0);
    await p.goto(base + "door/" + id + "/" + next.door);
    await offline();
    await queue("Orbit");
    advanceEvent(engine, id, owner);
    engine.close(id, owner);
    await context.setOffline(false);
    await p
      .locator(".scan.failure")
      .getByText("Rejected · event closed")
      .waitFor();
    assert.equal(sent.length, 3);
    assert.equal(engine.roster(id, next.door).stats["Checked in"], 4);
    await p.goto(base + "door/" + id);
    await p.getByText(/Door access denied/).waitFor();
    await p.addInitScript(() =>
      Object.defineProperty(window, "sessionStorage", {
        get() {
          throw Error("blocked");
        },
      }),
    );
    await p.goto("about:blank");
    const standby = engine.create({
      title: "Standby",
      venue: "Studio",
      fund: "Fund",
      start: Date.now() + 3600000,
      end: Date.now() + 7200000,
      capacity: 2,
      deposit: 1,
    });
    await p.goto(base + "door/" + standby.id + "/" + standby.door);
    await offline();
    await p.getByText("Offline · scans not saved").waitFor();
    assert.ok(
      await p.getByRole("button", { name: "Scan a ticket" }).isDisabled(),
    );
    assert.deepEqual(errors, []);
  } finally {
    await p.close();
    server.close();
    await server.drained;
  }
}
if (import.meta.main) {
  const { chromium } = await import("playwright-core");
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    await offlineDoor(browser);
  } finally {
    await browser.close();
  }
}
