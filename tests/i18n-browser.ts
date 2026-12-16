// Playwright Chrome bilingual verification across English and Simplified Chinese.
// Uses the packaged disk+live HTML with fully mocked local API routes (no real testnet).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { chromium, type Page } from "playwright-core";
import { withLive } from "../live/page.ts";

const pageOrigin = "https://pages.invalid";
const apiOrigin = "https://api.invalid";
const diskHtml = readFileSync("dist/showup.html", "utf8");
const liveHtml = diskHtml.includes("data-live=")
  ? diskHtml
      .replace(/connect-src [^;]+;/, "connect-src " + apiOrigin + ";")
      .replace(/data-live="[^"]+"/, 'data-live="' + apiOrigin + '"')
  : withLive(diskHtml, apiOrigin);

const syntheticHash = "0x" + "a1b2c3d4".repeat(8);
const syntheticReturn = "0x" + "f0e1d2c3".repeat(8);

async function fits(page: Page, label: string) {
  const ok = await page.evaluate(
    () => document.documentElement.scrollWidth <= innerWidth,
  );
  assert.ok(ok, "Horizontal overflow on " + label);
}

async function chineseLines(page: Page, view: string) {
  const splits = await page.evaluate(async () => {
    await document.fonts.ready;
    const words = new Intl.Segmenter("zh", { granularity: "word" });
    const errors: string[] = [];
    for (const phrase of document.querySelectorAll(".phrase")) {
      const parent = phrase.parentElement!;
      if (/flex|grid/.test(getComputedStyle(parent).display))
        errors.push("Phrase is a layout item in " + parent.tagName);
    }
    const selector =
      ".heading p, .verify p, .terms p, .replay p, .quorum p, small, #live-run p, .live-progress";
    for (const el of document.querySelectorAll(selector)) {
      if (!el.getClientRects().length) continue;
      // Segment the whole paragraph independently of any presentation spans.
      const text = el.textContent ?? "";
      if (!/\p{Script=Han}/u.test(text)) continue;
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      const rows: number[] = [];
      while (walker.nextNode()) {
        const node = walker.currentNode as Text;
        for (let i = 0; i < node.length; i++) {
          range.setStart(node, i);
          range.setEnd(node, i + 1);
          const box = range.getBoundingClientRect();
          rows.push(box.top + box.height / 2);
        }
      }
      function check(index: number, word: string) {
        if (Math.abs(rows[index] - rows[index + word.length - 1]) > 5)
          errors.push(word + " in " + text);
      }
      for (const { segment, index, isWordLike } of words.segment(text)) {
        if (isWordLike && /\p{Script=Han}/u.test(segment)) check(index, segment);
      }
      // Some ICU dictionaries split 在线 and 手续费 into smaller words.
      for (const m of text.matchAll(
        /在线|链上|手续费|枢纽|额度|自动|确认|周[一二三四五六日]|IP 网段|退出退回 \d+|\d+(?:\.\d+)? (?:分钟|小时|秒|次|CKB|tUSD)/g,
      )) check(m.index, m[0]);
      if (el.closest(".terms") && /。 |归入 工作坊基金/.test(text))
        errors.push("Unexpected space in " + text);
    }
    return errors;
  });
  assert.deepEqual(splits, [], view);
}

async function openHoldDetails(page: Page) {
  await page.locator(".terms summary").click();
  const summary = page.locator(".terms details[open] > summary");
  assert.equal(await summary.innerText(), "Fiber 冻结详情");
  // Selection includes layout-induced newlines that textContent omits.
  const copied = await summary.evaluate((el) => {
    const selection = window.getSelection()!;
    selection.selectAllChildren(el);
    const text = selection.toString();
    selection.removeAllRanges();
    return text;
  });
  assert.equal(copied, "Fiber 冻结详情");
}

// Baseline measured in the English build before Chinese typography changes.
// Include inherited fonts and tracking, which can change even when boxes fit.
async function englishType(page: Page, expected: Record<string, string>) {
  assert.equal(await page.locator("html").getAttribute("lang"), "en");
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  for (const [selector, value] of Object.entries(expected)) {
    const actual = await page
      .locator(selector)
      .first()
      .evaluate((el) => {
        const s = getComputedStyle(el);
        return [
          s.fontFamily,
          s.fontSize,
          s.fontWeight,
          s.lineHeight,
          s.letterSpacing,
        ].join(" ");
      });
    assert.equal(actual, value, selector);
  }
}

const browser = await chromium.launch({ channel: "chrome" });
try {
  // 1. Default locale en-US vs zh-CN, URL override, localStorage persistence, in-place switching
  for (const width of [390, 1280]) {
    const context = await browser.newContext({
      viewport: { width, height: 844 },
      locale: "en-US",
    });
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));

    let mockMode: "idle" | "held" | "rateLimitFixed" | "rateLimitDynamic" | "rateLimitOne" = "idle";
    let healthLimits: Record<string, unknown> = {
      amount: 1,
      reserve: 10,
      concurrent: 1,
      perHour: 3,
      perClientDay: 6,
      perDay: 200,
      settledPerDay: 20,
      timeoutSeconds: 120,
      noShowSeconds: 15,
    };
    await page.route("**/*", async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.origin === pageOrigin && url.pathname === "/") {
        return route.fulfill({ contentType: "text/html", body: liveHtml });
      }
      if (url.pathname === "/favicon.ico") {
        return route.fulfill({ status: 204 });
      }
      if (url.origin === apiOrigin && url.pathname === "/api/health") {
        return route.fulfill({
          json: {
            nodes: { hub: true, alice: true, bob: true },
            channelReady: true,
            spendable: { alice: 499, hub: 51 },
            reserveOk: true,
            limits: healthLimits,
            today: { runs: 4, settledOrReserved: 1 },
            active: false,
            paused: false,
            reason: null,
          },
        });
      }
      if (url.origin === apiOrigin && url.pathname === "/api/run") {
        if (mockMode === "rateLimitFixed") {
          return route.fulfill({
            status: 429,
            json: {
              error: "Three runs per hour per network. Try again later.",
            },
          });
        }
        if (mockMode === "rateLimitDynamic") {
          return route.fulfill({
            status: 429,
            json: {
              error: "120 runs per hour per network. Try again later.",
            },
          });
        }
        if (mockMode === "rateLimitOne") {
          return route.fulfill({
            status: 429,
            json: {
              error: "1 run per network in 24 hours. Try again later.",
            },
          });
        }
        return route.fulfill({
          status: 201,
          json: {
            key: "a".repeat(32),
            phase: "held",
            paymentHash: syntheticHash,
            returnHash: syntheticReturn,
            deadline: Date.now() + 95000,
            closesAt: null,
            reason: null,
          },
        });
      }
      return route.abort();
    });

    // First visit with en-US -> English default
    await page.goto(pageOrigin);
    await page.locator(".guide").waitFor();
    assert.equal(await page.locator("html").getAttribute("lang"), "en");
    assert.equal(
      await page.locator("#live-entry button").innerText(),
      "Live testnet run",
    );
    await fits(page, "home-en-" + width);
    const phone = width === 390;
    await englishType(page, {
      ".heading h1": phone
        ? "Space, sans-serif 38px 700 41.04px -1.9px"
        : "Space, sans-serif 57px 700 61.56px -2.85px",
      ".heading p": "DM, sans-serif 16px 400 24.8px normal",
      ".stats .mono": "ui-monospace, monospace 11px 600 15.95px 1.2px",
      ".stats strong": "Space, sans-serif 38px 700 41.04px -1.9px",
      ".metrics h2": "Space, sans-serif 20px 700 21.6px -0.7px",
      ".ledger h2": "Space, sans-serif 22px 700 23.76px -0.77px",
      ".guide b": phone
        ? "DM, sans-serif 14px 700 16.1px normal"
        : "DM, sans-serif 16px 700 23.2px normal",
      ".roles a": phone
        ? "DM, sans-serif 13px 700 18.85px normal"
        : "DM, sans-serif 14px 700 20.3px normal",
    });

    // Record current hash route and advance simulation state before switching language
    const initialHash = await page.evaluate(() => location.hash);
    assert.ok(initialHash.startsWith("#manage/"));

    // Switch to Chinese via header toggle — must NOT reload or change hash
    await page.locator(".lang-switch").getByRole("button", { name: "中文" }).click();
    assert.equal(await page.locator("html").getAttribute("lang"), "zh-CN");
    assert.equal(await page.evaluate(() => location.hash), initialHash);
    assert.equal(
      await page.evaluate(() => localStorage.getItem("showup.lang")),
      "zh",
    );
    await page.locator("#live-entry button").getByText("实时测试网运行").waitFor();
    await page.locator(".guide").getByText("为 Alice 签到").waitFor();
    await fits(page, "home-zh-" + width);
    await page.locator(".liquidity small").first().waitFor();
    await chineseLines(page, "dashboard-" + width);
    await page.getByRole("heading", { name: "工作坊基金" }).waitFor();
    const titleLines = await page.locator(".heading h1").evaluate((el) =>
      Math.round(el.clientHeight / parseFloat(getComputedStyle(el).lineHeight)),
    );
    const navRows = await page.locator(".roles a").evaluateAll((links) =>
      new Set(links.map((a) => a.getBoundingClientRect().top)).size,
    );
    assert.equal(titleLines, 1);
    assert.equal(navRows, phone ? 2 : 1);

    // Reload preserves localStorage choice (zh)
    await page.reload();
    await page.locator(".guide").waitFor();
    assert.equal(await page.locator("html").getAttribute("lang"), "zh-CN");
    await page.locator("#live-entry button").getByText("实时测试网运行").waitFor();

    // URL ?lang=en wins over localStorage="zh"
    await page.goto(pageOrigin + "/?lang=en");
    await page.locator(".guide").waitFor();
    assert.equal(await page.locator("html").getAttribute("lang"), "en");
    await page.locator("#live-entry button").getByText("Live testnet run").waitFor();

    // URL ?lang=zh wins over localStorage="en"
    await page.evaluate(() => localStorage.setItem("showup.lang", "en"));
    await page.goto(pageOrigin + "/?lang=zh");
    await page.locator(".guide").waitFor();
    assert.equal(await page.locator("html").getAttribute("lang"), "zh-CN");
    await page.locator("#live-entry button").getByText("实时测试网运行").waitFor();

    // Open Live testnet run modal in zh (3/6 -> 120/200 -> missing limits -> fixed & dynamic 429s -> held with hash)
    await page.locator("#live-entry button").click();
    const dialog = page.locator("#live-run");
    await dialog
      .getByText("已就绪 · 今日已用 4 / 200 次。同一 IP 网段每小时最多 3 次，24 小时最多 6 次。")
      .waitFor();
    assert.equal(
      await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
      true,
    );

    await chineseLines(page, "live-" + width);
    const originalIntro = await dialog.locator(".live-intro").textContent();
    const fill = await dialog.locator(".live-intro").evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const rects = Array.from(range.getClientRects());
      const first = rects.filter((r) => Math.abs(r.top - rects[0].top) < 3);
      const box = el.getBoundingClientRect();
      return (Math.max(...first.map((r) => r.right)) - box.left) / box.width;
    });
    assert.ok(fill > 0.85, "Chinese intro should use the available width");
    for (const phrase of ["本次运行", "IP 网段", "24 小时"]) {
      const unit = dialog.getByText(phrase, { exact: true });
      assert.equal(await unit.evaluate((el) => el.getClientRects().length), 1);
    }

    // Check 120 / 200 per-network limits in zh, and verify EN renders "120 per hour and 200 in 24 hours"
    healthLimits = { ...healthLimits, perHour: 120, perClientDay: 200 };
    await dialog.locator(".live-top button").click();
    await page.locator("#live-entry button").click();
    await dialog
      .getByText("已就绪 · 今日已用 4 / 200 次。同一 IP 网段每小时最多 120 次，24 小时最多 200 次。")
      .waitFor();
    await dialog.locator(".live-top button").click();
    await page.locator(".lang-switch").getByRole("button", { name: "EN" }).click();
    await page.locator("#live-entry button").click();
    await englishType(page, {
      "#live-run h2": "Space, sans-serif 28.8px 700 normal -1.008px",
      ".live-intro": "DM, sans-serif 16px 400 24.8px normal",
      ".live-progress": "DM, sans-serif 16px 650 23.2px normal",
      ".live-foot": "DM, sans-serif 13px 400 18.85px normal",
      ".live-actions button": "DM, sans-serif 15.68px 650 normal normal",
    });
    await dialog
      .getByText("Ready · 4 of 200 daily runs used. Per network, up to 120 per hour and 200 in 24 hours.")
      .waitFor();
    await dialog.locator(".live-top button").click();
    await page.locator(".lang-switch").getByRole("button", { name: "中文" }).click();
    // Missing per-network limits omits per-network sentence cleanly
    healthLimits = { perDay: 200 };
    await page.locator("#live-entry button").click();
    await dialog.locator('[data-act="start"]').waitFor();
    assert.equal(
      await dialog.locator(".live-progress").innerText(),
      "已就绪 · 今日已用 4 / 200 次。",
    );
    healthLimits = { ...healthLimits, perHour: 120, perClientDay: 200 };

    // Trigger fixed 429, dynamic 120/h 429, and singular 1-run/24h 429 in Chinese
    mockMode = "rateLimitFixed";
    await dialog.locator('[data-act="start"]').click();
    await dialog.getByText("你所在的 IP 网段每小时最多运行 3 次，请稍后再试。").waitFor();

    mockMode = "rateLimitDynamic";
    await dialog.locator('[data-act="refresh"]').click();
    await dialog.locator('[data-act="start"]').waitFor();
    await dialog.locator('[data-act="start"]').click();
    await dialog.getByText("你所在的 IP 网段每小时最多运行 120 次，请稍后再试。").waitFor();

    mockMode = "rateLimitOne";
    await dialog.locator('[data-act="refresh"]').click();
    await dialog.locator('[data-act="start"]').waitFor();
    await dialog.locator('[data-act="start"]').click();
    await dialog.getByText("你所在的 IP 网段 24 小时内最多运行 1 次，请稍后再试。").waitFor();

    // Refresh back to ready and start mocked run -> displays payment hash and Chinese status
    mockMode = "held";
    await dialog.locator('[data-act="refresh"]').click();
    await dialog.locator('[data-act="start"]').waitFor();
    await dialog.locator('[data-act="start"]').click();
    await dialog.getByText(/已冻结 1 CKB/).waitFor();
    assert.equal(await dialog.locator("code").first().innerText(), syntheticHash);
    await dialog.locator(".live-top button").click();
    await dialog.waitFor({ state: "hidden" });

    await page.locator(".roles a").getByText("Alice", { exact: true }).click();
    await openHoldDetails(page);
    const timeline = page.locator(".timeline li span");
    assert.deepEqual((await timeline.allTextContents()).slice(0, 3), [
      "已开具账单", "Received", "Locked",
    ]);

    await chineseLines(page, "Alice-" + width);
    for (const name of ["Bob", "Nova", "报名页"]) {
      await page.locator(".roles a").getByText(name, { exact: true }).click();
      await openHoldDetails(page);
      await page.locator(".terms details[open] p").first().waitFor();
      await chineseLines(page, name + "-" + width);
    }
    for (const name of ["成团控制台", "tUSD 演示"]) {
      await page.locator(".roles a").getByText(name, { exact: true }).click();
      if (name === "成团控制台") await page.locator(".quorum p").waitFor();
      else await page.locator(".stats strong").first().getByText("tUSD").waitFor();
      await page.locator(".liquidity small").first().waitFor();
      await chineseLines(page, name + "-" + width);
    }

    await page.locator(".roles a").getByText("tUSD 报名页", { exact: true }).click();
    await openHoldDetails(page);
    await chineseLines(page, "tUSD RSVP-" + width);

    // Verify a ledger in zh, then switch back to en while results stay rendered
    await page.locator('.roles a[href="#verify"]').click();
    await page.locator(".verify h1").getByText("验证账本").waitFor();
    await page.locator(".verify button.primary").click();
    await page.locator(".verify").getByText(/与 CKB 测试网交易/).waitFor();
    await fits(page, "verify-zh-" + width);
    await chineseLines(page, "verified-" + width);

    // Switch back to EN while on #verify -> results re-render in English without reloading
    await page.locator(".lang-switch").getByRole("button", { name: "EN" }).click();
    assert.equal(await page.locator("html").getAttribute("lang"), "en");
    await page.locator(".verify h1").getByText("Verify a ledger").waitFor();
    await page.locator(".verify").getByText(/Matches CKB testnet output 0/).waitFor();
    await fits(page, "verify-en-" + width);
    const sectionTitle = phone
      ? "Space, sans-serif 32px 700 34.56px -1.6px"
      : "Space, sans-serif 46px 700 49.68px -2.3px";
    await englishType(page, { ".verify h1": sectionTitle });

    // Testnet replay in zh and en
    await page.locator('.roles a[href="#replay"]').click();
    await page.locator(".replay h1").getByText("Testnet replay").waitFor();
    await englishType(page, { ".replay h1": sectionTitle });
    await page.locator(".lang-switch").getByRole("button", { name: "中文" }).click();
    await page.locator(".replay h1").getByText("测试网回放").waitFor();
    await page.locator(".playback h2").first().getByText("锁定第 1 个席位").waitFor();
    await fits(page, "replay-zh-" + width);
    for (const run of await page.locator(".runs button").all()) {
      await run.click();
      for (const step of await page.locator(".playback li button").all()) {
        await step.click();
        await chineseLines(page, "replay-" + width);
      }
    }

    // Clicking EN/中文 updates an existing ?lang= query via history.replaceState (keeping hash), so reload keeps the choice
    await page.goto(pageOrigin + "/?lang=zh#verify");
    await page.locator(".verify h1").getByText("验证账本").waitFor();
    await page.locator(".lang-switch").getByRole("button", { name: "EN" }).click();
    assert.equal(await page.evaluate(() => location.search), "?lang=en");
    assert.equal(await page.evaluate(() => location.hash), "#verify");
    await page.reload();
    await page.locator(".verify h1").getByText("Verify a ledger").waitFor();
    assert.equal(await page.locator("html").getAttribute("lang"), "en");

    // Older engines still preserve compounds and the exact text for copying.
    await page.addInitScript(() => {
      Object.defineProperty(Intl, "Segmenter", { value: undefined });
    });
    await page.goto(pageOrigin + "/?lang=zh");
    await page.locator(".liquidity").getByText("额度", { exact: true }).waitFor();
    await page.locator("#live-entry button").click();
    await dialog.getByText("本次运行", { exact: true }).waitFor();
    assert.equal(await dialog.locator(".live-intro").textContent(), originalIntro);

    assert.deepEqual(errors, []);
    await context.close();
    console.log("Bilingual browser test passed at", width, "px");
  }

  // 2. First visit with zh-CN browser locale auto-selects Chinese on offline file:// disk & tour builds
  for (const [label, file] of [
    ["disk", "dist/showup.html"],
    ["tour", "docs/showup.html"],
  ] as const) {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      locale: "zh-CN",
      offline: true,
    });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    await page.goto(pathToFileURL(file).href);
    await page.waitForFunction(() => document.documentElement.lang === "zh-CN");
    await fits(page, label + "-zh-390");
    if (label === "tour") {
      await page.getByText("Fiber Builders Night", { exact: true }).first().waitFor();
      await page.locator('[data-action="go:Alice"]').click();
      await page.getByText("已开具账单 → Received → Locked").waitFor();
    }
    await page.locator(".lang-switch").getByRole("button", { name: "EN" }).click();
    await page.waitForFunction(() => document.documentElement.lang === "en");
    await fits(page, label + "-en-390");
    await context.close();
    console.log("Offline file:// zh-CN auto-detect & switch passed for", label);
  }

  // 3. Regression: blocked localStorage getter (SecurityError) must not crash disk, tour, or Pages builds
  const blockStorageScript = () => {
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new DOMException("Access is denied", "SecurityError");
      },
      configurable: true,
    });
  };
  for (const [label, target] of [
    ["disk", pathToFileURL("dist/showup.html").href],
    ["tour", pathToFileURL("docs/showup.html").href],
    ["pages", pageOrigin + "/"],
  ] as const) {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      locale: "en-US",
      offline: label !== "pages",
    });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(blockStorageScript);
    if (label === "pages") {
      await page.route("**/*", async (route) => {
        const url = new URL(route.request().url());
        if (url.origin === pageOrigin && url.pathname === "/") {
          return route.fulfill({ contentType: "text/html", body: liveHtml });
        }
        return route.fulfill({ status: 204 });
      });
    }
    await page.goto(target);
    await page.locator("header .lang-switch").waitFor();
    assert.equal(await page.locator("html").getAttribute("lang"), "en");
    await page.locator(".lang-switch").getByRole("button", { name: "中文" }).click();
    await page.waitForFunction(() => document.documentElement.lang === "zh-CN");
    await page.locator(".lang-switch").getByRole("button", { name: "EN" }).click();
    await page.waitForFunction(() => document.documentElement.lang === "en");
    assert.deepEqual(errors, [], "Unexpected pageerror with blocked localStorage on " + label);
    await context.close();
    console.log("Blocked localStorage regression passed for", label);
  }
} finally {
  await browser.close();
}
