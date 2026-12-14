import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

test("published documentation links and embedded media resolve locally", () => {
  for (const folder of [".", "docs", "docs/reviews"]) {
    for (const name of readdirSync(folder).filter(
      (n) => n.endsWith(".md") && !/^(JUDGE|REVIEW)/.test(n),
    )) {
      const path = resolve(folder, name);
      const doc = readFileSync(path, "utf8");
      for (const [, target] of doc.matchAll(/(?:\]\(|src=")([^")#]+)[")#]/g)) {
        if (!target.startsWith("https://"))
          assert.ok(
            existsSync(resolve(dirname(path), target)),
            name + " → " + target,
          );
      }
    }
  }
});
