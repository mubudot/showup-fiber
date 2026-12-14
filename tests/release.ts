import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
  lstatSync,
} from "node:fs";
import { gunzipSync } from "node:zlib";
import { scan } from "./privacy.ts";

const target = "https://showup-fiber.pages.dev/";
const manifest = "docs/release/current.json";
const features = [
  "Verify a ledger",
  "Load public mock example",
  "Attendance rate",
  "Deposits returned to attendees",
  "Asia/Taipei",
  "Stable deposit (simulated)",
  "tUSD demo",
];

export function describe(bytes: Buffer) {
  const payload = bytes.toString().match(/atob\("([a-zA-Z\d+/=]+)"\)/)?.[1];
  if (!payload) throw Error("Missing disk payload");
  const { js } = JSON.parse(
    gunzipSync(Buffer.from(payload, "base64"), {
      maxOutputLength: 8000000,
    }).toString(),
  );
  return {
    bytes: bytes.length,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    features: features.filter((label) => js.includes(label)),
  };
}
export async function compare(local: ReturnType<typeof describe>, get = fetch) {
  const response = await get(target, {
    redirect: "error",
    signal: AbortSignal.timeout(15000),
    cache: "no-store",
  });
  if (response.status !== 200) throw Error("Hosted HTTP " + response.status);
  const chunks: Uint8Array[] = [];
  let size = 0;
  if (!response.body) throw Error("Missing response body");
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > 3000000) throw Error("Oversize hosted response");
    chunks.push(chunk);
  }
  const hosted = describe(Buffer.concat(chunks));
  const missing = features.filter((label) => !hosted.features.includes(label));
  return {
    hosted,
    missing,
    match:
      !missing.length &&
      local.sha256 === hosted.sha256 &&
      local.bytes === hosted.bytes,
  };
}
async function main() {
  const file = readFileSync("dist/showup.html");
  const local = describe(file);
  scan(file.toString());
  assert.deepEqual(
    local.features,
    features,
    "Local build missing required features",
  );
  console.log("Local", local);
  const mode = process.argv[2];
  if (mode === "--refresh")
    writeFileSync(manifest, JSON.stringify(local, null, 2) + "\n");
  assert.deepEqual(
    local,
    JSON.parse(readFileSync(manifest, "utf8")),
    "Unreviewed local build. Check the candidate manifest.",
  );
  if (mode === "--stage" || mode === "--refresh") {
    const dir = "dist/pages";
    mkdirSync(dir, { recursive: true });
    assert.ok(lstatSync(dir).isDirectory());
    const names = readdirSync(dir);
    if (names.length) {
      assert.deepEqual(names, ["index.html"]);
      assert.ok(lstatSync(dir + "/index.html").isFile());
    }
    writeFileSync(dir + "/index.html", file);
    console.log("Staged only dist/pages/index.html");
    return;
  }
  const { hosted, missing, match } = await compare(local);
  // Keep the latest successful observation outside the deploy directory.
  // Offline docs tests use it only for the matching local candidate.
  writeFileSync(
    "dist/parity.json",
    JSON.stringify({ local: local.sha256, hosted: hosted.sha256 }) + "\n",
  );
  console.log("Hosted", hosted);
  if (!match) {
    console.error(
      "Hosted differs from local. Missing:",
      missing.join(", ") || "none",
    );
    process.exitCode = 1;
  } else console.log("in sync");
}
if (import.meta.main)
  main().catch((error) => {
    console.error("Release check failed:", error.message);
    process.exitCode = 1;
  });
