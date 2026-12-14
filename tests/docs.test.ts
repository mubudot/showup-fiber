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
      for (const [, target] of doc.matchAll(/(?:\]\(|src=")([^")]+)[")]/g)) {
        if (target.startsWith("https://")) continue;
        const [relative, anchor] = target.split("#");
        const dest = relative ? resolve(dirname(path), relative) : path;
        assert.ok(existsSync(dest), name + " → " + target);
        if (anchor) {
          const headings = readFileSync(dest, "utf8").matchAll(/^#+ (.*)$/gm);
          assert.ok(
            Array.from(headings, ([, heading]) =>
              heading
                .toLowerCase()
                .replace(/[^a-z0-9 -]/g, "")
                .replaceAll(" ", "-"),
            ).includes(anchor),
            name + " → " + target,
          );
        }
      }
    }
  }
});

test("both CLI examples match the ticket at the minimum final delta", async () => {
  const { paymentCommand } = await import("../payment.ts");
  const commands = readFileSync("docs/OPERATIONS.md", "utf8")
    .split("\n")
    .filter((line) => line.startsWith("fnn-cli payment send_payment"));
  assert.deepEqual(
    commands,
    ["direct", "routed"].map((route, i) => {
      const limit = i === 0 ? 24000000 : 38400000;
      const cmd = paymentCommand(
        "<invoice>",
        9600000,
        i === 0 ? "direct" : "routed",
      );
      assert.ok(
        cmd.endsWith(
          "--tlc-expiry-limit " + limit + " --max-fee-amount 1000000",
        ),
        route,
      );
      return cmd;
    }),
  );
});

test("guest timeout guidance reflects the last direct observation", () => {
  const archive = readFileSync("docs/FAILSAFE.md", "utf8");
  assert.match(archive, /09:25:36Z .*Failed .*RemoveAckConfirmed .*499 CKB/);
  assert.match(archive, /09:25:36Z .*still Received .*0 incoming/);
  assert.match(archive, /ExpiryTooSoon at 09:00:17/);
  assert.match(archive, /08:43:36\.842Z .*Inflight .*498 CKB spendable/);
  assert.match(archive, /08:43:36\.857Z .*Received .*inbound Committed/);
  assert.match(
    readFileSync("web/guest.tsx", "utf8"),
    /One direct test hold returned early/,
  );
});

test("judge path stays short and carries custody warnings before the demo", () => {
  const readme = readFileSync("README.md", "utf8");
  assert.ok(
    Buffer.byteLength(readme) <= 6000 && readme.trim().split("\n").length <= 80,
  );
  assert.match(
    readme,
    /Testnet only.*operator controls the preimages[\s\S]*npm ci && npm run demo:sandbox/,
  );
  assert.ok(!readme.includes("fnn-cli payment send_payment"));
});
