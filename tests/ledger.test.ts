import assert from "node:assert/strict";
import { test } from "node:test";
import { createHash, randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { ledgerSigner } from "../ledger.ts";
import { verifyLedger } from "../verify-ledger.ts";

test("WebCrypto binds the expected event and signer and validates each receipt", async () => {
  const signer = ledgerSigner(randomBytes(32));
  const id = randomBytes(24).toString("base64url");
  const secret = randomBytes(32);
  const row = {
    payment_hash: "0x" + createHash("sha256").update(secret).digest("hex"),
    payment_preimage: "0x" + secret.toString("hex"),
    checked: false,
    status: "Forfeited" as const,
  };
  const doc = signer.snapshot(id, [row]);
  const result = await verifyLedger(doc, id, signer.publicKey);
  assert.equal(result.receipts, 1);
  assert.equal(
    result.fingerprint,
    createHash("sha256")
      .update(Buffer.from(doc.publicKey, "base64"))
      .digest("hex"),
  );
  await assert.rejects(verifyLedger(doc, "another"));
  await assert.rejects(verifyLedger(doc, id, "wrong"));
  await assert.rejects(
    verifyLedger(signer.snapshot(id, [{ ...row, status: "Refunded" }])),
  );
  doc.payload.rows[0].checked = true;
  await assert.rejects(verifyLedger(doc), /signature/);
});

test("a correctly signed false receipt fails both CLI and browser verification", async (t) => {
  const dir = mkdtempSync(tmpdir() + "/showup-verify-");
  t.after(() => rmSync(dir, { recursive: true }));
  const signer = ledgerSigner(randomBytes(32));
  const doc = signer.snapshot(randomBytes(24).toString("base64url"), [
    {
      payment_hash: "0x" + randomBytes(32).toString("hex"),
      payment_preimage: "0x" + randomBytes(32).toString("hex"),
      checked: false,
      status: "Forfeited",
    },
  ]);
  await assert.rejects(verifyLedger(doc), /receipt/);
  const path = dir + "/snapshot.json";
  writeFileSync(path, JSON.stringify(doc));
  const child = spawnSync(process.execPath, ["tests/verify.ts", path], {
    env: { ...process.env, SHOWUP_LEDGER_KEY: doc.publicKey },
  });
  assert.equal(child.status, 1);
  assert.match(child.stderr.toString(), /Receipts · Invalid receipt/);
});

test("v2 binds valid UTC generation and closure while CLI and browser retain v1", async (t) => {
  const dir = mkdtempSync(tmpdir() + "/showup-v2-");
  t.after(() => rmSync(dir, { recursive: true }));
  const signer = ledgerSigner(randomBytes(32));
  const id = randomBytes(24).toString("base64url");
  const meta = { generated_at: 2000, closed: 1000 };
  const doc = signer.snapshot(id, [], meta);
  assert.match(
    (await verifyLedger(doc, id, signer.publicKey)).timing,
    /Generated .*Event closed/,
  );
  for (const field of ["generated_at", "closed"]) {
    const modified = structuredClone(doc);
    Object.assign(modified.payload, { [field]: 1500 });
    await assert.rejects(verifyLedger(modified), /signature/);
  }
  for (const invalid of [
    { generated_at: -1 },
    { generated_at: 1.5 },
    { generated_at: 9e15 },
    { closed: 2001 },
    { closed: "1" },
    { closed: undefined },
    { closed: false },
  ]) {
    const signed = signer.snapshot(id, [], {
      ...meta,
      ...invalid,
    } as typeof meta);
    await assert.rejects(verifyLedger(signed), /metadata/);
  }
  await assert.rejects(verifyLedger(doc, id, "wrong"));
  for (const snapshot of [
    signer.snapshot(id, []),
    doc,
    signer.snapshot(id, [], { ...meta, closed: null }),
  ]) {
    const path = dir + "/snapshot.json";
    writeFileSync(path, JSON.stringify(snapshot));
    const run = spawnSync(process.execPath, ["tests/verify.ts", path], {
      encoding: "utf8",
      env: { ...process.env, SHOWUP_LEDGER_KEY: signer.publicKey },
    });
    assert.equal(run.status, 0);
    assert.ok(run.stdout.includes((await verifyLedger(snapshot)).timing));
  }
});

test("v3 and simulated v4 verify payout coverage even with a valid operator signature", async (t) => {
  const dir = mkdtempSync(tmpdir() + "/showup-v3-");
  t.after(() => rmSync(dir, { recursive: true }));
  const signer = ledgerSigner(randomBytes(32)),
    id = randomBytes(24).toString("base64url");
  const secret = randomBytes(32);
  const payout = {
    payment_hash: "0x" + createHash("sha256").update(secret).digest("hex"),
    amount: 1e8,
    fee: 1,
    payment_preimage: "0x" + secret.toString("hex"),
    recorded_at: 3,
  };
  const rows = [
    {
      payment_hash: "0x" + randomBytes(32).toString("hex"),
      checked: false,
      status: "Forfeited" as const,
      timeline: { steps: [], expiry: null, side: "Hub" },
    },
  ];
  const meta = {
    seq: 1,
    prev: null,
    generated_at: 4,
    closed: 2,
    deposit: 1,
    fund: "Workshop",
    simulated: true,
    payout,
  };
  const doc = signer.head(id, rows, meta);
  await verifyLedger(doc);
  // Sign the bad amounts too. A signature failure would mask an error in
  // the verifier's choice of the six-decimal payout floor.
  const stable = {
    ...meta,
    asset: "tUSD" as const,
    deposit: 5,
    payout: { ...payout, amount: 5_000_000 },
  };
  const exact = signer.head(id, rows, stable);
  await verifyLedger(exact);
  await assert.rejects(
    verifyLedger(
      signer.head(id, rows, {
        ...stable,
        payout: { ...stable.payout, amount: stable.payout.amount - 1 },
      }),
    ),
    /Invalid payout attestation/,
  );
  await assert.rejects(
    verifyLedger(signer.head(id, rows, { ...stable, simulated: false })),
    /simulated tUSD/,
  );
  const edited = structuredClone(doc);
  edited.payload.payout!.fee = 0;
  const path = dir + "/snapshot.json";
  for (const bad of [
    edited,
    ...[
      { amount: 1 },
      { fee: -1 },
      { payment_preimage: payout.payment_hash },
      { recorded_at: 1 },
    ].map((change) =>
      signer.head(id, rows, { ...meta, payout: { ...payout, ...change } }),
    ),
  ]) {
    await assert.rejects(verifyLedger(bad), /signature|payout/);
    writeFileSync(path, JSON.stringify(bad));
    assert.equal(
      spawnSync(process.execPath, ["tests/verify.ts", path]).status,
      1,
    );
  }
});

test("offline and browser checks reject signed forks, rollback, dropped and rewritten terminal rows", async (t) => {
  const { verifyExtension, headHash } = await import("../verify-ledger.ts");
  const dir = mkdtempSync(tmpdir() + "/showup-chain-");
  t.after(() => rmSync(dir, { recursive: true }));
  const signer = ledgerSigner(randomBytes(32)),
    id = randomBytes(24).toString("base64url");
  const row = {
    payment_hash: "0x" + randomBytes(32).toString("hex"),
    checked: false,
    status: "Refunded" as const,
    timeline: { steps: [], expiry: null, side: "Hub" },
  };
  const meta = {
    seq: 1,
    prev: null,
    generated_at: 1,
    closed: null,
    deposit: 1,
    fund: "Workshop",
    simulated: true,
    payout: null,
  };
  const stepA = { at: 1, outcome: "Received" };
  for (const malformed of [
    { ...row.timeline, extra: true },
    { ...row.timeline, steps: [{ ...stepA, extra: true }] },
    { ...row.timeline, steps: [stepA, stepA] },
  ]) {
    await assert.rejects(
      verifyLedger(signer.head(id, [{ ...row, timeline: malformed }], meta)),
      /timeline/,
    );
  }
  const first = signer.head(id, [row], meta);
  const step = { ...meta, seq: 2, prev: await headHash(first) };
  const second = signer.head(id, [row], step);
  // Same event, signer, sequence and previous hash cannot change units.
  const switched = signer.head(id, [row], { ...step, asset: "tUSD" });
  await verifyLedger(switched);
  await assert.rejects(verifyExtension(first, switched), /version/);
  const third = signer.head(id, [row], {
    ...step,
    seq: 3,
    prev: await headHash(second),
  });
  const cli = (...docs: unknown[]) =>
    spawnSync(process.execPath, [
      "tests/verify.ts",
      ...docs.map((doc, i) => {
        const file = dir + "/" + i + ".json";
        writeFileSync(file, JSON.stringify(doc));
        return file;
      }),
    ]).status;
  assert.equal(cli(first, second), 0);
  assert.equal(cli(first, second, third), 0);
  assert.match(
    await verifyExtension(first, third, async () => second),
    /Chain extended/,
  );
  for (const [a, b] of [
    [second, first],
    [first, third],
    [first, signer.head(id, [], meta)],
    [first, signer.head(id, [], step)],
    [first, signer.head(id, [{ ...row, status: "Forfeited" }], step)],
    [first, signer.head(id, [row], { ...step, prev: "0".repeat(64) })],
  ]) {
    await assert.rejects(verifyExtension(a, b));
    assert.equal(cli(a, b), 1);
  }
});

test("independent checkpoint commitments distinguish a different sequence and a signed fork", async (t) => {
  const { anchor, headHash } = await import("../verify-ledger.ts");
  const signer = ledgerSigner(randomBytes(32));
  const id = randomBytes(24).toString("base64url");
  const meta = {
    seq: 1,
    prev: null,
    generated_at: 1,
    closed: null,
    deposit: 1,
    fund: "Fund",
    simulated: true,
    payout: null,
  };
  const head = signer.head(id, [], meta);
  const hash = await headHash(head);
  const commitment = createHash("sha256")
    .update("showup:anchor:v1:" + id + ":1:" + hash)
    .digest("hex");
  assert.equal(await anchor(head), commitment);
  const dir = mkdtempSync(tmpdir() + "/showup-anchor-");
  t.after(() => rmSync(dir, { recursive: true }));
  const path = dir + "/head.json";
  function check(snapshot: unknown, value?: string) {
    writeFileSync(path, JSON.stringify(snapshot));
    return spawnSync(process.execPath, [
      "tests/verify.ts",
      path,
      "--anchor",
      ...(value ? [value] : []),
    ]).status;
  }
  assert.equal(check(head, commitment), 0);
  assert.equal(check(head), 1);
  assert.equal(
    check(signer.head(id, [], { ...meta, generated_at: 2 }), commitment),
    1,
  );
  assert.equal(
    check(signer.head(id, [], { ...meta, seq: 2, prev: hash }), commitment),
    1,
  );
  assert.equal(check(signer.snapshot(id, []), commitment), 1);
});

test("offline CKB comparison requires a verified v3 head and one exact 32-byte output", async (t) => {
  const { anchor, headHash } = await import("../verify-ledger.ts");
  const dir = mkdtempSync(tmpdir() + "/showup-ckb-file-");
  t.after(() => rmSync(dir, { recursive: true }));
  const signer = ledgerSigner(randomBytes(32));
  const id = randomBytes(24).toString("base64url");
  const meta = {
    seq: 1,
    prev: null,
    generated_at: 1,
    closed: null,
    deposit: 1,
    fund: "Fund",
    simulated: true,
    payout: null,
  };
  const head = signer.head(id, [], meta);
  const commitment = await anchor(head);
  const bytes = "0x" + commitment;
  const tx = { outputs_data: ["0x", bytes] };
  const path = dir + "/snapshot.json",
    file = dir + "/tx.json";
  function run(snapshot: unknown, doc: unknown, ...extra: string[]) {
    writeFileSync(path, JSON.stringify(snapshot));
    writeFileSync(file, JSON.stringify(doc));
    return spawnSync(
      process.execPath,
      ["tests/verify.ts", path, "--ckb-tx-file", file, ...extra],
      {
        encoding: "utf8",
        env: { ...process.env, SHOWUP_LEDGER_KEY: signer.publicKey },
      },
    );
  }
  for (const doc of [
    tx,
    { transaction: tx },
    { result: { transaction: tx } },
  ]) {
    const r = run(head, doc, "--anchor", bytes);
    assert.equal(r.status, 0, r.stderr);
    assert.match(
      r.stdout,
      /outputs_data\[1\] matches · chain inclusion unchecked/,
    );
  }
  const fork = signer.head(id, [], { ...meta, generated_at: 2 });
  const next = signer.head(id, [], {
    ...meta,
    seq: 2,
    prev: await headHash(head),
  });
  const tampered = structuredClone(head);
  tampered.payload.generated_at++;
  for (const invalid of [signer.snapshot(id, []), fork, next, tampered])
    assert.equal(run(invalid, tx).status, 1);
  for (const doc of [
    {},
    { result: null },
    { transaction: null },
    { outputs_data: [] },
    { outputs_data: [bytes + "00"] },
    { outputs_data: ["0x00" + commitment] },
    { outputs_data: [commitment] },
    { outputs_data: [bytes, "0xa"] },
    { outputs_data: [null, bytes] },
    { outputs: [], ...tx },
    { error: {}, result: { transaction: tx } },
  ])
    assert.equal(run(head, doc).status, 1);
  assert.equal(run(head, tx, "--ckb-tx-file", file).status, 1);
  assert.equal(run(head, tx, "--anchor", "0".repeat(64)).status, 1);
});

test("CLI names signature, history link and commitment failures without printing file contents", async (t) => {
  const dir = mkdtempSync(tmpdir() + "/showup-check-");
  t.after(() => rmSync(dir, { recursive: true }));
  const signer = ledgerSigner(randomBytes(32));
  const id = randomBytes(24).toString("base64url");
  const meta = {
    seq: 1,
    prev: null,
    generated_at: 1,
    closed: null,
    deposit: 1,
    fund: "Fund",
    simulated: true,
    payout: null,
  };
  const file = dir + "/snapshot";
  const run = (...args: string[]) => {
    const r = spawnSync(process.execPath, ["tests/verify.ts", file, ...args], {
      encoding: "utf8",
    });
    assert.equal(r.status, 1);
    return r.stderr;
  };
  const first = signer.head(id, [], meta);
  writeFileSync(file, JSON.stringify(first));
  assert.match(run("--anchor", "0".repeat(64)), /commitment mismatch/);
  const second = signer.head(id, [], { ...meta, seq: 2, prev: "0".repeat(64) });
  writeFileSync(file + "2", JSON.stringify(second));
  assert.match(run(file + "2"), /Broken ledger link/);
  first.payload.deposit++;
  writeFileSync(file, JSON.stringify(first));
  assert.match(run(), /Signature · Invalid signature/);
});
