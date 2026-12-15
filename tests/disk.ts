import { stableFlow } from "./stable-browser.ts";
import { checkReport } from "./report-browser.ts";
import archive from "../docs/anchor.json" with { type: "json" };
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { recordings } from "../web/recordings.ts";
import { chromium } from "playwright-core";
import { verifyExtension, verifyLedger } from "../verify-ledger.ts";

const browser = await chromium.launch({ channel: "chrome" });
const url = pathToFileURL("dist/showup.html").href;
try {
  for (const width of [390, 1280]) {
    const page = await browser.newPage({
      viewport: { width, height: 844 },
      locale: "en-US",
      offline: true,
    });
    page.setDefaultTimeout(7000);
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text().slice(0, 100));
    });
    page.on("request", (req) => {
      if (req.url() !== url && !req.url().startsWith(url + "#"))
        errors.push("Unexpected request " + req.resourceType());
    });
    const nav = page.getByRole("navigation", { name: "Demo roles" });
    async function role(name: string) {
      await nav.getByRole("link", { name, exact: true }).click();
      await page.locator("main h1").first().waitFor();
      assert.ok(
        await page
          .getByText("Simulated Fiber", { exact: true })
          .first()
          .isVisible(),
      );
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        name,
      );
    }
    async function confirm(name: string) {
      await page.getByRole("button", { name, exact: true }).click();
      await page
        .getByRole("dialog")
        .getByRole("button", { name, exact: true })
        .click();
    }
    async function snapshot() {
      const download = page.waitForEvent("download");
      await page.getByText("Download signed snapshot").click();
      return JSON.parse(readFileSync(await (await download).path(), "utf8"));
    }
    async function check(alias: string) {
      await role("Door");
      await page.getByLabel("Find a guest").fill(alias);
      await confirm("Check in");
      await page
        .locator(".scan.success")
        .getByText(/Refunded in/)
        .waitFor();
    }
    await page.goto(url);
    await page.getByText("Reload to reset").waitFor();
    const guide = page.locator(".guide");
    const jump = async (step: string) => {
      await guide.locator('[aria-current="step"]').waitFor();
      await guide.getByText("Go", { exact: true }).click();
      await page.locator('[data-step="' + step + '"]:focus').waitFor();
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await page.keyboard.press("Enter");
    };
    await page.locator(".call").first().waitFor();
    assert.equal(await page.locator(".call").count(), 5);
    await page.getByRole("button", { name: /Show all \d+/ }).click();
    assert.ok((await page.locator(".call").count()) > 5);
    for (const [i, step] of [
      "alice",
      "advance",
      "close",
      "payout",
      "verify",
    ].entries()) {
      await page.waitForFunction(
        (n) => document.querySelectorAll(".guide .done").length === n,
        i,
      );
      await jump(step);
      if (["alice", "close", "payout"].includes(step))
        await page.getByRole("dialog").locator("button[value=yes]").click();
    }
    await guide.locator(".done").nth(4).waitFor();
    await page
      .locator(".checks")
      .getByText(/Manual payout preimage verified/)
      .waitFor();
    assert.equal(await page.locator(".liquidity").count(), 0);
    const feed = page.locator(".diagnostics > details:first-child");
    assert.equal(
      await feed.locator("summary:first-child").innerText(),
      "Fiber activity",
    );
    assert.equal(
      await feed.evaluate((el) => getComputedStyle(el).marginTop),
      "0px",
    );
    async function anchored(record: typeof archive.mock) {
      const row = page.locator(".archive-anchor");
      await row
        .getByText(/anchored on CKB testnet/)
        .or(row.filter({ hasText: /anchored on CKB testnet/ }))
        .waitFor();
      assert.ok(
        (await row.innerText()).includes(record.block.toLocaleString("en-US")),
      );
      assert.equal(
        await row.locator("a[target]").getAttribute("href"),
        "https://pudge.explorer.nervos.org/transaction/" + record.tx,
      );
    }
    await anchored(archive.mock);
    await checkReport(page, 3, 100000);
    await guide.getByRole("link").click();
    await anchored(archive);
    await page.locator(".replay").waitFor();
    for (const hash of ["#replay/", "#replay?ref=test"]) {
      await page.goto(url + hash);
      await page.reload();
      await page.locator(".replay").waitFor();
    }
    await role("Dashboard");
    await guide.getByLabel("Dismiss guide").click();
    assert.equal(await guide.count(), 0);
    await page.getByText("Verify ledger signature").click();
    await page.getByText(/First verified head/).waitFor();
    const initial = await snapshot();
    assert.equal(initial.payload.simulated, true);
    await nav.getByRole("link", { name: "Testnet replay" }).click();
    await page.getByText("Archived testnet", { exact: true }).waitFor();
    const card = page.locator("main article");
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    await button("Play").click();
    await card.getByText("Check-in released the hold").waitFor();
    await button("Pause").click();
    await button("Previous step").click();
    assert.ok(await button("Previous step").isDisabled());
    for (const run of recordings) {
      await button(run.name).click();
      for (const [i, step] of run.steps.entries()) {
        if (i) await button("Next step").click();
        await card.getByText(step.title, { exact: true }).waitFor();
        assert.equal(await card.locator("code").textContent(), step.hash);
        assert.equal(
          await card.locator("strong").textContent(),
          String(step.after),
        );
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
      }
      assert.ok(await button("Next step").isDisabled());
      await button("Play again").click();
      await card.getByText(run.steps[0].title, { exact: true }).waitFor();
    }
    await page.getByRole("button", { name: /Bob’s balance restored/ }).click();
    await button("Play again").waitFor();
    await role("Dashboard");
    assert.deepEqual(await snapshot(), initial);
    await role("RSVP");
    await page.getByLabel("Door alias").fill("Visitor");
    await page.getByText("RSVP for free").click();
    await page.getByText("Get deposit invoice").click();
    await page.getByText("Alice · direct").click();
    await page.locator(".admit svg").waitFor();
    await check("Visitor");
    await role("My ticket");
    await page.getByText("1 CKB released").waitFor();
    await check("Alice");
    await role("Alice");
    await page.getByText(/Alice spendable/).waitFor();
    await page.getByText("0 CKB routing fee").waitFor();
    await role("Dashboard");
    const oldDoor = await page.getByText("Door scanner").getAttribute("href");
    await page.getByText("Staff access").click();
    await confirm("Rotate door link");
    await page.waitForFunction(
      (old) =>
        document
          .querySelector('a[href^="#door/"].button')
          ?.getAttribute("href") !== old,
      oldDoor,
    );
    await role("Door");
    await page.getByText("Checked in 3 / 4").waitFor();
    await role("Dashboard");
    await page.getByText("Advance to event end").click();
    await confirm("Close event");
    await page.getByText(/Payer fees on forfeits 0.001 CKB/).waitFor();
    await confirm("Record payout");
    await role("Bob");
    await page.getByText("1 CKB forfeited").waitFor();
    await role("RSVP");
    await page.getByText("Verify ledger signature").click();
    for (const row of [
      "Signature valid",
      "Receipts verified · 1/1",
      "Manual payout preimage verified",
      "Chain extended",
    ])
      await page.locator(".checks").getByText(row).waitFor();
    const final = await snapshot();
    await verifyExtension(initial, final);
    assert.equal(final.payload.payout.amount, 1e8);
    assert.equal((await verifyLedger(final)).receipts, 1);
    await role("Nodes");
    await page
      .getByText(/497.998 CKB/)
      .first()
      .waitFor();
    await role("Minimum dashboard");
    await page.getByText("Advance to event end").click();
    await page.getByText(/Quorum releases 2/).waitFor();
    const missed = await snapshot();
    await verifyLedger(missed);
    assert.deepEqual(
      missed.payload.rows.map((r: { status: string }) => r.status),
      ["Refunded", "Refunded"],
    );
    await page.reload();
    await page.getByText("Checked in · 1 / 3").waitFor();
    assert.notEqual((await snapshot()).publicKey, initial.publicKey);
    await nav.getByRole("link", { name: "Testnet replay" }).click();
    await page.reload();
    await card.getByText("First seat locked").waitFor();
    await nav.getByText("Verify a ledger").click();
    await page.reload();
    await page.getByText("Load public mock example").click();
    const panel = page.locator(".verify");
    await panel.getByText(/Matches CKB testnet output 0/).waitFor();
    assert.equal(await panel.locator('[data-result="pass"]').count(), 8);
    assert.ok((await panel.innerText()).includes(archive.mock.commitment));
    assert.ok(
      (await panel.locator("a").getAttribute("href"))?.endsWith(
        archive.mock.tx,
      ),
    );
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await panel.getByText(/Try changing/).click();
    const failure = panel.locator('[data-result="fail"]');
    await failure.getByText("✗ Signature").waitFor();
    assert.equal(await panel.locator("a").count(), 0);
    assert.doesNotMatch(await panel.innerText(), /Matches CKB testnet/);
    const picker = panel.locator("input[type=file]");
    const changed = JSON.parse(
      readFileSync("docs/story/anchored.json", "utf8"),
    );
    changed.payload.deposit++;
    await picker.setInputFiles("docs/story/opening.json");
    await panel.getByText(/sequence 1, no anchor record/).waitFor();
    await picker.setInputFiles({
      name: "edit.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(changed)),
    });
    await failure.getByText("✗ Signature").waitFor();
    assert.equal(await panel.locator("a").count(), 0);
    await picker.setInputFiles([
      "docs/story/anchored.json",
      "docs/story/opening.json",
    ]);
    await panel.getByText(/Matches CKB testnet/).waitFor();
    assert.match(await panel.innerText(), /Signer pin · Not checked/);
    await panel.getByLabel(/Signer public key/).fill("wrong");
    await picker.setInputFiles("docs/story/anchored.json");
    await failure.getByText("✗ Signer pin").waitFor();
    assert.equal(await panel.locator("a").count(), 0);
    await stableFlow(page);
    await page.close();
    assert.deepEqual(errors, []);
    console.log("Disk sandbox passed at " + width + " px, zero subrequests.");
  }
} finally {
  await browser.close();
}
