import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { recordings } from "../web/recordings.ts";

for (const run of recordings)
  test("archived replay matches " + run.source, () => {
    const report = readFileSync(run.source, "utf8").split(
      run.asset === "tUSD" ? "## Network setup" : "## Reproducible simulation",
    )[0];
    const hashes = report.match(/0x[a-f0-9]{64}/g)!;
    assert.deepEqual(new Set(run.steps.map((s) => s.hash)), new Set(hashes));
    const table = report
      .split("\n")
      .filter((line) => line.startsWith("|"))
      .slice(2);
    for (const [i, step] of run.steps.entries()) {
      assert.ok(report.includes(step.observed.split(" ")[0]));
      if (run.source === "docs/STORY.md" || run.asset === "tUSD") {
        const column = step.wallet === "Hub" ? 1 : 0;
        const balances = table.map((row) =>
          Number(row.match(/(\d+) \/ (\d+)/)![column + 1]),
        );
        assert.deepEqual([step.before, step.after], balances.slice(i, i + 2));
        assert.ok(
          report
            .split("\n")
            .some(
              (line) =>
                line.includes(step.hash) &&
                line.includes(step.observed.split(" ")[0]),
            ),
        );
      } else {
        const row = table.find((row) => row.includes(step.wallet))!;
        const change = row
          .match(/([\d.]+) → ([\d.]+) → ([\d.]+)/)!
          .slice(1)
          .map(Number);
        const start =
          run.steps.findIndex((s) => s.hash === step.hash) === i ? 0 : 1;
        assert.deepEqual(
          [step.before, step.after],
          change.slice(start, start + 2),
        );
        const bob = step.wallet === "Bob";
        assert.equal(
          step.hash,
          hashes[Number(run.source === "E2E.md" ? !bob : bob)],
        );
        if (run.source === "E2E.md")
          assert.ok(row.includes("| " + step.observed.split(" ")[0] + " |"));
      }
    }
  });
