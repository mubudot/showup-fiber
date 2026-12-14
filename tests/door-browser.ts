import assert from "node:assert/strict";
import type { Browser } from "playwright-core";
import { sandbox } from "./sandbox.ts";
import { advanceEvent } from "./workshops.ts";

export async function offlineDoor(browser: Browser) {
  const { server, engine, id, owner, door, paths } = await sandbox(0, 0);
  const addr = server.address();
  assert.ok(addr && typeof addr === "object");
  const base = "http://localhost:" + addr.port + "/#";
  const p = await browser.newPage({ viewport: { width: 390, height: 830 } });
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
    await p.goto(base + paths.Door);
    await offline();
    await queue("Alice");
    await queue("Bob");
    await p.getByText("Offline · 2 queued").waitFor();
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
    await context.setOffline(false);
    await p.getByText("Checked in 3 / 3").waitFor();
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
    await lock("Orbit");
    await offline();
    await queue("Orbit");
    const next = engine.rotateDoor(id, owner);
    await context.setOffline(false);
    await p.getByText(/Rejected · link revoked/).waitFor();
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
    await p.addInitScript(() =>
      Object.defineProperty(window, "sessionStorage", {
        get() {
          throw Error("blocked");
        },
      }),
    );
    await p.goto("about:blank");
    await p.goto(base + paths["Minimum door"]);
    await offline();
    await p.getByText("Offline · scans not saved").waitFor();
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
