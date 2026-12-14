import { chromium } from "playwright-core";
import { once } from "node:events";
import { tmpdir } from "node:os";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import assert from "node:assert/strict";
import { Engine, hour } from "../engine.ts";
import { app } from "../server.ts";
import { simulator } from "./simulator.ts";

const out = "docs/screenshots";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
const dir = mkdtempSync(tmpdir() + "/showup-screens-");
let now = Date.UTC(2027, 2, 18, 9, 30);
const started = Date.now();
const clock = () => now + (Date.now() - started);
const engine = new Engine(dir, simulator(100, clock), clock);
const server = app(engine).listen(0, "localhost");
try {
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const base = "http://localhost:" + address.port + "/#";
  const desktop = { width: 1280, height: 960 },
    mobile = { width: 390, height: 830 };
  const page = await browser.newPage({
    viewport: desktop,
    timezoneId: "Asia/Taipei",
    locale: "en-US",
  });
  page.setDefaultTimeout(7000);
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.name));
  await page.clock.setFixedTime(now);
  async function shot(name: string) {
    await page.evaluate(async () => {
      await document.fonts.ready;
      window.scrollTo(0, 0);
    });
    assert.equal(await page.locator("[role=alert]").count(), 0);
    assert.equal(await page.locator(".net").innerText(), "Simulated Fiber");
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.screenshot({
      path: out + "/" + name + ".png",
      animations: "disabled",
    });
  }
  const start = now + hour,
    end = start + 2 * hour;
  const { id, owner, door } = engine.create({
    title: "Fiber Builders Night",
    timeZone: "Asia/Taipei",
    venue: "Studio 3, Taipei",
    capacity: 12,
    deposit: 1,
    fund: "Workshop fund",
    start,
    end,
  });
  await page.goto(base + "event/" + id);
  await page.getByLabel("Door alias").fill("Comet");
  await page.getByText("No invoices yet.").waitFor();
  await page.getByLabel("Door alias").blur();
  await shot("rsvp");
  await page.getByText("RSVP for free").click();
  await page.getByText("Get deposit invoice").click();
  await page.getByText("Alice · direct").waitFor();
  await page.setViewportSize({ ...desktop, height: 1210 });
  await shot("lock");
  // A fixed dummy QR only in this disposable screenshot database.
  engine.db
    .prepare("UPDATE tickets SET qr=?")
    .run("sample-door-ticket-for-docs-only");
  await page.setViewportSize(mobile);
  await page.getByText("Alice · direct").click();
  await page.locator(".admit svg").waitFor();
  await shot("pass");
  await page.goto(base + "door/" + id + "/" + door);
  await page.getByLabel("Find a guest").waitFor();
  await page.context().setOffline(true);
  await page.getByRole("button", { name: "Check in", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Check in" })
    .click();
  await page.locator(".overlay.queued").waitFor();
  await page.locator(".overlay").waitFor({ state: "hidden" });
  await shot("door-offline");
  await page.context().setOffline(false);
  await page
    .locator(".overlay.success")
    .getByText(/Refunded in/)
    .waitFor();
  await shot("door");
  const { ticket } = engine.register(id, "Orbit");
  await engine.confirm(ticket);
  await engine.pay(ticket, "bob");
  await engine.sweep();
  now = end;
  engine.close(id, owner);
  await engine.sweep();
  await page.clock.setFixedTime(now);
  await page.setViewportSize({ ...desktop, height: 1380 });
  await page.goto(base + "manage/" + id + "/" + owner);
  await page.getByText("Closed", { exact: true }).waitFor();
  await engine.collectReceipts();
  await page.getByRole("button", { name: /Show all \d+/ }).click();
  await page
    .locator(".call")
    .getByText(/settle_invoice/)
    .waitFor();
  assert.equal(await page.locator(".liquidity").count(), 0);
  await page
    .locator(".call")
    .getByText(/0.001 CKB payer fee/)
    .waitFor();
  const fee = page.locator(".call").filter({ hasText: "0.001 CKB payer fee" });
  assert.match(await fee.innerText(), /get_payment → Success.*bob/s);
  assert.equal(await page.locator(".danger:visible").count(), 0);
  await shot("dashboard");
  await page.getByText("SHA-256 matches").waitFor();
  await page.getByRole("button", { name: "Record payout" }).click();
  await page
    .getByRole("dialog")
    .getByText("Record payout", { exact: true })
    .click();
  await page
    .getByText(/Payout recorded/)
    .first()
    .waitFor();
  await page.getByRole("button", { name: "Event report" }).click();
  await page
    .locator(".report")
    .getByText(/payout preimage verified/)
    .waitFor();
  await page.locator(".report").screenshot({ path: out + "/report.png" });
  await page.getByText("Back to dashboard").click();
  await page.goto(base + "ticket/" + ticket);
  await page.locator(".timeline").getByText("Payer · Success").waitFor();
  assert.ok(engine.ticket(ticket).payer_expiry! > end);
  await page.setViewportSize({ ...desktop, height: 1110 });
  await shot("timeline");
  assert.deepEqual(errors, []);
  console.log("Captured eight simulated screens in " + out);
} finally {
  await browser.close();
  server.close();
  await server.drained;
  rmSync(dir, { recursive: true, force: true });
}
