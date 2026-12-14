import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import assert from "node:assert/strict";
import { inspect } from "./privacy.ts";
import { recordings } from "../web/recordings.ts";
import archive from "../docs/anchor.json" with { type: "json" };

const script = readFileSync("docs/DEMO_VIDEO.md", "utf8")
  .split("## Captions")[1]
  .split("## Optional")[0];
export const shots = Array.from(
  script.matchAll(/^\| (\d\d):(\d\d) \| (.+?) \| (.+?) \|$/gm),
  ([, mm, ss, title, caption]) => ({
    start: Number(mm) * 60 + Number(ss),
    title,
    caption,
  }),
);

export function checkFrame(text: string) {
  for (const run of recordings)
    for (const step of run.steps)
      text = text.replaceAll(step.hash, "[published hash]");
  text = text.replaceAll(archive.mock.commitment, "[published commitment]");
  assert.doesNotMatch(text, /MCowBQYDK2Vw|payment_preimage|simulated-payout-/i);
  inspect("frame", text);
}

export function scanMedia(file: string) {
  const bytes = readFileSync(file);
  inspect(
    "media",
    bytes
      .toString("latin1")
      .match(/[ -~]{8,}/g)
      ?.join("\n") ?? "",
  );
  return createHash("sha256").update(bytes).digest("hex");
}

export function pitchProof() {
  const source = createHash("sha256").update(script);
  for (const name of [
    ...readdirSync("web")
      .sort()
      .map((n) => "web/" + n),
    "tests/pitch.ts",
    "tests/pitch-driver.ts",
    "tests/pitch-render.ts",
    "tests/pitch-capture.ts",
    "tests/pitch-proof.ts",
    "tests/workshops.ts",
    "tests/simulator.ts",
    "engine.ts",
    "assets.ts",
    "fiber.ts",
    "checkpoint.ts",
    "dispatch.ts",
    "verify-ledger.ts",
  ])
    source.update(name).update(readFileSync(name));
  return {
    source: source.digest("hex"),
    webm: scanMedia("docs/demo.webm"),
    gif: scanMedia("docs/demo.gif"),
  };
}
