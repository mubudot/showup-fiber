// Exercise the packaged client against the same HTTP handlers and an isolated
// in-memory Fiber double. Abort all unrecognised requests.
import { chromium } from "playwright-core";
import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { lane } from "./public-fixture.ts";
import { PublicRuns } from "../live/run.ts";
import { publicServer } from "../live/http.ts";
import { withLive } from "../live/page.ts";
import assert from "node:assert/strict";
import { request } from "node:http";

const pageOrigin = "https://pages.invalid",
  backend = "https://api.invalid";
const dir = mkdtempSync(tmpdir() + "/showup-live-client-");
const { f, rpc } = lane();
const html = withLive(readFileSync("dist/showup.html", "utf8"), backend);
const server = publicServer(
  new PublicRuns(dir, rpc),
  backend,
  pageOrigin,
  html,
);
server.listen(0, "localhost");
await once(server, "listening");
const address = server.address();
assert.ok(address && typeof address === "object");
const browser = await chromium.launch({ channel: "chrome" });
try {
  for (const width of [390, 1280]) {
    const origin = width === 390 ? pageOrigin : backend;
    const page = await browser.newPage({
      viewport: { width, height: 844 },
      locale: "en-US",
      deviceScaleFactor: width === 390 ? 3 : 1,
      isMobile: width === 390,
    });
    const unexpected: string[] = [];
    page.on("pageerror", () => unexpected.push("page error"));
    let apiCalls = 0;
    await page.route("**/*", async (route) => {
      const req = route.request(),
        url = new URL(req.url());
      if (url.origin === pageOrigin && url.pathname === "/")
        return route.fulfill({ contentType: "text/html", body: html });
      if (url.pathname === "/favicon.ico")
        return route.fulfill({ status: 204 });
      if (url.origin !== backend) {
        unexpected.push("outside origin");
        return route.abort();
      }
      if (url.pathname.startsWith("/api/")) apiCalls++;
      const headers = {
        ...req.headers(),
        host: url.host,
        "x-real-ip": [192, 0, 2, width === 390 ? 4 : 5].join("."),
      };
      const result = await new Promise<{
        body: Buffer;
        status: number;
        headers: Record<string, string>;
      }>((resolve, reject) => {
        const r = request(
          {
            hostname: "localhost",
            port: address.port,
            path: url.pathname,
            method: req.method(),
            headers,
          },
          (res) => {
            const chunks: Buffer[] = [];
            res.on("data", (c) => chunks.push(c));
            res.on("end", () =>
              resolve({
                body: Buffer.concat(chunks),
                status: res.statusCode!,
                headers: res.headers as Record<string, string>,
              }),
            );
          },
        );
        r.on("error", reject);
        r.end(req.postData() ?? undefined);
      });
      return route.fulfill(result);
    });
    page.setDefaultTimeout(12000);
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async (text: string) => {
            document.body.dataset.copied = text;
          },
        },
      });
    });
    await page.goto(origin);
    await page.locator(".guide").waitFor();
    assert.equal(apiCalls, 0);
    assert.equal(
      await page
        .locator('meta[name="format-detection"]')
        .getAttribute("content"),
      "telephone=no",
    );
    assert.equal(
      await page.locator("#live-entry button").innerText(),
      "Live testnet run",
    );
    const live = page.locator("#live-entry button");
    const replay = page.locator('.roles a[href="#replay"]');
    assert.equal(await replay.innerText(), "Testnet replay");
    await page.keyboard.press("Tab");
    for (const [control, background] of [
      [live, "rgb(210, 250, 105)"],
      [replay, "rgb(247, 246, 241)"],
    ] as const) {
      await control.focus();
      const style = await control.evaluate((el) => {
        const css = getComputedStyle(el);
        return {
          fill: css.backgroundColor,
          ring:
            el.matches(":focus-visible") &&
            css.outlineStyle === "solid" &&
            parseFloat(css.outlineWidth) >= 2,
        };
      });
      assert.deepEqual(style, { fill: background, ring: true });
    }
    await live.click();
    const dialog = page.locator("#live-run");
    await dialog.getByText(/of 200 daily runs used/).waitFor();
    await dialog.locator('[data-act="start"]').click();
    await dialog
      .getByText(/separate from the simulated dashboard and ledger/)
      .waitFor();
    await dialog.getByText(/CKB held.*\d+ s left/).waitFor();
    const deposit = await dialog.locator("code").first().innerText();
    const settle = width === 1280;
    await dialog
      .locator(settle ? '[data-act="no-show"]' : '[data-act="check-in"]')
      .click();
    if (settle) {
      await dialog.getByText(/No-show selected.*\d+ s left/).waitFor();
      await page.reload();
      await page.locator("#live-entry button").click();
    }
    await dialog
      .getByText(
        settle
          ? /Both balances are restored/
          : /Refunded.*Alice’s balance is restored/,
      )
      .waitFor({ timeout: 40000 });
    assert.equal(await dialog.locator("code").count(), settle ? 2 : 1);
    assert.equal(
      await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
      true,
    );
    const hashes = await dialog.locator("code").allTextContents();
    assert.equal(hashes[0], deposit);
    await page.addStyleTag({
      content:
        "a[x-apple-data-detectors] { color: blue; text-decoration: underline; }",
    });
    for (const [i, hash] of hashes.entries()) {
      assert.match(hash, /^0x[0-9a-f]{64}$/);
      const proof = await dialog
        .locator(".live-proof code")
        .nth(i)
        .evaluate((el) => {
          const css = getComputedStyle(el);
          const range = document.createRange();
          range.selectNodeContents(el);
          const lines = Array.from(range.getClientRects());
          const box = el.getBoundingClientRect();
          return {
            background: css.backgroundColor,
            decoration: css.textDecorationLine,
            isolation: css.isolation,
            spaced:
              parseFloat(css.lineHeight) >= 1.6 * parseFloat(css.fontSize),
            wrapped:
              lines.length >= 2 &&
              lines.every(
                (line, j) =>
                  line.left >= box.left &&
                  line.right <= box.right &&
                  line.top >= (j ? lines[j - 1].bottom : box.top) &&
                  line.bottom <= box.bottom,
              ),
          };
        });
      assert.deepEqual(proof, {
        background: "rgb(255, 255, 255)",
        decoration: "none",
        isolation: "isolate",
        spaced: true,
        wrapped: true,
      });
      // Emulate a detector wrapping part of a hash in a link.
      const detector = await dialog
        .locator(".live-proof code")
        .nth(i)
        .evaluate((el) => {
          const link = document.createElement("a");
          link.href = "#";
          link.setAttribute("x-apple-data-detectors", "true");
          const text = el.textContent!;
          link.textContent = text.slice(2, 12);
          el.replaceChildren(text.slice(0, 2), link, text.slice(12));
          const style = getComputedStyle(link);
          return [
            style.color === getComputedStyle(el).color,
            style.textDecorationLine,
          ];
        });
      assert.deepEqual(detector, [true, "none"]);
      await dialog.locator(".live-proof button").nth(i).click();
      assert.equal(
        await page.locator("body").getAttribute("data-copied"),
        hash,
      );
    }
    assert.deepEqual(await dialog.locator("code").allTextContents(), hashes);
    await dialog.getByRole("button", { name: "Done" }).click();
    await dialog.waitFor({ state: "hidden" });
    await page.locator("#live-entry button").click();
    await dialog.locator('[data-act="start"]').waitFor();
    assert.equal(await dialog.locator("code").count(), 0);
    assert.deepEqual(unexpected, []);
    await page.close();
    console.log("Public demo client passed with isolated RPCs at", width, "px");
  }
  assert.equal(f.returns, 1);
  assert.equal(f.cancels, 1);
} finally {
  await browser.close();
  server.close();
  await server.drained;
  rmSync(dir, { recursive: true, force: true });
}
