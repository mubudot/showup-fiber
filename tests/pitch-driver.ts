import assert from "node:assert/strict";
import type { Locator, Page } from "playwright-core";
import { setTimeout as sleep } from "node:timers/promises";
import { checkFrame } from "./pitch-proof.ts";

export const zone = "Asia/Taipei";
export const fps = 30,
  seconds = 160;
export type Point = { x: number; y: number };
export type Motion = { start: number; end: number; from: Point; to: Point };
export type Trace = {
  moves: Motion[];
  clicks: number[];
  zooms: (Point & { start: number; end: number })[];
};

export function curve({ from, to, start, end }: Motion, t: number): Point {
  const u = Math.min(1, Math.max(0, (t - start) / (end - start)));
  const s = u * u * (3 - 2 * u);
  const bend = 0.19 * s * (1 - s);
  return {
    x: from.x + (to.x - from.x) * s - (to.y - from.y) * bend,
    y: from.y + (to.y - from.y) * s + (to.x - from.x) * bend,
  };
}

export async function prepare(page: Page) {
  await page.locator(".guide").waitFor();
  await page.addStyleTag({
    content: `
    html {scroll-behavior:smooth!important;scroll-padding-bottom:210px}
    body {padding-bottom:300px}
    .admit svg,.fullqr svg,.qr,textarea,main:not(:has(.replay)) code,.report code,.verify .card small,
    .narrow .entry small,.report time+small,.report>small:first-of-type {display:none!important}
    .admit button::after{content:"Private QR hidden";color:#484840;display:block;padding:32px;background:#e9e8df;border-radius:12px}
    .admit small{visibility:hidden}
    .report{padding-top:22px}
    .report-tools{margin-bottom:10px}
    .report h2{margin-top:10px}
    .scan.overlay{bottom:205px;top:165px;gap:10px}
    .scan.overlay strong{font-size:66px}
    dialog[open]{margin:auto;bottom:160px}
    .replay .playback{gap:14px}
    .replay .playback article{gap:9px;padding:16px 24px}
    .playback .balance{margin:8px 0;padding:10px 20px}
    ::view-transition-old(root),::view-transition-new(root){animation-duration:400ms;animation-timing-function:ease-in-out}
    html.switching{scroll-behavior:auto!important}
  `,
  });
  await page.evaluate(() => document.fonts.ready);
  assert.equal(
    await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone),
    zone,
  );
  // Inspect every changed visible state, including intermediate React renders.
  await page.evaluate(() => {
    const states = new Set<string>();
    const sample = () => {
      const masked = [
        ...document.querySelectorAll(".admit svg,.qr,.fullqr svg,textarea"),
      ].every((el) => !el.getClientRects().length);
      states.add(masked ? document.body.innerText : "UNMASKED_QR");
    };
    new MutationObserver(sample).observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
    });
    sample();
    Object.assign(window, {
      readStates: () => {
        sample();
        const batch = [...states];
        states.clear();
        return batch;
      },
    });
  });
}

export async function perform(page: Page, start: number, rehearsal = false) {
  const trace: Trace = { moves: [], clicks: [], zooms: [] };
  const time = () => (Date.now() - start) / 1000;
  const until = async (at: number) => {
    if (!rehearsal) await sleep(Math.max(0, (at - time()) * 1000));
  };
  const role = (name: string) =>
    page.locator(".roles").getByText(name, { exact: true });
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true }).first();
  const step = (name: string) =>
    page.locator('[data-step="' + name + '"]:enabled');
  const accept = page.locator("dialog[open] button[value=yes]");
  const go = page.locator(".guide").getByText("Go", { exact: true });
  const checks = page.locator(".checks");
  let pos = { x: 1010, y: 327 };
  await page.mouse.move(pos.x, pos.y);
  async function audit() {
    for (const state of await page.evaluate(
      () => (window as any).readStates() as string[],
    )) {
      assert.ok(state !== "UNMASKED_QR", "Unmasked ticket or invoice");
      checkFrame(state);
    }
  }
  // Wait for browser-initiated focus/scroll first. Never let a locator
  // teleport the pointer or scroll its target automatically.
  async function settle() {
    await page.evaluate(async () => {
      let last = scrollY,
        still = 0;
      for (let i = 0; i < 110 && still < 4; i++) {
        await new Promise(requestAnimationFrame);
        still = scrollY === last ? still + 1 : 0;
        last = scrollY;
      }
    });
  }
  async function reveal(loc: Locator, center = false) {
    await loc.waitFor();
    await settle();
    const scrolled = await loc.evaluate((el, center) => {
      const r = el.getBoundingClientRect();
      const top =
        document.querySelector("header")?.getBoundingClientRect().bottom ?? 0;
      if (
        !center &&
        (el.closest("header,dialog") || (r.top >= top + 6 && r.bottom <= 592))
      )
        return false;
      window.scrollBy({
        top: r.top + Math.min(r.height, 386) / 2 - (top + 606) / 2,
        behavior: "smooth",
      });
      return true;
    }, center);
    if (scrolled) {
      await sleep(85);
      await settle();
    }
    const rect = await loc.boundingBox();
    assert.ok(rect);
    return {
      x: rect.x + rect.width / 2,
      y: rect.y + Math.min(rect.height, 386) / 2,
    };
  }
  async function move(to: Point) {
    assert.ok(
      to.y > 5 && to.y < 595 && to.x > 5 && to.x < 1275,
      "Control outside recording " + JSON.stringify(to),
    );
    const begin = time();
    const duration = rehearsal
      ? 0.1
      : 0.42 + Math.min(0.48, Math.hypot(to.x - pos.x, to.y - pos.y) / 2100);
    const motion = { start: begin, end: begin + duration, from: pos, to };
    trace.moves.push(motion);
    while (time() < motion.end) {
      const { x, y } = curve(motion, time());
      await page.mouse.move(x, y);
      await sleep(5);
    }
    await page.mouse.move(to.x, to.y);
    pos = to;
  }
  function focus(point: Point, duration: number) {
    const start = time();
    const last = trace.zooms.at(-1);
    if (last) last.end = Math.min(last.end, start);
    trace.zooms.push({
      ...point,
      start,
      end: Math.min(start + duration, seconds - 0.5),
    });
  }
  async function click(at: number, loc: Locator, fade = false, zoom = 0) {
    await until(at);
    const p = await reveal(loc);
    if (zoom)
      focus(
        (await loc.evaluate((el) => el.matches("input")))
          ? { ...p, x: Math.min(p.x, 290) }
          : p,
        zoom,
      );
    await move(p);
    await sleep(105);
    const hit = await loc.evaluate(
      (el, p) => el.contains(document.elementFromPoint(p.x, p.y)),
      p,
    );
    assert.ok(hit, "Control obscured at " + at);
    // Wrap only a chapter change in Chrome's native old/new view dissolve.
    // No frames are removed from the recording.
    if (fade)
      await loc.evaluate((el) => {
        el.addEventListener(
          "click",
          (ev) => {
            ev.preventDefault();
            ev.stopImmediatePropagation();
            const transition = document.startViewTransition(async () => {
              document.documentElement.classList.add("switching");
              (el as HTMLElement).click();
              await new Promise((resolve) => setTimeout(resolve, 120));
              document.documentElement.classList.remove("switching");
            });
            Object.assign(window, { dissolve: transition.finished });
          },
          { capture: true, once: true },
        );
      });
    await page.mouse.down();
    trace.clicks.push(time());
    await sleep(83);
    await page.mouse.up();
    if (fade) await page.evaluate(() => (window as any).dissolve);
    console.log(at, time().toFixed(2), fade ? "dissolve" : "click");
    await audit();
  }
  async function type(at: number, label: string) {
    await click(at, page.getByLabel(label), false, 3.1);
    await page.keyboard.type("Visitor", { delay: rehearsal ? 25 : 128 });
  }
  async function observe(at: number, loc: Locator, duration = 0) {
    await until(at);
    const p = await reveal(loc, true);
    if (duration) {
      // Keep the label at the left edge of a wide card within the zoom.
      const x = await loc.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return r.left + Math.min(180, r.width / 2);
      });
      focus({ x, y: p.y }, duration);
    }
    await move({ x: p.x + Math.min(295, (1240 - p.x) * 0.8), y: p.y + 24 });
    await audit();
  }
  await observe(1.1, page.locator(".metrics"), 2.7);
  await click(4.2, step("verify"));
  await page.getByText(/First verified head/).waitFor();
  await observe(6.9, checks, 3.4);
  await click(10.9, role("RSVP"), true);
  await type(12.4, "Door alias");
  await click(15.8, button("RSVP for free"), true);
  await click(19.3, button("Get deposit invoice"));
  await click(23.9, button("Alice · direct"), true);
  await page.locator(".admit").waitFor();
  await observe(27.2, page.locator(".pill"), 4.2);
  await click(32.4, role("Door"), true);
  await type(34, "Find a guest");
  await click(36.7, button("Check in"));
  await click(38.2, accept, false, 2.6);
  const refund = page.locator(".scan.success").getByText(/Refunded in/);
  await refund.waitFor();
  await click(42.1, role("My ticket"), true);
  await observe(43.9, page.locator(".outcome.released"), 2.5);
  await click(46.4, go, true);
  await click(47.7, step("alice"));
  await click(49.1, accept);
  await refund.waitFor();
  await click(51.9, go, true);
  await click(53.8, step("advance"), false, 2.7);
  await step("close").waitFor();
  await click(56.9, go);
  await click(58.1, step("close"));
  await click(59.8, accept);
  await observe(61.4, page.getByText(/Payer fees on forfeits 0.001 CKB/), 3);
  await click(64.6, role("Bob"), true);
  await observe(66.3, page.locator(".outcome.collected"), 3.2);
  await click(69.6, go, true);
  await click(71.4, step("payout"));
  await click(73.3, accept, false, 2.5);
  await step("verify").waitFor();
  await page
    .getByText(/Payout recorded/)
    .first()
    .waitFor();
  await click(75.9, go);
  await click(77.2, step("verify"));
  await observe(78.6, page.locator(".checks[data-paid]"), 2.5);
  await click(81.1, button("Event report"), true);
  await page.locator(".report time").filter({ hasText: zone }).waitFor();
  await observe(82.85, page.locator(".report dl"));
  await click(84.5, button("Back to dashboard"), true);
  await click(85.9, role("Verify a ledger"), true);
  await click(87.4, button("Load public mock example"));
  await page.getByText(/Matches CKB testnet/).waitFor();
  await observe(88.9, page.locator(".verify .card"));
  await click(90.3, page.getByText(/Try changing/));
  await observe(91.6, page.locator('[data-result="fail"]'));
  await click(94.2, role("Minimum dashboard"), true);
  await observe(96.7, page.locator(".metrics"));
  await click(99, step("advance"));
  await observe(101.6, page.getByText(/Quorum releases 2/), 3.3);
  await click(105.3, role("Testnet replay"), true);
  await click(106.4, button("Via Bottle"), true);
  const play = async (at: number, title: string) => {
    await click(
      at,
      page.locator(".playback aside").getByRole("button", { name: title }),
    );
    await page
      .locator(".playback article")
      .getByText(title, { exact: true })
      .waitFor();
    await observe(at + 1.4, page.locator(".playback article"), 3.1);
  };
  await play(108.3, "Door refund");
  await play(112.25, "Bob locked via Bottle");
  await play(118.2, "Bob forfeited at close");
  await click(123.25, button("Direct payout"), true);
  await play(125.05, "Check-in released the hold");
  await play(130.25, "No-show settled");
  await play(136.3, "Manual payout recorded");
  await observe(142.6, page.locator(".archive-anchor"), 2.6);
  await click(145.55, role("Dashboard"), true);
  await observe(148.5, page.locator(".metrics"), 3.3);
  await click(152.6, step("verify"));
  await observe(154.3, page.locator(".checks[data-paid]"), 4.1);
  await audit();
  if (!rehearsal) assert.ok(time() < 159.7, "Action sequence ran overtime");
  await until(seconds + 0.35);
  await audit();
  return trace;
}
