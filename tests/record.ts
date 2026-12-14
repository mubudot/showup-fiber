// Capture real app states, holding each chapter long enough to read.
// No page chrome, address bar, external assets or live RPCs.
import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import {
  mkdtempSync,
  rmSync,
  statSync,
  writeFileSync,
  copyFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
import { sandbox } from "./sandbox.ts";
import { camera } from "./camera.ts";
import { hour } from "../engine.ts";

if (
  process.env.SHOWUP_MOCK_FIBER !== "1" ||
  process.env.SHOWUP_ORIGIN !== undefined
)
  throw Error("Use npm run record locally with SHOWUP_ORIGIN unset.");
const browser = await chromium.launch({ channel: "chrome" });
const dir = mkdtempSync(tmpdir() + "/showup-record-");
const { engine, server } = await sandbox(0);
try {
  const addr = server.address();
  assert.ok(addr && typeof addr === "object");
  const base = "http://localhost:" + addr.port + "/#";
  const start = Date.now() + hour;
  const timeZone = "Asia/Taipei";
  const { id, owner, door } = engine.create({
    title: "Fiber Builders Night",
    timeZone,
    venue: "Studio 3, Taipei",
    fund: "Workshop fund",
    start,
    end: start + hour,
    capacity: 3,
    deposit: 1,
  });
  assert.equal(engine.event(id).time_zone, timeZone);
  const { ticket } = engine.register(id, "Orbit");
  await engine.confirm(ticket);
  await engine.pay(ticket, "bob");
  await engine.sweep();
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    locale: "en-US",
    timezoneId: timeZone,
  });
  const frame = await browser.newPage({
    viewport: { width: 1280, height: 900 },
    timezoneId: timeZone,
  });
  const errors: string[] = [];
  for (const p of [page, frame]) {
    p.setDefaultTimeout(8000);
    p.on("pageerror", (e) => errors.push(e.name));
    p.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
  }
  await frame.setContent(`<style>
  *{box-sizing:border-box}
  body{margin:0;background:#191914;color:#f7f6f1;font:28px/1.42 sans-serif;display:flex;height:100vh;padding:28px 72px;align-items:center;justify-content:space-between}
  article{width:600px;margin-left:48px} header{position:absolute;top:75px;font:bold 34px sans-serif}
  b{background:#ffd779;color:#543000;padding:8px 15px;border-radius:9px;font-size:22px;margin-left:22px;vertical-align:middle}
  h1{font:bold 72px/1.06 sans-serif;letter-spacing:-3px;margin:26px 0}
  span{font:bold 22px monospace;color:#d2fa69;text-transform:uppercase;letter-spacing:3px}
  p{color:#d8d8cf;margin:0;max-width:540px}img{border-radius:22px;height:844px;margin-right:50px}
  .wide{padding:24px 58px;flex-direction:column}.wide article{margin:0;width:100%;height:120px}.wide img{margin:0;height:auto;width:1160px;border-radius:13px}
  .wide header{top:32px;right:62px;font-size:27px}.wide h1{font-size:36px;letter-spacing:-1px;margin:3px 0}.wide p{font-size:22px;max-width:100%}.wide span{font-size:17px}
  </style><article><header>ShowUp <b>Simulated Fiber</b></header><span></span><h1></h1><p></p></article><img>`);
  const sequence: string[] = [];
  let seconds = 0,
    gifStart = 0,
    gifEnd = 0;
  async function shot(
    duration: number,
    chapter: string,
    title: string,
    body: string,
  ) {
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await page.locator(".net").innerText(), "Simulated Fiber");
    assert.equal(await page.locator("[role=alert]").count(), 0);
    const src =
      "data:image/png;base64," + (await page.screenshot()).toString("base64");
    const wide = page.viewportSize()!.width > 800;
    await frame.evaluate(
      async ({ src, chapter, title, body, wide }) => {
        document.body.className = wide ? "wide" : "";
        document.querySelector("span")!.textContent = chapter;
        document.querySelector("h1")!.textContent = title;
        document.querySelector("p")!.textContent = body;
        const img = document.images[0];
        img.src = src;
        await img.decode();
        if (document.body.scrollHeight > innerHeight)
          throw Error("Frame overflow");
      },
      { src, chapter, title, body, wide },
    );
    const file = seconds + ".png";
    await frame.screenshot({ path: dir + "/" + file });
    sequence.push("file " + file, "duration " + duration);
    seconds += duration;
  }
  await page.goto(base + "event/" + id);
  await page.getByLabel("Door alias").fill("Comet");
  await page
    .getByText("RSVP for free")
    .evaluate((el) => el.scrollIntoView({ block: "center" }));
  await shot(
    4,
    "01 / Guest",
    "RSVP for free.",
    "Comet wants a seat. Orbit has already locked a deposit via Bottle.",
  );
  await page.getByText("RSVP for free").click();
  await page.getByText("Get deposit invoice").waitFor();
  await shot(
    4,
    "02 / Guest",
    "Claim a seat.",
    "A free RSVP records interest. Only a confirmed hold reserves a chair.",
  );
  await page.getByText("Get deposit invoice").click();
  await page.getByText("Alice · direct").waitFor();
  await page
    .locator(".costs")
    .evaluate((el) => window.scrollBy(0, el.getBoundingClientRect().top - 158));
  await shot(
    5,
    "03 / Guest",
    "Lock 1 CKB.",
    "Comet uses the direct demo wallet. The payment stays in flight until the hub cancels or settles it.",
  );
  engine.db
    .prepare("UPDATE tickets SET qr=? WHERE event=? AND name='Comet'")
    .run("sample-door-ticket-for-docs-only", id);
  await page.getByText("Alice · direct").click();
  const qr = page.locator(".admit svg");
  const svg = await qr.evaluate((el) =>
    new XMLSerializer().serializeToString(el),
  );
  const privateTicket = page.url();
  gifStart = seconds;
  await shot(
    3,
    "04 / Ticket",
    "Bring the QR.",
    "Comet has a confirmed seat. The door team can scan the ticket or check the guest in by alias.",
  );
  await page.goto(base + "door/" + id + "/" + door);
  await page.getByText("Checked in 0 / 2").waitFor();
  await camera(page, svg);
  // Pause the first decoded scan while capturing the live viewfinder.
  let release!: () => void;
  const scan = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    "**/check",
    async (route) => {
      await scan;
      await route.continue();
    },
    { times: 1 },
  );
  const decoded = page.waitForRequest("**/check");
  await page.getByText("Scan a ticket").click();
  await decoded;
  await shot(
    2,
    "05 / Door",
    "Scan once.",
    "Two deposits are held. Comet arrives first.",
  );
  release();
  await page
    .locator(".overlay.success")
    .getByText(/Refunded in/)
    .waitFor();
  await shot(
    4,
    "06 / Door",
    "Balance released.",
    "The hub cancels the hold. Comet gets the full deposit back without a second payment.",
  );
  await page.locator(".overlay.duplicate").waitFor();
  await shot(
    3,
    "07 / Door",
    "Same ticket?",
    "A repeat scan flags the duplicate and leaves attendance unchanged.",
  );
  await page.getByText("Stop camera").click();
  await page.getByText("Checked in 1 / 2").waitFor();
  await page.goto(privateTicket);
  await page.getByText(/Alice spendable/).waitFor();
  await page.getByText("0 CKB routing fee").waitFor();
  await shot(
    4,
    "08 / Guest",
    "Back in the wallet.",
    "Comet’s ticket shows the shared wallet’s spendable balance before and after cancellation.",
  );
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(base + "manage/" + id + "/" + owner);
  await page.getByText("Advance to event end").waitFor();
  await page.getByRole("button", { name: /Show all \d+/ }).click();
  await page
    .locator(".call")
    .getByText(/cancel_invoice/)
    .waitFor();
  await page.getByText(/Hub liquidity · ≈/).waitFor();
  async function frameDashboard() {
    await page
      .locator(".stats")
      .evaluate((el) =>
        window.scrollBy(0, el.getBoundingClientRect().top - 116),
      );
    const stats = await page.locator(".stats").boundingBox();
    const activity = await page.locator(".diagnostics").boundingBox();
    assert.ok(
      stats &&
        stats.y >= 105 &&
        activity &&
        activity.y + activity.height <= 800,
    );
  }
  await page.getByText(/1 remaining × 1 CKB/).waitFor();
  await frameDashboard();
  await shot(
    4,
    "09 / Organiser",
    "One deposit left to resolve.",
    "Comet’s 1 CKB is released. Orbit’s 1 CKB is still held.",
  );
  gifEnd = seconds;
  await page.getByText("Advance to event end").click();
  await page.getByRole("button", { name: "Close event" }).click();
  await shot(
    4,
    "10 / Organiser",
    "Close after the event.",
    "Only the unscanned deposit is eligible for settlement.",
  );
  await page
    .getByRole("dialog")
    .getByText("Close event", { exact: true })
    .click();
  await page.getByText(/1 CKB collected on hub/).waitFor();
  await page.getByText("SHA-256 matches").waitFor();
  await page
    .locator(".call")
    .getByText(/settle_invoice/)
    .waitFor();
  await frameDashboard();
  await shot(
    5,
    "11 / Organiser",
    "One released. One forfeited.",
    "The hub collects Orbit’s deposit. The organiser must still pay the fund manually.",
  );
  await page.getByRole("button", { name: "Record payout" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Record payout" })
    .click();
  await page.locator(".ledger .payout").getByText("SHA-256 matches").waitFor();
  await page.getByText("Verify ledger signature").click();
  await page.getByText(/Manual payout preimage verified/).waitFor();
  await page
    .locator(".ledger")
    .evaluate((el) => window.scrollBy(0, el.getBoundingClientRect().top - 112));
  await shot(
    5,
    "12 / Ledger",
    "Verify the payout record.",
    "The organiser records a separate payment. Verify the signed receipt and confirm the hash with the fund.",
  );
  assert.deepEqual(errors, []);
  sequence.push(sequence.at(-2)!);
  writeFileSync(dir + "/frames.txt", sequence.join("\n") + "\n");
  function encode(...args: string[]) {
    execFileSync("ffmpeg", ["-v", "error", "-y", ...args], { cwd: dir });
  }
  encode(
    "-f",
    "concat",
    "-i",
    "frames.txt",
    "-t",
    String(seconds),
    "-vf",
    "fps=10,format=yuv420p",
    "-c:v",
    "libvpx-vp9",
    "-threads",
    "4",
    "-speed",
    "4",
    "-crf",
    "27",
    "-b:v",
    "0",
    "demo.webm",
  );
  encode(
    "-ss",
    String(gifStart),
    "-t",
    String(gifEnd - gifStart),
    "-i",
    "demo.webm",
    "-filter_complex",
    "fps=4,scale=800:-2:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse=dither=bayer",
    "-loop",
    "0",
    "demo.gif",
  );
  for (const [name, limit] of [
    ["demo.webm", 15000000],
    ["demo.gif", 5000000],
  ] as const) {
    const bytes = statSync(dir + "/" + name).size;
    assert.ok(bytes > 0 && bytes < limit);
    copyFileSync(dir + "/" + name, "dist/" + name);
    console.log(name, bytes, "bytes");
  }
} finally {
  await browser.close();
  server.close();
  await server.drained;
  rmSync(dir, { recursive: true, force: true });
}
