import { chromium } from "playwright-core";
import { pathToFileURL } from "node:url";
import { readFileSync } from "node:fs";
import { verifyLedger, verifyExtension } from "../verify-ledger.ts";
import assert from "node:assert/strict";

const browser = await chromium.launch({ channel: "chrome" });
const url = pathToFileURL("docs/showup.html").href;
try {
  for (const width of [390, 1280]) {
    const page = await browser.newPage({
      offline: true,
      locale: "en-US",
      viewport: { width, height: 844 },
    });
    page.setDefaultTimeout(5000);
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });
    page.on("request", (req) => {
      if (req.url() !== url) errors.push(req.resourceType());
    });
    async function click(name: string) {
      await page.getByRole("button", { name, exact: true }).click();
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        name,
      );
    }
    async function download() {
      const saved = page.waitForEvent("download");
      await click("Download");
      return JSON.parse(readFileSync(await (await saved).path(), "utf8"));
    }
    await page.goto(url);
    await page.getByText("Guest list").waitFor();
    const first = await download();
    assert.equal(first.payload.simulated, true);
    await click("RSVP");
    const alias = "<Visitor>";
    await page.getByLabel("Door alias").fill(alias);
    await click("RSVP for free");
    await click("Lock 1 CKB");
    await page.getByText("<Visitor> · Locked").waitFor();
    await click("Door");
    for (const name of [alias, "Alice"])
      await page
        .locator(".row")
        .filter({ hasText: name })
        .getByText("Check in")
        .click();
    await click("Alice");
    await page.getByText(/1 CKB released/).waitFor();
    await click("Dashboard");
    await click("Advance to event end");
    await click("Close event");
    await page.getByText(/0.001 CKB payer fee/).waitFor();
    await page.clock.setFixedTime(first.payload.generated_at - 60000);
    await click("Record payout");
    await click("Verify ledger signature");
    await page.getByText(/Payout preimage verified/).waitFor();
    const paid = await download();
    await verifyExtension(first, paid);
    assert.equal(paid.payload.payout.amount, 1e8);
    assert.equal((await verifyLedger(paid)).receipts, 1);
    await click("Minimum");
    await click("Advance to event end");
    const missed = await download();
    await verifyLedger(missed);
    assert.deepEqual(
      missed.payload.rows.map((r: { status: string }) => r.status),
      ["Refunded", "Refunded"],
    );
    await page.reload();
    assert.notEqual((await download()).publicKey, first.publicKey);
    await page.close();
    assert.deepEqual(errors, []);
    console.log(
      "Offline guided tour passed at " + width + " px, zero subrequests.",
    );
  }
} finally {
  await browser.close();
}
