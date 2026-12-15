import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { gzipSync } from "node:zlib";
import { inspect, scan } from "./privacy.ts";

test("reject contact, host, credential and private role data without echoing it", () => {
  for (const value of [
    ["contact", "example.invalid"].join("@"),
    [192, 0, 2, 1].join("."),
    ["2001", "db8", "", "1"].join(":"),
    ["", "home", "example"].join("/"),
    "sk-" + "a".repeat(30),
    "0x" + "1".repeat(64),
    ...["fibt50000001", "fibm1", "fibt1", "fibd1", "ckt1", "ckb1"].map(
      (p) => p + "q".repeat(70),
    ),
    "#ticket/" + "a".repeat(32),
  ])
    assert.throws(() => inspect("fixture", value), /fixture contains/);
});
test("inspect compressed notices before staging the disk demo", () => {
  const payload = gzipSync(
    JSON.stringify({
      js: "",
      css: "",
      notices: ["contact", "example.invalid"].join("@"),
    }),
  ).toString("base64");
  assert.throws(
    () =>
      scan(
        `default-src 'none' data-simulated data-sandbox data-disk atob("${payload}")`,
      ),
    /notices contains possible email/,
  );
});
test("scan the tracked lite tour in plain text", () => {
  const tour = readFileSync("docs/showup.html", "utf8");
  assert.match(scan(tour, "tour"), /^[0-9a-f]{64}$/);
  assert.throws(
    () => scan(tour + "ckb1" + "q".repeat(70), "tour"),
    /transport/,
  );
});
