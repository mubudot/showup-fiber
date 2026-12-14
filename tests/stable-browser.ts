import type { Page } from "playwright-core";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { verifyExtension, verifyLedger } from "../verify-ledger.ts";

export async function stableFlow(page: Page) {
  const nav = page.getByRole("navigation", { name: "Demo roles" });
  async function fits() {
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "tUSD overflow",
    );
  }
  async function role(name: string) {
    await nav.getByRole("link", { name, exact: true }).click();
    await page.locator("main h1").first().waitFor();
    await fits();
  }
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  async function confirm(name: string) {
    await button(name).click();
    await page.locator("dialog[open] button[value=yes]").click();
  }
  async function download(selector: string) {
    const [file] = await Promise.all([
      page.waitForEvent("download"),
      page.locator(selector).click(),
    ]);
    return readFileSync(await file.path(), "utf8");
  }
  await role("tUSD demo");
  await page.getByText("Stable deposit (simulated)", { exact: true }).waitFor();
  await page
    .getByText(/10 tUSD/)
    .first()
    .waitFor();
  const opening = JSON.parse(
    await download(".ledger > .line :is(button, a[download])"),
  );
  assert.equal(opening.payload.version, 4);
  await role("tUSD RSVP");
  await page.getByLabel("Door alias").fill("Visitor");
  await button("RSVP for free").click();
  await button("Get deposit invoice").click();
  await page.getByText("Lock 5 tUSD", { exact: true }).waitFor();
  assert.equal(await button("Fiber node").count(), 0);
  await button("Alice · direct").click();
  await page.locator(".admit svg").waitFor();
  for (const alias of ["Visitor", "Alice"]) {
    await role("tUSD Door");
    await page.getByLabel("Find a guest").fill(alias);
    await confirm("Check in");
    await page
      .locator(".scan.success")
      .getByText(/Refunded in .*5 tUSD/)
      .waitFor();
    await role(alias === "Alice" ? "tUSD Alice" : "tUSD ticket");
    await page.getByText("5 tUSD released").waitFor();
    await page.getByText("0 tUSD routing fee").waitFor();
  }
  await role("tUSD demo");
  await button("Advance to event end").click();
  await confirm("Close event");
  await page.getByText(/Payer fees on forfeits 0.001 tUSD/).waitFor();
  await confirm("Record payout");
  await page.getByText("Payout recorded", { exact: false }).first().waitFor();
  await role("tUSD Bob");
  await page.getByText("5 tUSD forfeited").waitFor();
  await page.getByText("0.001 tUSD routing fee").waitFor();
  await role("tUSD demo");
  const csv = await download('a[download="showup-roster.csv"]');
  assert.equal(csv.match(/"tUSD \(simulated\)","5","5000000"/g)?.length, 3);
  await button("Verify ledger signature").click();
  await page.locator(".checks[data-paid]").waitFor();
  await button("Event report").click();
  const report = page.locator(".report");
  await report.waitFor();
  await fits();
  const body = await report.innerText();
  for (const text of [
    "10 tUSD · 10,000,000 base units",
    "5 tUSD · 5,000,000 base units",
    "0.001 tUSD · 1,000 base units",
    "Simulated tUSD",
    "Signed checkpoint · v4",
  ])
    assert.ok(body.includes(text), text);
  assert.doesNotMatch(body, /shannon|\bCKB\b/i);
  const pdf = await page.pdf({ format: "A4", preferCSSPageSize: true });
  assert.equal(pdf.toString("latin1").match(/\/Type\s*\/Page\b/g)?.length, 1);
  const final = JSON.parse(await download(".report a[download]"));
  assert.equal((await verifyLedger(final)).receipts, 1);
  assert.equal(final.payload.payout.amount, 5000000);
  await verifyExtension(opening, final);
  await button("Back to dashboard").click();
  await role("tUSD minimum");
  await button("Advance to event end").click();
  await page.getByText(/Quorum releases 2/).waitFor();
  const missed = JSON.parse(
    await download(".ledger > .line :is(button, a[download])"),
  );
  assert.equal(missed.payload.version, 4);
  assert.deepEqual(
    missed.payload.rows.map((r: { status: string }) => r.status),
    ["Refunded", "Refunded"],
  );
  await verifyLedger(missed);
  await nav.getByText("Verify a ledger").click();
  const input = page.locator('.verify input[type="file"]');
  const file = (doc: unknown, i: number) => ({
    name: "head" + i + ".json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(doc)),
  });
  await page.getByLabel(/Signer public key/).fill(final.publicKey);
  await input.setInputFiles([final, opening].map(file));
  await page.getByText(/v4 · tUSD · 6 decimals/).waitFor();
  assert.equal(await page.locator(".verify [data-result=pass]").count(), 8);
  assert.equal(await page.locator(".verify .card a").count(), 0);
  for (const swap of [{ asset: "CKB" }, { decimals: 8 }]) {
    await input.setInputFiles(file(final, 0));
    await page.getByText(/v4 · tUSD · 6 decimals/).waitFor();
    const bad = structuredClone(final);
    Object.assign(bad.payload, swap);
    await input.setInputFiles(file(bad, 1));
    await page
      .locator(".verify [data-result=fail]")
      .getByText("✗ Metadata")
      .waitFor();
  }
  await page.getByRole("link", { name: "Create event" }).click();
  await page.getByLabel("Deposit asset").selectOption("tUSD");
  await page.getByLabel("Event name").fill("Custom stable event");
  await page.getByLabel("Venue or meeting place").fill("Studio");
  await page.getByLabel("Deposit per guest").fill("7");
  await page.locator(".pass").getByText("7 tUSD").waitFor();
  await button("Create event").click();
  await page.getByText("Custom stable event", { exact: true }).waitFor();
  await page.getByText(/Simulated tUSD · 6 decimals/).waitFor();
  await fits();
}
