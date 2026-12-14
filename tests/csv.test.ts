import assert from "node:assert/strict";
import { test } from "node:test";
import { rosterCsv } from "../web/csv.ts";

test("roster CSV quotes multiline aliases, neutralises formulas and excludes QR tokens", () => {
  const row = {
    qr: "private-qr",
    status: "Locked" as const,
    locked: 1000,
    checked: null,
    finished: null,
    withdrawn: 0,
    quorum_release: 0,
    paid: 1,
    cancel_ms: null,
  };
  const names = ["=CMD()", " +1", "-1", "@x", "\t=2", "\u200B=5", "＝1"];
  const csv = rosterCsv(
    [...names, 'a,"quote"\r\nnext'].map((name) => ({ ...row, name })),
  );
  for (const name of names) assert.ok(csv.includes("\"'" + name + '"'));
  assert.ok(
    csv.includes('"a,""quote""\r\nnext","Locked","1970-01-01T00:00:01.000Z"'),
  );
  assert.ok(!csv.includes(row.qr));
  assert.ok(csv.endsWith("\r\n"));
});

test("CSV separates door, withdrawal, quorum and other completed releases", () => {
  const base = {
    qr: "private",
    name: "Orbit",
    status: "Refunded" as const,
    locked: 1,
    checked: null,
    finished: 3,
    withdrawn: 0,
    quorum_release: 0,
    paid: 1,
    cancel_ms: null,
  };
  const lines = rosterCsv([
    { ...base, checked: 2 },
    { ...base, withdrawn: 1 },
    { ...base, quorum_release: 1 },
    base,
    { ...base, status: "Refunding" },
  ])
    .trim()
    .split("\r\n");
  assert.deepEqual(
    lines.map((l) => l.split(",").at(-1)),
    ["Release reason", "Door", "Withdrawal", "Quorum", "Other", ""].map((s) =>
      JSON.stringify(s),
    ),
  );
});

test("the export identifies a simulated tUSD deposit in whole and indivisible units", () => {
  const guest = {
    name: "Attendee",
    qr: "hidden",
    status: "Locked" as const,
    locked: 10,
    checked: null,
    finished: null,
    withdrawn: 0,
    quorum_release: 0,
    paid: 1,
    cancel_ms: null,
  };
  const csv = rosterCsv([guest], { asset: "tUSD", deposit: 5 });
  assert.match(csv, /"tUSD \(simulated\)","5","5000000"/);
  assert.doesNotMatch(csv, /hidden|CKB/);
  assert.match(
    rosterCsv([guest], { asset: "CKB", deposit: 1 }),
    /"CKB","1","100000000"/,
  );
});
