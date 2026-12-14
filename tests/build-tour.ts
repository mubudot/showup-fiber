import { build } from "esbuild";
import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";

export async function tour() {
  const bundle = await build({
    entryPoints: ["web/tour.ts"],
    target: "es2022",
    bundle: true,
    write: false,
    metafile: true,
  });
  assert.deepEqual(Object.keys(bundle.metafile.inputs).sort(), [
    "assets.ts",
    "verify-ledger.ts",
    "web/tour.ts",
  ]);
  const script = bundle.outputFiles[0].text;
  assert.doesNotMatch(script, /<\/script|fetch\(|XMLHttpRequest|WebSocket/i);
  return readFileSync("web/tour.html", "utf8").replace(
    "/* tour */",
    () => script,
  );
}
if (import.meta.main) writeFileSync("docs/showup.html", await tour());
