import { camera } from "./camera.ts";
// Real Alice hold, with the rendered ticket fed back as a camera frame.
import jsQR from "jsqr";
import { chromium, type Page } from "playwright-core";
import { spawnSync } from "node:child_process";
import { once } from "node:events";
import { tmpdir } from "node:os";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { Engine } from "../engine.ts";
import { app } from "../server.ts";
import { simulator } from "./simulator.ts";
import { releaseOutstanding } from "./walkthrough.ts";
import { rpc as live } from "../fiber.ts";

const capture = process.argv.includes("--live-evidence");
if (
  capture &&
  (process.env.SHOWUP_MOCK_FIBER === "1" ||
    process.env.SHOWUP_ORIGIN !== undefined)
)
  throw Error("Live evidence needs private testnet nodes.");
const browser = await chromium.launch({ channel: "chrome" });
const dir = mkdtempSync(tmpdir() + "/showup-browser-");
const mock = process.env.SHOWUP_MOCK_FIBER === "1";
// This regression exercises only the refundable direct channel.
const rpc: typeof live = mock
  ? simulator()
  : (node, method, params) => {
      if (method !== "send_payment") return live(node, method, params);
      assert.equal(node, "alice");
      return live(node, method, { ...params, max_fee_amount: "0x0" });
    };
const engine = new Engine(dir, rpc);
const server = app(engine).listen(0, "localhost");
await once(server, "listening");
const address = server.address();
assert.ok(address && typeof address === "object");
const origin = "http://localhost:" + address.port;
const errors: string[] = [];
async function page() {
  const p = await browser.newPage({ viewport: { width: 390, height: 830 } });
  p.setDefaultTimeout(12000);
  p.on("pageerror", (e) => errors.push(e.name));
  return p;
}
async function fits(p: Page) {
  assert.ok(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    "Horizontal overflow",
  );
}
try {
  const host = await page();
  await host.goto(origin);
  await host.getByLabel("Event name").fill("Fiber Builders Night");
  assert.equal(await host.locator(".roles, .guide").count(), 0);
  await host.getByLabel("Venue or meeting place").fill("Studio");
  await host.getByLabel("Deposit per guest").fill("");
  await host.getByText("Enter a whole CKB amount").waitFor();
  assert.doesNotMatch(await host.locator("main").innerText(), /NaN/);
  await host.getByLabel("Deposit per guest").fill("1");
  if (mock) {
    await host.getByLabel("Capacity").fill("1001");
    await host
      .locator(".liquidity.low")
      .getByText(/Low inbound liquidity/)
      .waitFor();
    await host.getByLabel("Capacity").fill("30");
  }
  await fits(host);
  await host.getByRole("button", { name: "Create event" }).click();
  const url = await host.getByText("RSVP page").getAttribute("href");
  await fits(host);
  const guest = await page();
  await guest.goto(url!);
  await guest.getByLabel("Door alias").fill("Guest");
  await fits(guest);
  await guest.getByRole("button", { name: "RSVP for free" }).click();
  const requested = Date.now();
  await guest.getByText("Get deposit invoice").click();
  await guest.getByText("What this costs you").waitFor();
  const limits = await guest
    .locator(".exposure time")
    .evaluateAll((els) =>
      els.map((el) => Date.parse(el.getAttribute("datetime")!)),
    );
  const delta = engine.ticket(guest.url().split("/").pop()!).delta!;
  assert.equal(limits[1] - limits[0], 4 * 3600000);
  assert.ok(
    limits[0] >= requested + delta + 4 * 3600000 &&
      limits[0] <= Date.now() + delta + 4 * 3600000,
  );
  assert.ok(
    await guest
      .locator(".exposure")
      .evaluate((el) => el.getBoundingClientRect().bottom <= innerHeight),
  );
  await guest.getByRole("button", { name: "Fiber node" }).click();
  const invoice = await guest.getByLabel("Testnet invoice").inputValue();
  if (mock) assert.match(invoice, /^simulated-/);
  else assert.ok(invoice.length > 200);
  await guest.getByText("Check before paying").click();
  await guest.getByText(/Invoice open and space available/).waitFor();
  for (const [label, hours] of [
    ["Direct channel to hub", 4],
    ["Via one router", 8],
  ] as const) {
    await guest
      .getByRole("button", {
        name: hours === 4 ? "Direct (+4 h)" : "One router (+8 h)",
      })
      .click();
    assert.equal(await guest.locator("textarea[rows='4']").count(), 1);
    assert.equal(
      await guest.getByLabel(label).inputValue(),
      "fnn-cli payment send_payment --invoice " +
        invoice +
        " --tlc-expiry-limit " +
        (engine.ticket(guest.url().split("/").pop()!).delta! +
          hours * 3600000) +
        " --max-fee-amount 1000000",
    );
  }
  await fits(guest);
  await guest.getByText("Demo wallet", { exact: true }).click();
  async function balance() {
    const { channels } = await live("alice", "list_channels", {});
    assert.equal(channels.length, 1);
    const [c] = channels;
    assert.equal(c.state.state_name, "ChannelReady");
    assert.equal(Number(c.offered_tlc_balance), 0);
    return Number(c.local_balance);
  }
  const before = capture ? await balance() : 0;
  await guest.getByText("Alice · direct").click();
  const qr = guest.locator(".admit svg");
  await qr.waitFor();
  await guest.evaluate(() => document.fonts.ready);
  assert.ok(
    await qr.evaluate((el) => {
      const box = el.getBoundingClientRect();
      return box.top >= 0 && box.bottom <= innerHeight && scrollY === 0;
    }),
    "Door QR above fold",
  );
  if (capture) {
    const nodes = await page();
    await nodes.setViewportSize({ width: 1280, height: 950 });
    await nodes.goto(origin + "/#nodes");
    await nodes
      .locator(".nodes")
      .getByText(/Outgoing holds 1 CKB/)
      .waitFor();
    assert.equal(await nodes.locator(".net").innerText(), "Fiber testnet");
    assert.equal(
      await nodes
        .locator(".nodes")
        .getByText(/fnn 0.10.1/)
        .count(),
      3,
    );
    await nodes.evaluate(() => document.fonts.ready);
    await nodes.screenshot({ path: dir + "/nodes.png" });
    await nodes.close();
  }
  await guest.getByRole("button", { name: "Enlarge ticket QR" }).click();
  const enlarged = guest.getByRole("dialog", { name: "Full screen ticket" });
  assert.ok((await enlarged.locator("svg").boundingBox())!.width > 300);
  await fits(guest);
  await enlarged.getByText("Done").click();
  const download = guest.waitForEvent("download");
  await guest.getByText("Add to calendar").click();
  assert.equal((await download).suggestedFilename(), "showup.ics");
  await guest.getByText("Fiber hold details").click();
  await guest.getByText(/Payer TLC expires/).waitFor();
  assert.ok(await guest.locator("code").first().isHidden());
  await guest.getByText("Verify yourself").click();
  await guest.getByText(/fnn-cli payment get_payment --payment-hash/).waitFor();
  await fits(guest);
  const svg = await qr.evaluate((el) =>
    new XMLSerializer().serializeToString(el),
  );
  const door = await page();
  const scanner = await host.getByText("Door scanner").getAttribute("href");
  assert.ok(scanner && !scanner.includes(host.url().split("/").pop()!));
  for (const [name, target] of [
    ["Door QR", scanner],
    ["RSVP QR", url!],
  ]) {
    await host.getByRole("button", { name }).click();
    const share = host.getByRole("dialog", { name });
    if (name === "Door QR") await share.getByText(/Staff only/).waitFor();
    const pixels = await share.locator("svg.qr").evaluate((el) => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 400;
      const ctx = canvas.getContext("2d")!;
      const n = Number(el.getAttribute("viewBox")!.split(" ")[2]);
      ctx.scale(400 / n, 400 / n);
      for (const path of el.querySelectorAll("path")) {
        ctx.fillStyle = path.getAttribute("fill")!;
        ctx.fill(new Path2D(path.getAttribute("d")!));
      }
      const rgba = ctx.getImageData(0, 0, 400, 400).data;
      let binary = "";
      for (let i = 0; i < rgba.length; i += 8192)
        binary += String.fromCharCode(...rgba.subarray(i, i + 8192));
      return btoa(binary);
    });
    assert.ok(
      jsQR(Uint8ClampedArray.from(Buffer.from(pixels, "base64")), 400, 400)
        ?.data === target,
      "Share QR must match the scoped link",
    );
    await share.getByText("Done").click();
  }
  await host.getByLabel("Search roster").fill("gue");
  await host.getByLabel("Ticket status").selectOption("Locked");
  await host.getByText("Guest list · 1 / 1").waitFor();
  await fits(host);
  await door.goto(scanner);
  await door.getByLabel("Find a guest").fill("Guest");
  await door.getByText("Checked in 0 / 1").waitFor();
  assert.equal(
    await door
      .getByRole("button", { name: "Pending" })
      .getAttribute("aria-pressed"),
    "true",
  );
  await door.getByRole("button", { name: "Check in", exact: true }).click();
  const dialog = door.getByRole("dialog");
  await dialog.getByText(/Check in Guest without scanning/).waitFor();
  await dialog.getByText("Keep as is").click();
  await door.getByText("Checked in 0 / 1").waitFor();
  if (mock) await door.getByText("Simulated Fiber").waitFor();
  await camera(door, svg);
  await door.getByRole("button", { name: "Scan a ticket" }).click();
  await door
    .locator(".overlay.success")
    .getByText("Guest", { exact: true })
    .waitFor();
  await door.getByText("Checked in 1 / 1").waitFor();
  await door
    .getByText(/Refunded in/)
    .waitFor()
    .catch(async (err) => {
      console.log(
        "Camera state",
        await door.evaluate(() => document.querySelector("video")?.readyState),
        errors,
      );
      throw err;
    });
  if (capture) {
    await door
      .locator(".overlay.success")
      .getByText(/cancel_invoice/)
      .waitFor();
    await door.screenshot({
      path: dir + "/door.png",
      style: "video { visibility:hidden !important; }",
    });
  }
  await guest.getByText("Refunded", { exact: true }).first().waitFor();
  await guest.getByText(/Failed. This is expected/).waitFor();
  if (mock) {
    await guest.getByText(/Alice spendable · 499 → 500 CKB/).waitFor();
    await guest.getByText("0 CKB routing fee").waitFor();
    await fits(guest);
  }
  await fits(door);
  await door
    .locator(".overlay.duplicate")
    .getByText(/Already checked in/)
    .waitFor();
  assert.equal(await door.locator(".line.entry").count(), 0);
  assert.ok(await door.locator("video").isVisible());
  assert.equal(await door.locator("body").getAttribute("data-streams"), "1");
  assert.equal(await door.locator("body").getAttribute("data-lock"), "held");
  await door.getByText("Stop camera").click();
  await door.waitForFunction(() => document.body.dataset.lock === "released");
  if (capture) {
    await guest.getByText(/Alice spendable/).waitFor();
    const ticket = engine.ticket(guest.url().split("/").pop()!);
    const params = { payment_hash: ticket.payment_hash };
    const payer = await live("alice", "get_payment", params);
    assert.equal(payer.status, "Failed");
    assert.equal(Number(payer.fee), 0);
    assert.equal(
      (await live("hub", "get_invoice", params)).status,
      "Cancelled",
    );
    assert.equal(ticket.held_balance, before - 1e8);
    assert.equal(ticket.final_balance, before);
    assert.equal(await balance(), before);
    console.log(
      new Date(),
      params.payment_hash,
      before / 1e8,
      ticket.timeline.steps,
    );
    await guest.evaluate(() => window.scrollTo(0, 0));
    await guest.screenshot({ path: dir + "/receipt.png" });
  }
  await host.getByText("Guest list · 0 / 1").waitFor();
  await host.getByRole("button", { name: /Show all \d+/ }).click();
  await host
    .locator(".call")
    .getByText(/cancel_invoice/)
    .waitFor();
  assert.match(
    await host.locator(".calls").innerText(),
    mock ? /hub · sim/ : /hub · \d+ ms/,
  );
  await guest.locator(".timeline").getByText("Hub · Cancelled").waitFor();
  await fits(guest);
  await host.getByText(/29 remaining × 1 CKB = 29 CKB needed/).waitFor();
  await fits(host);
  await host.getByLabel("Ticket status").selectOption("Checked in");
  await host.getByText("Guest list · 1 / 1").waitFor();
  const exportFile = host.waitForEvent("download");
  await host.getByText("Export CSV").click();
  assert.equal((await exportFile).suggestedFilename(), "showup-roster.csv");
  const ledger = await page();
  await ledger.goto(url!);
  const search = ledger.getByLabel("Find your payment hash");
  const hash = engine.ticket(guest.url().split("/").pop()!).payment_hash!;
  const filtered = await guest.getByText("Public ledger").getAttribute("href");
  assert.equal(filtered, url + "?hash=" + hash);
  await ledger.goto(filtered!);
  await ledger.locator(".match").getByText("Refunded").waitFor();
  await ledger
    .locator(".match .timeline")
    .getByText("Hub · Cancelled")
    .waitFor();
  await fits(ledger);
  await ledger.getByText("Verify ledger signature").click();
  await ledger.getByText(/Receipts verified · 0\/0/).waitFor();
  await ledger.getByText(/Unconfirmed signer/).waitFor();
  await ledger.getByText(/Generated .*Event open/).waitFor();
  await ledger.getByText(/Checkpoint commitment/).click();
  const commitment = await ledger
    .locator("details")
    .filter({ hasText: "Published commitment" })
    .locator("code")
    .innerText();
  assert.match(commitment, /^[a-f0-9]{64}$/);
  await ledger.getByLabel("Published commitment").fill("wrong");
  await ledger.getByText("Enter 64 hex digits").waitFor();
  await ledger.getByLabel("Published commitment").fill("a".repeat(64));
  await ledger.getByText("Commitment mismatch").waitFor();
  await ledger.getByLabel("Published commitment").fill("0x" + commitment);
  await ledger.getByText("Commitment matches").waitFor();
  await ledger.getByText("Pin expected signer key").click();
  const trusted = ledger.getByLabel("Trusted public key");
  await trusted.fill("wrong");
  await ledger.getByText("Verify ledger signature").click();
  await ledger.getByText(/Verification failed/).waitFor();
  await trusted.fill(engine.ledgerKey);
  await ledger.getByText("Verify ledger signature").click();
  await ledger.getByText(/Pinned signer verified/).waitFor();
  await ledger.getByText("Copy verification command").waitFor();
  await ledger.route(
    "**/ledger.json",
    async (route) => {
      const snapshot = engine.signedLedger(url!.split("/").pop()!);
      snapshot.payload.rows[0].checked = false;
      await route.fulfill({ json: snapshot });
    },
    { times: 1 },
  );
  await ledger.getByText("Verify ledger signature").click();
  await ledger.getByText(/Verification failed/).waitFor();
  for (const value of [
    hash.slice(2, 10).toUpperCase(),
    hash,
    hash.slice(2).toUpperCase(),
    "0X" + hash.slice(2),
  ]) {
    await search.fill(value);
    await ledger.locator(".match").getByText("Refunded").waitFor();
  }
  await search.fill("wrong");
  await ledger.getByText("No matching payment hash.").waitFor();
  const snapshot = ledger.waitForEvent("download");
  await ledger.getByText("Download signed snapshot").click();
  const signed = JSON.parse(
    readFileSync(await (await snapshot).path(), "utf8"),
  );
  assert.equal(signed.payload.version, 3);
  assert.equal(signed.payload.closed, null);
  assert.equal(signed.payload.event, url!.split("/").pop()!);
  assert.deepEqual(signed.payload.rows, engine.ledger(signed.payload.event));
  const published = await (await fetch(origin + "/api/ledger-key")).json();
  assert.equal(published.publicKey, signed.publicKey);
  const file = await (await snapshot).path();
  for (const pin of [published.publicKey, "wrong"]) {
    const check = spawnSync(process.execPath, ["tests/verify.ts", file], {
      env: { ...process.env, SHOWUP_LEDGER_KEY: pin },
    });
    assert.equal(check.status, pin === published.publicKey ? 0 : 1);
  }
  await fits(ledger);
  if (mock) {
    const { ledgerSigner } = await import("../ledger.ts");
    const { headHash } = await import("../verify-ledger.ts");
    const id = signed.payload.event;
    const token = engine.register(id, "Spare").ticket;
    await engine.confirm(token);
    const middle = engine.signedLedger(id);
    engine.withdraw(token);
    await engine.sweep();
    const current = engine.signedLedger(id);
    assert.equal(current.payload.seq, signed.payload.seq + 2);
    await ledger.reload();
    await ledger.getByText("Verify ledger signature").click();
    await ledger.getByText(/Chain extended/).waitFor();
    const signer = ledgerSigner(engine.key),
      meta = current.payload;
    const successor = {
      ...meta,
      seq: meta.seq + 1,
      prev: await headHash(current),
    };
    const key = "showup:head:" + id;
    const distant = signer.head(id, meta.rows, {
      ...successor,
      seq: meta.seq + 257,
    });
    await ledger.route(
      "**/ledger.json",
      (route) => route.fulfill({ json: distant }),
      { times: 1 },
    );
    await ledger.getByText("Verify ledger signature").click();
    await ledger
      .locator(".checks [role=alert].duplicate")
      .filter({
        hasText: /Continuity unchecked .*256 checkpoints.*Saved head unchanged/,
      })
      .waitFor();
    assert.deepEqual(
      await ledger.evaluate((k) => JSON.parse(localStorage.getItem(k)!), key),
      current,
    );
    for (const [bad, warning] of [
      [middle, "Ledger rollback"],
      [
        signer.head(id, meta.rows, {
          ...meta,
          generated_at: meta.generated_at + 1,
        }),
        "Conflicting heads",
      ],
      [
        signer.head(
          id,
          meta.rows.filter((r) => r.payment_hash !== hash),
          successor,
        ),
        "Missing or changed invoice",
      ],
      [
        signer.head(
          id,
          meta.rows.map((r) =>
            r.payment_hash === hash ? { ...r, status: "Forfeited" } : r,
          ),
          successor,
        ),
        "Terminal invoice changed",
      ],
    ] as const) {
      await ledger.route(
        "**/ledger.json",
        (route) => route.fulfill({ json: bad }),
        { times: 1 },
      );
      await ledger.getByText("Verify ledger signature").click();
      await ledger.getByRole("alert").filter({ hasText: warning }).waitFor();
      assert.deepEqual(
        await ledger.evaluate(
          (key) => JSON.parse(localStorage.getItem(key)!),
          key,
        ),
        current,
      );
    }
    await ledger.evaluate(() =>
      Object.defineProperty(window, "localStorage", {
        get() {
          throw new Error("disabled");
        },
      }),
    );
    await ledger.getByText("Verify ledger signature").click();
    await ledger
      .getByText(/Storage unavailable .*continuity unchecked/)
      .waitFor();
  }
  // Synthetic visibility allows headless Chrome to exercise background tabs.
  await ledger.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      value: true,
      configurable: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  const polling = (req: import("playwright-core").Request) =>
    req.url().endsWith("/ledger");
  const reads: string[] = [];
  ledger.on("request", (req) => {
    if (polling(req)) reads.push(req.url());
  });
  await ledger.waitForTimeout(1400);
  assert.equal(reads.length, 0);
  const resumed = ledger.waitForRequest(polling, { timeout: 1000 });
  await ledger.evaluate(() => {
    Reflect.deleteProperty(document, "hidden");
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await resumed;
  await host.getByText("Staff access").click();
  await host.getByRole("button", { name: "Rotate door link" }).click();
  await host
    .getByRole("dialog")
    .getByText("Rotate door link", { exact: true })
    .click();
  await door.getByText(/Door access denied/).waitFor();
  assert.equal(await door.getByLabel("Find a guest").count(), 0);
  const rotated = await host.getByText("Door scanner").getAttribute("href");
  assert.notEqual(rotated, scanner);
  await door.goto(rotated!);
  await door.getByText("Checked in 1 / 1").waitFor();
  await host.getByText("Node panel").click();
  await host.getByText("cancel_invoice", { exact: true }).first().waitFor();
  await fits(host);
  if (mock) {
    const start = Date.now() + 3600000;
    const full = engine.create({
      title: "Full workshop",
      timeZone: "Asia/Taipei",
      venue: "Studio",
      fund: "Workshop fund",
      start,
      end: start + 3600000,
      capacity: 12,
      deposit: 1,
    });
    for (let i = 0; i < 12; i++) {
      const { ticket } = engine.register(full.id, "Seat " + i);
      await engine.confirm(ticket);
      await engine.pay(ticket, i % 2 ? "bob" : "alice");
      await engine.sweep();
      if (i % 2 === 0)
        engine.check(full.id, full.door, engine.ticket(ticket).qr);
    }
    const { advanceEvent } = await import("./workshops.ts");
    advanceEvent(engine, full.id, full.owner);
    engine.close(full.id, full.owner);
    await engine.sweep();
    await engine.collectReceipts();
    await engine.recordPayout(
      full.id,
      full.owner,
      "simulated-payout-" + full.id + "-6",
    );
    await host.goto(origin + "/#manage/" + full.id + "/" + full.owner);
    await (await import("./report-browser.ts")).checkReport(host, 12, 600000);
    await (await import("./door-browser.ts")).offlineDoor(browser);
    const { sandbox } = await import("./sandbox.ts");
    const demo = await sandbox(0, 0);
    try {
      const addr = demo.server.address();
      assert.ok(addr && typeof addr === "object");
      const local = "http://localhost:" + addr.port;
      await host.goto(local);
      const roles = host.getByRole("navigation", { name: "Demo roles" });
      await roles.getByRole("link", { name: "Door", exact: true }).click();
      await host.getByText("Checked in 1 / 3").waitFor();
      assert.equal(await roles.getByRole("link").count(), 11);
      await roles.getByText("tUSD demo", { exact: true }).click();
      await host
        .getByText("Stable deposit (simulated)", { exact: true })
        .waitFor();
      await host.getByText(/Simulated tUSD · 6 decimals/).waitFor();
      await fits(host);
      await roles.getByRole("link", { name: "Verify a ledger" }).click();
      await host.getByText("Load public mock example").click();
      await host.getByText(/Matches CKB testnet output 0/).waitFor();
      await fits(host);
      await roles.getByRole("link", { name: "Testnet replay" }).click();
      await host.getByText("First seat locked").first().waitFor();
      await fits(host);
      await guest.goto(local + "/#" + demo.paths.Alice);
      await guest.getByRole("button", { name: "Can’t make it" }).click();
      await guest
        .getByRole("dialog")
        .getByRole("button", { name: "Can’t make it" })
        .click();
      await guest.getByText("0 CKB routing fee").waitFor();
      await guest.locator(".timeline").getByText("Payer · Failed").waitFor();
      await fits(guest);
      // Pay outside the app's demo wallet API. The hub can refund this
      // invoice, but it cannot attribute a fee or payer balance to the guest.
      const external = demo.engine.register(demo.id, "Visitor").ticket;
      const { invoice } = await demo.engine.confirm(external);
      await demo.engine.rpc("alice", "send_payment", { invoice });
      await demo.engine.sweep();
      demo.engine.check(demo.id, demo.door, demo.engine.ticket(external).qr);
      await demo.engine.sweep();
      await guest.goto(local + "/#ticket/" + external);
      await guest.getByText("Copy get_payment command").waitFor();
      assert.doesNotMatch(
        await guest.locator(".outcome").innerText(),
        /spendable ·|CKB routing fee/,
      );
      await fits(guest);
      await host.goto(local + "/#" + demo.paths.Dashboard);
      await host.getByText("Advance to event end").click();
      await host.getByRole("button", { name: "Close event" }).click();
      await host
        .getByRole("dialog")
        .getByText("Close event", { exact: true })
        .click();
      await guest.goto(local + "/#" + demo.paths.Bob);
      await guest.getByText("0.001 CKB routing fee").waitFor();
      await guest.getByText("1 CKB forfeited").waitFor();
      await guest.locator(".timeline").getByText("Payer · Success").waitFor();
      await host
        .getByText(/1 no-show × 1 CKB · Payer fees on forfeits 0.001 CKB/)
        .waitFor();
      await host.getByText("Seats used · 3 / 6").waitFor();
      assert.match(
        await host.locator(".call time").first().innerText(),
        /[.,]\d{3}/,
      );
      await host.getByRole("button", { name: "Record payout" }).click();
      await host
        .getByRole("dialog")
        .getByRole("button", { name: "Record payout" })
        .click();
      await host
        .locator(".payout")
        .getByText("SHA-256 matches")
        .first()
        .waitFor();
      await fits(host);
      await ledger.goto(local + "/#" + demo.paths.RSVP);
      await ledger
        .locator(".payout")
        .getByText("Simulated payout · Workshop fund")
        .waitFor();
      await ledger.getByText("Verify ledger signature").click();
      await ledger.getByText(/Manual payout preimage verified/).waitFor();
      assert.equal(
        await ledger.locator(".checks li").filter({ hasText: /^✓/ }).count(),
        5,
      );
      await ledger.route(
        "**/ledger.json",
        async (route) => {
          const doc = demo.engine.signedLedger(demo.id);
          doc.payload.payout!.amount++;
          await route.fulfill({ json: doc });
        },
        { times: 1 },
      );
      await ledger.getByText("Verify ledger signature").click();
      await ledger
        .locator(".checks li")
        .filter({ hasText: /^✗ Verification failed · Payout/ })
        .waitFor();
      assert.equal(
        await ledger.locator(".checks li").filter({ hasText: /^✓/ }).count(),
        0,
      );
      await fits(ledger);
      await fits(guest);
      const requests: string[] = [];
      host.on("request", (r) => requests.push(r.url() + (r.postData() ?? "")));
      assert.equal(await host.evaluate(() => sessionStorage.length), 0);
      await host.getByText("My events", { exact: true }).click();
      await host.getByText("Save in this tab").click();
      await host.goto(local);
      await host.getByLabel("Event name").fill("Minimum test");
      await host.getByLabel("Venue or meeting place").fill("Workshop");
      await host.getByLabel("Minimum seats to run").fill("2");
      await host.getByRole("button", { name: "Create event" }).click();
      const rsvp = await host.getByText("RSVP page").getAttribute("href");
      await door.goto(
        (await host.getByText("Door scanner").getAttribute("href"))!,
      );
      await door.getByText(/Quorum check in .*Check-in opens/).waitFor();
      await guest.goto(rsvp!);
      await guest.getByText("0 confirmed · 2 required").waitFor();
      await guest.getByLabel("Door alias").fill("Comet");
      await guest.getByText("RSVP for free").click();
      await guest.getByText("Get deposit invoice").click();
      await guest.getByText("Bob · via Bottle").click();
      await guest.getByText("1 confirmed · 2 required").waitFor();
      await host.getByText("Advance to event end").click();
      await ledger.goto(rsvp!);
      for (const p of [host, guest, ledger]) {
        await p.getByText("Cancelled · Quorum not met").waitFor();
        await fits(p);
      }
      await host.getByText(/Quorum releases 1/).waitFor();
      await host.getByText("Refunded · Quorum").waitFor();
      const privateUrl = host.url();
      const owner = privateUrl.split("/").pop()!;
      await host.getByText("My events", { exact: true }).click();
      await host.getByText("Save in this tab").click();
      await host.getByText("View my events (2)").click();
      await host.getByText(/2 checked in · 1 CKB forfeited/).waitFor();
      await host.getByText(/0 held · 3 released · 1 forfeited/).waitFor();
      await host.getByText(/Minimum missed/).waitFor();
      await fits(host);
      await host.getByRole("button", { name: "Forget" }).first().click();
      await host.reload();
      await host.getByRole("link", { name: "Minimum test" }).click();
      await host.getByText("View my events (1)").waitFor({ state: "attached" });
      assert.ok(
        requests.every((r) => !r.includes(demo.owner) && !r.includes(owner)),
      );
      await host.evaluate(() =>
        Object.defineProperty(window, "sessionStorage", {
          get() {
            throw Error("disabled");
          },
        }),
      );
      await host.goto(local + "#events");
      await host.getByText(/Storage unavailable/).waitFor();
      await host.goto(privateUrl);
      await host.getByText("Refunded · Quorum").waitFor();
      await guest.getByText("Refunded", { exact: true }).first().waitFor();
      assert.equal(
        await host.getByText("Close event", { exact: true }).count(),
        0,
      );
    } finally {
      await Promise.all([
        host.close(),
        guest.close(),
        ledger.close(),
        door.close(),
      ]);
      demo.server.close();
      await demo.server.drained;
    }
  }
  assert.deepEqual(errors, []);
  if (capture) await (await import("./live-media.ts")).liveMedia(browser, dir);
  console.log(
    "Mobile flow, CLI, door QR decode and " +
      (mock ? "simulated" : "real") +
      " direct refund passed.",
  );
} finally {
  await browser.close();
  server.close();
  await server.drained;
  await releaseOutstanding(dir, rpc);
  rmSync(dir, { recursive: true, force: true });
}
