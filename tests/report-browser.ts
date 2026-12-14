import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import type { Page } from "playwright-core";
import { anchor, headHash, verifyLedger } from "../verify-ledger.ts";
import type { Head } from "../ledger.ts";
import { formatCKB } from "../web/format.ts";

export async function checkReport(page: Page, seats: number, fees: number) {
  await page.getByRole("button", { name: "Event report", exact: true }).click();
  const report = page.locator(".report");
  await report.waitFor();
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  const waiting = page.waitForEvent("download");
  await report.getByText("Download signed snapshot").click();
  const file = await waiting;
  assert.equal(file.suggestedFilename(), "showup-ledger.json");
  const bytes = readFileSync(await file.path(), "utf8");
  const snapshot: Head = JSON.parse(bytes);
  const { receipts } = await verifyLedger(snapshot);
  const { rows, seq, payout, fund, deposit, event } = snapshot.payload;
  assert.equal(rows.length, seats);
  const forfeits = rows.filter((r) => r.status === "Forfeited").length;
  const releases = rows.filter((r) => r.status === "Refunded").length;
  assert.equal(receipts, forfeits);
  assert.ok(rows.every((r) => r.status === "Forfeited" || !r.payment_preimage));
  const text = await report.innerText();
  const commitment = await anchor(snapshot);
  for (const value of [
    "Simulated Fiber",
    event,
    fund,
    await headHash(snapshot),
    commitment,
    "sequence " + seq,
    seats + " invoices",
    rows.filter((r) => r.checked).length + " checked in",
    releases + " released",
    forfeits + " forfeited",
    "0 expired",
    "0 withdrawn",
    "0 pending",
    payout!.payment_hash,
    "Recorded",
  ])
    assert.ok(text.toLowerCase().includes(value.toLowerCase()), value);
  const closed = new Date(snapshot.payload.closed!);
  assert.equal(
    await report.locator("time").textContent(),
    closed.toLocaleString("en-US", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Taipei",
    }) + " · Asia/Taipei",
  );
  assert.ok(text.includes(closed.toISOString()));
  const rate = (
    (rows.filter((r) => r.checked).length * 100) /
    seats
  ).toLocaleString("en-US", { maximumFractionDigits: 1 });
  assert.ok(text.includes("Attendance rate · " + rate + "%"));
  assert.ok(text.includes("Deposits returned to attendees"));
  assert.ok(text.includes("100,000,000 shannons"));
  const amounts = [
    deposit * 1e8,
    releases * deposit * 1e8,
    rows.filter((r) => r.checked && r.status === "Refunded").length *
      deposit *
      1e8,
    forfeits * deposit * 1e8,
    fees,
    payout!.amount,
    payout!.fee,
  ];
  assert.deepEqual(
    await report.locator("dd").allTextContents(),
    amounts.map(
      (n, i) =>
        (i === 5 ? "Recorded · " : "") +
        formatCKB(n) +
        " CKB · " +
        n.toLocaleString("en-US") +
        " shannons",
    ),
  );
  // Random base64 in a verified public key or signature can contain "Bob".
  // Check private fields and links everywhere, aliases in the report and data.
  assert.ok(
    !/#(?:door|ticket|manage)\/|"(?:qr|owner|name|door|secret)"/.test(
      bytes + text,
    ),
    "Unexpected private field or role link in the report",
  );
  const { publicKey, signature, ...data } = snapshot;
  assert.ok(
    !/Alice|Bob/.test(JSON.stringify(data) + text),
    "Unexpected guest alias",
  );
  const cmd = (await report.locator(".verify-command").innerText()).trim();
  assert.equal(cmd, "npm run verify -- showup-ledger.json");
  const dir = mkdtempSync(tmpdir() + "/showup-sheet-");
  try {
    const verify = () =>
      spawnSync(
        process.execPath,
        [resolve("tests/verify.ts"), ...cmd.split(" ").slice(4)],
        { cwd: dir },
      ).status;
    const path = dir + "/" + file.suggestedFilename();
    writeFileSync(path, bytes);
    assert.equal(verify(), 0);
    payout!.fee++;
    writeFileSync(path, JSON.stringify(snapshot));
    assert.equal(verify(), 1);
    const pdf = await page.pdf({ format: "A4", preferCSSPageSize: true });
    assert.equal(pdf.toString("latin1").match(/\/Type\s*\/Page\b/g)?.length, 1);
    const screen = page.viewportSize()!;
    // CSS pixels at 96 dpi for the physical A4 page above.
    await page.setViewportSize({ width: 794, height: 1123 });
    await page.emulateMedia({ media: "print" });
    assert.ok(
      await report.evaluate(
        (el) => el.scrollHeight <= 1123 && el.scrollWidth <= el.clientWidth,
      ),
    );
    // Clear the override so later PDF exports on this page use print CSS.
    await page.emulateMedia({ media: null });
    await page.setViewportSize(screen);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  await report.getByText("Back to dashboard").click();
  await report.waitFor({ state: "detached" });
}
