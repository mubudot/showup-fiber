// One disposable disk workshop, no server, wallet or external requests.
import { chromium, type Locator } from "playwright-core";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { tmpdir } from "node:os";
import {
  mkdtempSync,
  rmSync,
  writeFileSync,
  copyFileSync,
  statSync,
} from "node:fs";
import { execFileSync } from "node:child_process";
import { checkFrame, shots, pitchProof, scanMedia } from "./pitch-proof.ts";

const dir = mkdtempSync(tmpdir() + "/showup-pitch-");
const browser = await chromium.launch({ channel: "chrome" });
try {
  const context = await browser.newContext({
    offline: true,
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1.5,
    locale: "en-US",
    timezoneId: "Asia/Taipei",
  });
  const url = pathToFileURL("dist/showup.html").href;
  const errors: string[] = [];
  context.on("request", (request) => {
    if (request.url().split("#")[0] !== url)
      errors.push(request.resourceType());
  });
  context.on("console", (msg) => {
    if (msg.type() === "error") errors.push("Console error");
  });
  context.on("weberror", () => errors.push("Page error"));
  context.setDefaultTimeout(8500);
  const frame = await context.newPage(),
    page = await context.newPage();
  await frame.setContent(`<style>
 *{box-sizing:border-box}body{background:#191914;color:#f7f6f1;margin:0 44px;font-family:Arial,sans-serif}
 header{height:88px;display:flex;align-items:center;gap:26px}b{color:#d2fa69;font-size:30px;letter-spacing:-1px}
 h1{font-size:34px;letter-spacing:-1px;white-space:nowrap}
 span{margin-left:auto;background:#ffda7e;color:#382200;padding:9px 18px;border-radius:24px;font-size:21px;font-weight:700}
 img{display:block;width:1192px;height:518px;border-radius:18px}
 p{display:flex;align-items:center;height:102px;margin:0;font-size:27px;line-height:1.32;text-wrap:balance}
 footer{position:fixed;bottom:0;left:0;height:7px;background:#d2fa69}
 </style><header><b>ShowUp</b><h1></h1><span></span></header><img><p></p><footer></footer>`);
  const text = (name: string) => page.getByText(name, { exact: true }).first();
  const role = (name: string) =>
    page.locator(".roles").getByText(name, { exact: true }).click();
  const accept = () => page.locator("dialog[open] button[value=yes]").click();
  async function start() {
    if (index) await page.goto("about:blank");
    await page.goto(url);
    await page.locator(".guide").waitFor();
    await page.addStyleTag({
      content: `
     html{scroll-behavior:auto!important}
     .report{padding-top:132px}
     .admit svg, .fullqr svg, .qr, textarea, main:not(:has(.replay)) code, .report code, .verify .card small{display:none!important}
     .admit button:after{content:"Private QR hidden";padding:24px;color:var(--ink)}
   `,
    });
  }
  async function go(index: number, step: string) {
    await page.waitForFunction(
      (n) => document.querySelectorAll(".guide .done").length === n,
      index,
    );
    await page.locator(".guide").getByText("Go", { exact: true }).click();
    await page.locator('[data-step="' + step + '"]:focus').waitFor();
    await page.keyboard.press("Enter");
  }
  const frames: string[] = [];
  let index = 0;
  async function take(at: number, selector: string | Locator, offset = 0) {
    const { start, title, caption } = shots[index++];
    assert.equal(at, start);
    const label =
      at >= 108 && at < 147
        ? "Archived testnet"
        : at === 88 || at === 92
          ? "Public mock · Simulated Fiber"
          : "Simulated Fiber";
    const target =
      typeof selector === "string" ? page.locator(selector).first() : selector;
    await target.waitFor();
    await page.evaluate(
      (show) => {
        const header = document.querySelector("header")!;
        header.style.opacity = show ? "1" : "0";
      },
      at === 0 || at >= 147,
    );
    await page.evaluate(() => document.fonts.ready);
    await target.evaluate((el, offset) => {
      const r = el.getBoundingClientRect();
      window.scrollBy(0, r.top + Math.min(r.height, 518) / 2 - 360 + offset);
    }, offset);
    const visible = await page.evaluate(() => {
      const walker = document.createTreeWalker(
        document.body,
        NodeFilter.SHOW_TEXT,
      );
      let out = "";
      while (walker.nextNode()) {
        const node = walker.currentNode;
        const range = new Range();
        range.selectNodeContents(node);
        const rect = range.getBoundingClientRect();
        if (rect.height && rect.bottom >= 101 && rect.top < 619)
          out += node.textContent + "\n";
      }
      if (
        Array.from(
          document.querySelectorAll(".admit svg,.qr,.fullqr svg,textarea"),
        ).some((el) => el.getBoundingClientRect().height)
      )
        throw Error("Unmasked QR");
      return out;
    });
    checkFrame(visible + "\n" + title + "\n" + caption);
    const image = await page.screenshot({
      clip: { x: 44, y: 101, width: 1192, height: 518 },
      animations: "disabled",
    });
    await frame.evaluate(
      async ({ title, caption, label, progress, src }) => {
        document.querySelector("span")!.textContent = label;
        document.querySelector("h1")!.textContent = title;
        document.querySelector("p")!.textContent = caption;
        document.querySelector("footer")!.style.width = progress + "%";
        document.images[0].src = src;
        await document.images[0].decode();
        const p = document.querySelector("p")!;
        if (
          p.scrollHeight > p.clientHeight ||
          document.body.scrollWidth > innerWidth
        )
          throw Error("Caption overflow");
      },
      {
        title,
        caption,
        label,
        progress: (index / shots.length) * 100,
        src: "data:image/png;base64," + image.toString("base64"),
      },
    );
    const file = start + ".png";
    await frame.screenshot({ path: dir + "/" + file });
    scanMedia(dir + "/" + file);
    frames.push(
      "file " + file,
      "duration " + ((shots[index]?.start ?? 160) - start),
    );
    console.log(start, title);
  }
  await start();
  await take(0, ".guide", 210);
  await text("Verify ledger signature").click();
  await page.getByText(/First verified head/).waitFor();
  await take(6, ".checks");
  await role("RSVP");
  await page.getByLabel("Door alias").fill("Visitor");
  await take(12, "main form", -86);
  await text("RSVP for free").click();
  await text("Get deposit invoice").waitFor();
  await take(17, ".pill", 54);
  await text("Get deposit invoice").click();
  await text("Alice · direct").waitFor();
  await take(22, ".costs", 70);
  await text("Alice · direct").click();
  await page.locator(".admit").waitFor();
  await take(28, ".pill", 80);
  await role("Door");
  await page.getByLabel("Find a guest").fill("Visitor");
  await text("Check in").click();
  await take(34, "dialog[open]");
  await accept();
  const refunded = page.locator(".scan.success").getByText(/Refunded in/);
  await take(39, refunded);
  await role("My ticket");
  await take(44, ".outcome.released", -55);
  await go(0, "alice");
  await accept();
  await take(49, refunded);
  await go(1, "advance");
  await page.locator('[data-step="close"]:enabled').waitFor();
  await take(54, ".stats");
  await go(2, "close");
  await accept();
  await take(59, page.getByText(/Payer fees on forfeits 0.001 CKB/));
  await role("Bob");
  await take(66, ".outcome.collected", -40);
  await go(3, "payout");
  await take(73, "dialog[open]");
  await accept();
  await go(4, "verify");
  await take(78, ".checks[data-paid]");
  await text("Event report").click();
  await take(83, ".report-tools", 172);
  await text("Back to dashboard").click();
  await role("Verify a ledger");
  await text("Load public mock example").click();
  await page.getByText(/Matches CKB testnet/).waitFor();
  await take(88, ".verify .card");
  await page.getByText(/Try changing/).click();
  await take(92, '[data-result="fail"]');
  await role("Minimum dashboard");
  await take(96, ".stats");
  await text("Advance to event end").click();
  await page.getByText(/Quorum releases 2/).waitFor();
  await take(102, ".stats");
  await role("Testnet replay");
  const replay = async (at: number, step: string) => {
    await page
      .locator(".playback aside")
      .getByRole("button", { name: step })
      .click();
    await page
      .locator(".playback article")
      .getByText(step, { exact: true })
      .waitFor();
    await take(at, ".playback article");
  };
  await text("Via Bottle").click();
  await replay(108, "Door refund");
  await replay(113, "Bob locked via Bottle");
  await replay(119, "Bob forfeited at close");
  await text("Direct payout").click();
  await replay(125, "Check-in released the hold");
  await replay(131, "No-show settled");
  await replay(137, "Manual payout recorded");
  await take(143, ".archive-anchor", -190);
  await start();
  await take(147, ".guide", 180);
  await take(153, ".guide", 185);
  assert.deepEqual(errors, []);
  assert.equal(index, shots.length);
  console.log(
    "Zero subrequests, page errors or console errors. Frame checks passed.",
  );
  frames.push(frames.at(-2)!);
  writeFileSync(dir + "/shots.txt", frames.join("\n") + "\n");
  function encode(...args: string[]) {
    execFileSync(
      "ffmpeg",
      ["-v", "error", "-y", "-f", "concat", "-i", "shots.txt", ...args],
      { cwd: dir },
    );
  }
  encode(
    "-t",
    "160",
    "-vf",
    "format=yuv420p,fps=30",
    "-c:v",
    "libvpx-vp9",
    "-threads",
    "8",
    "-row-mt",
    "1",
    "-deadline",
    "realtime",
    "-cpu-used",
    "7",
    "-crf",
    "30",
    "-b:v",
    "0",
    "demo.webm",
  );
  encode(
    "-filter_complex",
    "select='eq(n,0)+eq(n,7)+eq(n,11)+eq(n,14)+eq(n,15)+eq(n,16)+eq(n,17)+eq(n,22)+eq(n,28)',setpts=N*2/TB,scale=768:432:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse=dither=bayer",
    "-fps_mode",
    "vfr",
    "-final_delay",
    "200",
    "-loop",
    "0",
    "demo.gif",
  );
  for (const name of ["demo.webm", "demo.gif"]) {
    const file = dir + "/" + name;
    const size = statSync(file).size;
    assert.ok(
      size > 0 && size < (name.endsWith("gif") ? 1000000 : 15000000),
      name + " " + size,
    );
    console.log(name, size, "bytes");
    scanMedia(file);
  }
  for (const name of ["demo.webm", "demo.gif"])
    copyFileSync(dir + "/" + name, "docs/" + name);
  writeFileSync(
    "docs/pitch.json",
    JSON.stringify(pitchProof(), null, 2) + "\n",
  );
} finally {
  await browser.close();
  rmSync(dir, { recursive: true, force: true });
}
