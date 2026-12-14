import { test } from "node:test";
import assert from "node:assert/strict";
import { gzipSync } from "node:zlib";
import { compare, describe } from "./release.ts";
import current from "../docs/release/current.json" with { type: "json" };

test("parity requires the exact document and all features inside the compressed payload", async () => {
  const html = (labels: string[]) =>
    'atob("' +
    gzipSync(JSON.stringify({ js: labels.join(" ") })).toString("base64") +
    '")';
  const full = html(current.features);
  const local = describe(Buffer.from(full));
  const check = (s: string) => compare(local, async () => new Response(s));
  assert.ok((await check(full)).match);
  assert.ok(!(await check(full + " ")).match);
  const older = await check(html([]) + current.features.join(" "));
  assert.ok(!older.match && older.missing.includes("Verify a ledger"));
  await assert.rejects(check("invalid"), /payload/);
  await assert.rejects(
    compare(local, async () => new Response(null, { status: 503 })),
    /503/,
  );
  await assert.rejects(
    compare(local, async () => {
      throw Error("offline");
    }),
    /offline/,
  );
});
