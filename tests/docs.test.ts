import { createHash } from "node:crypto";
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import {
  existsSync,
  mkdtempSync,
  rmSync,
  readFileSync,
  readdirSync,
} from "node:fs";
import { dirname, resolve } from "node:path";

test("published documentation links and embedded media resolve locally", () => {
  for (const folder of [".", "deploy", "docs", "docs/release"]) {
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
        if (anchor && /^L[1-9]\d*$/.test(anchor) && dest.endsWith(".ts")) {
          assert.ok(
            readFileSync(dest, "utf8")
              .split("\n")
              [Number(anchor.slice(1)) - 1]?.trim(),
            target,
          );
        } else if (anchor) {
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

test("judge path names setup, real evidence, simulation and limitations", () => {
  const readme = readFileSync("README.md", "utf8");
  assert.ok(
    Buffer.byteLength(readme) <= 4000 && readme.trim().split("\n").length <= 55,
  );
  const [top] = readme.split(/^## /m);
  assert.deepEqual(
    [...top.matchAll(/\]\(([^)]+)\)/g)].map((m) => m[1]),
    [
      "https://showup-fiber.pages.dev/",
      "https://showup-fiber.duckdns.org",
      "https://youtu.be/jkd3JKXdEl0",
      "TESTING.md",
    ],
  );
  assert.match(top, /2:40/);
  assert.equal(readme.split("https://youtu.be/jkd3JKXdEl0").length, 2);
  assert.doesNotMatch(readme, /upload pending|pending upload/i);
  assert.match(readme, /cancel_invoice.*settle_invoice/);
  for (const text of [
    "## Run locally",
    "Node.js 24",
    "npm ci",
    "npm run build:disk",
    "dist/showup.html",
    "npm test",
    "npm run demo:mock",
    "npm run verify:anchor",
    "FIBER_HUB_URL",
    "needs your own testnet nodes",
    "## Mocked / simulated",
    "## Known limitations",
    "## Availability",
    "docs/UDT_E2E.md",
    "THREAT_MODEL.md",
  ])
    assert.ok(readme.includes(text), text);
  assert.match(readme, /operator controls preimages/);
  assert.match(readme, /camera.*physical camera/i);
  assert.match(readme, /fund manually/);
  const evidence = readFileSync("FIBER.md", "utf8");
  assert.ok(
    evidence.indexOf("### Guest cost") < evidence.indexOf("### Fiber RPC map"),
  );
  for (const name of ["live", "demo"])
    for (const ext of ["gif", "webm"]) {
      const path = "docs/" + name + "." + ext;
      assert.ok(evidence.includes(path) && readFileSync(path).length > 0);
    }
  assert.match(readFileSync("TESTING.md", "utf8"), /\]\(docs\/TESTER_KIT.md\)/);
  const kit = readFileSync("docs/TESTER_KIT.md", "utf8");
  assert.match(kit, /## Responses\s+None collected yet\.\s*$/);
  assert.match(kit, /Comet.*checked in.*Nova/);
  assert.match(readme, /Bottle, a routing node/);
  assert.match(readme, /operator-run payer nodes/);
  const hosted = readme.split("## Hosted live testnet run")[1].split("## ")[0];
  assert.match(hosted, /Pages.*Live testnet run/);
  const origin = "https://showup-fiber.duckdns.org";
  assert.ok(hosted.includes(origin));
  for (const file of [
    "DEPLOY.md",
    "deploy/README.md",
    "FIBER.md",
    "STATUS.md",
    "TESTING.md",
    "docs/LIVE.md",
    "docs/OPERATIONS.md",
    "docs/TESTER_KIT.md",
    "docs/release/SUBMISSION.md",
    "docs/release/SHIP3.md",
  ])
    assert.ok(readFileSync(file, "utf8").includes(origin), file);
  assert.ok(
    readFileSync("deploy/README.md", "utf8").includes(
      `SHOWUP_API_ORIGIN=${origin} npm run build:disk`,
    ),
  );
  assert.equal(kit.split("## Feedback")[1].match(/^\d+\. /gm)?.length, 6);
});

test("RPC map links point at calls and every outcome links to evidence", () => {
  const doc = readFileSync("FIBER.md", "utf8");
  for (const method of [
    "new_invoice",
    "get_invoice",
    "cancel_invoice",
    "settle_invoice",
    "send_payment",
    "get_payment",
    "parse_invoice",
    "node_info",
    "list_channels",
    "list_peers",
  ]) {
    const hits = [...doc.matchAll(/\[(\w+)\]\(([^)]+\.ts)#L(\d+)\)/g)].filter(
      (m) => m[1] === method,
    );
    assert.ok(hits.length, method);
    for (const [, , path, n] of hits)
      assert.ok(
        readFileSync(path, "utf8")
          .split("\n")
          [Number(n) - 1].includes('"' + method + '"'),
        method,
      );
  }
  const rows = doc
    .split("### Guest cost")[1]
    .split("### Fiber RPC map")[0]
    .split("\n")
    .filter((l) => l.startsWith("|"))
    .slice(2);
  assert.equal(rows.length, 6);
  assert.match(
    rows[0],
    /Door scan.*docs\/LIVE.md.*3 ms.*11 ms.*docs\/STORY.md/,
  );
  const status = readFileSync("STATUS.md", "utf8").split("\n");
  assert.ok(status.slice(0, 5).includes("## Verified"));
  assert.match(status[0], /^# ShowUp status /);
  assert.ok(!status.includes("## Round history"));
  for (const text of [
    ...status,
    doc,
    readFileSync("THREAT_MODEL.md", "utf8"),
    readFileSync("docs/release/SUBMISSION.md", "utf8"),
  ])
    assert.doesNotMatch(text, /mcp[:]|Codex thread/i);
  for (const row of rows)
    assert.match(
      row,
      /\((?:docs\/)?(?:E2E|QUORUM_E2E|SPIKE_RESULTS|FAILSAFE|STORY)\.md\)/,
    );
  for (const name of ["dashboard", "door", "pass"])
    assert.ok(doc.includes("docs/screenshots/" + name + ".png"));
});

test("live round trip separates the simulated camera and independent hub payment", () => {
  const story = readFileSync("docs/STORY.md", "utf8");
  assert.match(story, /camera input was simulated/);
  assert.match(story, /operator-side RPC outside ShowUp/);
  assert.match(story, /same direct Alice wallet/);
  assert.match(story, /pinned v3 signer/);
  assert.equal(new Set(story.match(/0x[0-9a-f]{64}/g)).size, 3);
  assert.ok(readFileSync("docs/screenshots/live-story.png").length > 0);
  const head = story.match(/had SHA-256 `([a-f0-9]{64})`/)![1];
  const event = story.match(/public event ID `([\w-]{32})`/)![1];
  const value = createHash("sha256")
    .update("showup:anchor:v1:" + event + ":2:" + head)
    .digest("hex");
  assert.ok(story.includes("sequence-2 commitment `" + value + "`"));
});

test("the downloadable tour is current, self-contained and clearly simulated", async () => {
  const html = readFileSync("docs/showup.html", "utf8");
  assert.equal(html, await (await import("./build-tour.ts")).tour());
  assert.match(html, /Simulated Fiber.*Resets on reload/);
  assert.match(html, /default-src 'none'/);
  assert.doesNotMatch(html, /<(?:script|img|link) [^>]*(?:src|href)=/i);
});

test("the story CLI reproduces the report and shannon data with fresh ephemeral signers", (t) => {
  const dir = mkdtempSync(tmpdir() + "/showup-report-");
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const run = (...args: string[]) =>
    spawnSync(process.execPath, [resolve("tests/story.ts"), ...args], {
      cwd: dir,
      encoding: "utf8",
    });
  assert.equal(run("--live").status, 1);
  assert.ok(!existsSync(resolve(dir, "docs")));
  for (const args of [["--mock"], []]) {
    const result = run(...args);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /Simulated Fiber/);
    for (const name of [
      "docs/STORY.md",
      "docs/story/mock.json",
      "docs/story/opening.json",
      "docs/story/anchored.json",
    ])
      assert.equal(
        readFileSync(resolve(dir, name), "utf8"),
        readFileSync(name, "utf8"),
      );
  }
  const data = JSON.parse(
    readFileSync(resolve(dir, "docs/story/mock.json"), "utf8"),
  );
  assert.equal(data.mode, "simulated");
  assert.deepEqual(data.sequence, [1, 2]);
  assert.equal(data.payerFees, 100000);
  assert.deepEqual(data.payoutRecord, { amount: 100000000, fee: 0 });
  assert.equal(data.balances.at(-1).bob, 49899900000);
  assert.doesNotMatch(
    JSON.stringify(data),
    /preimage|publicKey|payment_hash|invoice|signature/,
  );
});

test("release copy distinguishes the hosted guide, private run and public testnet fixture", () => {
  const read = (path: string) => readFileSync(path, "utf8");
  const status = read("STATUS.md");
  const video = read("docs/DEMO_VIDEO.md");
  const submission = read("docs/release/SUBMISSION.md");
  assert.doesNotMatch(
    status,
    /80 tests|five payment hashes|No new live payments/i,
  );
  assert.match(status, /seven archived Fiber payment hashes/);
  for (const doc of [read("README.md"), status, submission]) {
    assert.ok(doc.includes("UDT_E2E.md"));
    assert.match(doc, /direct tUSD/i);
    assert.doesNotMatch(
      doc,
      /UDT deposits are simulated only|No live Fiber UDT integration/,
    );
  }
  assert.match(
    video.split("### 02:27")[1].split("## Fallbacks")[0],
    /https:\/\/showup-fiber.pages.dev\/.*5 steps/,
  );
  const { mock } = JSON.parse(read("docs/anchor.json"));
  for (const doc of [status, video, submission, read("THREAT_MODEL.md")]) {
    assert.ok(doc.includes(mock.block.toLocaleString("en-US")));
    assert.ok(doc.includes("verify:anchor"));
  }
  for (const doc of [video, submission, read("THREAT_MODEL.md")])
    assert.ok(doc.includes(mock.tx));
  const answers = submission
    .split("**Short**")
    .slice(1)
    .map((v) => v.split("**Long**")[0].trim());
  assert.equal(answers.length, 13);
  assert.ok(answers.every((answer) => answer.length <= 300));
  assert.ok(read("docs/OPERATIONS.md").includes("Regenerate all eight"));
  assert.ok(readFileSync("docs/screenshots/report.png").length > 0);
});

test("captioned pitch tracks the UI, caption script and scanned media bytes", async () => {
  const { pitchProof, shots, checkFrame, scanMedia } =
    await import("./pitch-proof.ts");
  assert.equal(shots.length, 29);
  assert.deepEqual(
    shots
      .map((s) => s.start)
      .filter((n) => [0, 12, 34, 54, 73, 96, 108, 125, 147].includes(n)),
    [0, 12, 34, 54, 73, 96, 108, 125, 147],
  );
  for (const { title, caption } of shots) checkFrame(title + "\n" + caption);
  assert.throws(() => checkFrame("#door/" + "x".repeat(32)));
  assert.throws(() => checkFrame("0x" + "a".repeat(64)));
  assert.ok(readFileSync("docs/demo.gif").length < 1000000);
  const current = pitchProof();
  const recorded = JSON.parse(readFileSync("docs/pitch.json", "utf8"));
  if (current.source !== recorded.source) {
    // Pin both revisions during an explicitly deferred recording. Never
    // relabel the archived WebM or GIF as renders of a newer build.
    const pending = JSON.parse(readFileSync("docs/release/recut.json", "utf8"));
    assert.equal(pending.recordedSource, recorded.source);
    assert.equal(pending.candidateSource, current.source);
    assert.equal(pending.status, "pending recording");
  }
  assert.equal(current.webm, recorded.webm);
  assert.equal(current.gif, recorded.gif);
  for (const name of ["dashboard", "report"])
    scanMedia("docs/screenshots/" + name + ".png");
});

test("release notes remain discoverable and the two-meetup pilot is a proposal", () => {
  const readme = readFileSync("README.md", "utf8");
  for (const file of [
    "docs/release/SHIP1.md",
    "docs/release/SUBMISSION.md",
    "docs/OPERATIONS.md#verify-files-in-the-full-app",
  ])
    assert.ok(readme.includes("](" + file + ")"));
  const pitch = readFileSync("docs/PITCH.md", "utf8");
  assert.ok(pitch.split(/\s+/).length <= 450);
  for (const phrase of [
    "flat fee per event",
    "two CKB meetups",
    "no measured no-show reduction",
    "refilled seats",
    "staff minutes",
  ])
    assert.ok(pitch.includes(phrase), phrase);
});

test("the submission links the narrated video and offline copy and counts registered cases", async () => {
  const { scanMedia } = await import("./pitch-proof.ts");
  const { recordings } = await import("../web/recordings.ts");
  const info = JSON.parse(readFileSync("docs/narrated.json", "utf8"));
  assert.equal(scanMedia(info.file), info.sha256);
  assert.equal(readFileSync(info.file).length, info.bytes);
  assert.ok(info.bytes <= 20000000);
  assert.equal(info.VIDEO_URL, "https://youtu.be/jkd3JKXdEl0");
  for (const file of ["docs/DEMO_VIDEO.md", "docs/release/SUBMISSION.md"]) {
    const doc = readFileSync(file, "utf8");
    const lead = doc.split("\n")[2];
    assert.ok(lead.includes(info.VIDEO_URL));
    assert.ok(lead.includes("showup-narrated-720p.mp4"));
    assert.doesNotMatch(doc, /upload pending|pending upload/i);
  }
  const ai = readFileSync("docs/release/SUBMISSION.md", "utf8")
    .split("## AI tools disclosure")[1]
    .split("## How a judge")[0];
  for (const block of ai.split("**Long**"))
    for (const value of [
      "ElevenLabs",
      "Northbeam Narrator",
      "eleven_multilingual_v2",
      "DEMO_VIDEO.md",
    ])
      assert.ok(block.includes(value));
  // Two parameterized declarations register one case per mode or replay.
  const tests = readdirSync("tests")
    .filter((s) => s.endsWith(".test.ts"))
    .map((s) => readFileSync("tests/" + s, "utf8"))
    .join("\n");
  const count = tests.match(/^test\(/gm)!.length + recordings.length + 2;
  assert.equal(tests.match(/^  test\(/gm)?.length, 2);
  assert.ok(
    readFileSync("STATUS.md", "utf8").includes(
      "all " + count + " isolated tests",
    ),
  );
});

test("release notes pin the candidate and hosted notices follow the last parity check", () => {
  const read = (path: string) => readFileSync(path, "utf8");
  const current = JSON.parse(read("docs/release/current.json"));
  const note = read("docs/release/SHIP3.md");
  assert.ok(note.includes(current.bytes.toLocaleString("en-US")));
  assert.ok(note.includes(current.sha256));
  assert.ok(current.features.includes("tUSD demo"));
  const observation = existsSync("dist/parity.json")
    ? JSON.parse(read("dist/parity.json"))
    : undefined;
  const published = note.match(
    /parity check returned [\d,]+ bytes, SHA-256 `([a-f0-9]{64})`/,
  )?.[1];
  assert.ok(published, "Record the production digest in SHIP3");
  if (observation?.local === current.sha256)
    assert.equal(
      observation.hosted,
      published,
      "Refresh SHIP3 after deployment",
    );
  // Track staging notices in release docs. The submitted copy links to production.
  assert.ok(
    read("docs/release/SUBMISSION.md").includes(
      "https://showup-fiber.pages.dev/#verify",
    ),
  );
  for (const file of [
    "README.md",
    "docs/release/SHIP3.md",
    "docs/DEMO_VIDEO.md",
  ]) {
    const doc = read(file);
    if (published === current.sha256)
      assert.ok(doc.includes("https://showup-fiber.pages.dev/#verify"), file);
    assert.equal(
      /hosted [^\n]*predates the local/i.test(doc),
      published !== current.sha256,
      file,
    );
  }
});
