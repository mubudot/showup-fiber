import archive from "../docs/anchor.json" with { type: "json" };
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { isIPv6 } from "node:net";
import { gunzipSync } from "node:zlib";
import { ed25519 } from "@noble/curves/ed25519.js";

const patterns = {
  email: /[\w.+-]+@(?:[\w-]+\.)+[a-z]{2,}\b/i,
  address: /\b(?:\d{1,3}\.){3}\d{1,3}\b/,
  path: /\/(?:home|Users|root|workspace|mnt)\/|[a-z]:\\+Users\\+|file:\/\/\/|sourceMappingURL=/i,
  credential:
    /PRIVATE\s+KEY-----|\b(?:gh[pousr]_|github_pat_|sk-|AKIA|xox[baprs]-)[\w-]{12,}|(?:password|api[_-]?key|secret|private[_-]?key)["']?\s*[:=]\s*["'][\w+/=-]{12,}|Bearer [\w.-]{16,}/i,
  transport:
    /FIBER_\w+_URL|https?:\/\/localhost|(?:fib[tdm][0-9]*|ck[bt])1[a-z0-9]{40,}|#(?:manage|door|ticket)\/[\w-]{16,}/i,
};
// Only public payment hashes from the dated reports may enter the player.
const payments = new Set(
  ["E2E.md", "docs/STORY.md", "docs/QUORUM_E2E.md"].flatMap((path) =>
    Array.from(
      readFileSync(path, "utf8")
        .split("## Reproducible simulation")[0]
        .matchAll(/0x([a-f0-9]{64})\b/g),
      (m) => m[1],
    ),
  ),
);
assert.equal(payments.size, 7);
const xudtCodeHash =
  "25c29dc317811a6f6f3985a7a9ebc4838bd388d19d0feeecf0bcd60f6c0975bb";
const published = new Set([
  ...payments,
  // Public xUDT code hash and two ShowUp payment hashes in docs/UDT_E2E.md.
  xudtCodeHash,
  "ab47f5f5c209453e7ea4e67ff1696c0ca4e5ffe1d7cec9ee5b6df6dc64c5506d",
  "b57103980b6b7b39930cc032bc62451891cc7c3ea84ce2ffa43b66477358ae9f",
  archive.tx.slice(2),
  archive.mock.tx.slice(2),
  archive.mock.commitment.slice(2),
]);
// Pin the complete public mock files before allowing their receipt bytes.
for (const [name, digest] of [
  [
    "opening",
    "9c5ba95b776dcb6fe74d179160bd0454acec41649b162976ae37ab238ceba141",
  ],
  [
    "anchored",
    "c63af25c78d49d3dec67310482d938fceb80132a809b579213d690e6e14a5653",
  ],
]) {
  const json = readFileSync("docs/story/" + name + ".json", "utf8");
  assert.equal(createHash("sha256").update(json).digest("hex"), digest);
  for (const [value] of json.matchAll(/[a-f0-9]{64}/g)) published.add(value);
}
const curve = new Set(
  Object.values(ed25519.Point.CURVE()).map((n) => n.toString(16)),
);

export function inspect(label: string, text: string) {
  for (const [kind, pattern] of Object.entries(patterns))
    if (pattern.test(text)) throw Error(label + " contains possible " + kind);
  for (const [value] of text.matchAll(/(?<![\w:])[a-f\d:]{2,39}(?![\w:])/gi))
    // Compressed image streams routinely contain short runs like "::".
    // Frame text, unlike printable runs in binary media, has no length floor.
    if (
      value.includes(":") &&
      isIPv6(value) &&
      (label !== "media" || value.length >= 7)
    )
      throw Error(label + " contains possible address");
  for (const [value] of text.matchAll(/(?<![\da-f])[\da-f]{64}(?![\da-f])/gi))
    if (
      !curve.has(value) &&
      !(label === "tour" && value === xudtCodeHash) &&
      !(label === "js" && published.has(value))
    )
      throw Error(label + " contains unreviewed 32-byte value");
}

export function scan(html: string, mode: "disk" | "tour" = "disk") {
  if (mode === "tour") {
    inspect("tour", html);
    assert.ok(
      html.includes("default-src 'none'") && html.includes("Guided simulation"),
    );
    assert.doesNotMatch(
      html,
      /<script[^>]+src=|fetch\(|XMLHttpRequest|WebSocket/i,
    );
    return createHash("sha256").update(html).digest("hex");
  }
  inspect("HTML", html);
  assert.ok(
    html.includes("default-src 'none'") &&
      html.includes("data-simulated data-sandbox data-disk"),
  );
  const payload = html.match(/atob\("([a-zA-Z\d+/=]+)"\)/)?.[1];
  assert.ok(payload);
  const parts = JSON.parse(
    gunzipSync(Buffer.from(payload, "base64")).toString(),
  );
  assert.deepEqual(Object.keys(parts).sort(), ["css", "js", "notices"]);
  for (const [label, value] of Object.entries(parts)) {
    assert.equal(typeof value, "string");
    inspect(label, String(value));
  }
  // Allow only the pinned SQLite module and the two Latin font files.
  const files = [
    "sql.js/dist/sql-wasm-browser.wasm",
    ...["dm-sans", "space-grotesk"].map(
      (font) =>
        "@fontsource-variable/" +
        font +
        "/files/" +
        font +
        "-latin-wght-normal.woff2",
    ),
  ];
  const blobs =
    (parts.js + " " + parts.css).match(/[a-zA-Z0-9+/=]{1024,}/g) ?? [];
  assert.equal(blobs.length, files.length);
  files.forEach((file, i) => {
    const bytes = Buffer.from(blobs[i], "base64");
    assert.ok(
      bytes.equals(readFileSync("node_modules/" + file)),
      "Unexpected embedded binary",
    );
    // The pinned WASM contains SQLite's timestamped public source ID.
    const content = bytes
      .toString("latin1")
      .match(/[ -~]{6,}/g)!
      .join("\n");
    inspect(
      file,
      i === 0
        ? content.replace(
            "2026-10-16 14:45:20 555e07ef33f69a0957d24d8e555b702464a131d6f1607f4c3c1e4551e8e6ca76",
            "",
          )
        : content,
    );
  });
  return createHash("sha256").update(html).digest("hex");
}
if (import.meta.main) {
  console.log(
    "Lite tour · SHA-256",
    scan(readFileSync("docs/showup.html", "utf8"), "tour"),
  );
  console.log(
    "Privacy scan passed · SHA-256",
    scan(readFileSync("dist/showup.html", "utf8")),
  );
}
