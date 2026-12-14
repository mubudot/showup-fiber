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
