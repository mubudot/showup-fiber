// Run only on the private display created by the npm command.
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { capture } from "./pitch-capture.ts";
import { render } from "./pitch-render.ts";
import { pitchProof } from "./pitch-proof.ts";

const dir = mkdtempSync(tmpdir() + "/showup-pitch-");
try {
  await capture(dir);
  render(dir);
  for (const name of ["demo.webm", "demo.gif"])
    copyFileSync(dir + "/" + name, "docs/" + name);
  writeFileSync(
    "docs/pitch.json",
    JSON.stringify(pitchProof(), null, 2) + "\n",
  );
} finally {
  rmSync(dir, { recursive: true, force: true });
}
