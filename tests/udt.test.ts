import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import {
  invoiceAsset,
  matches,
  paymentAsset,
  testnetTusdScript,
  tusdScript,
} from "../assets.ts";
import { Engine } from "../engine.ts";
import { panel, rpc, testnet } from "../fiber.ts";
import { paymentCommand } from "../payment.ts";
import { verifyLedger } from "../verify-ledger.ts";
import { recordings } from "../web/recordings.ts";
import fixture from "./fixtures/udt.json" with { type: "json" };

test("fnn packed xUDT attrs are unique, exact and disjoint from CKB and simulated tUSD", () => {
  const { invoice, payment } = fixture.observations[1];
  assert.equal(invoiceAsset("tUSD", invoice, true), true);
  assert.equal(invoiceAsset("CKB", invoice, true), false);
  assert.equal(invoiceAsset("tUSD", invoice, false), false);
  const script = invoice.data.attrs.find((a) => a.udt_script)!;
  for (const attrs of [
    [],
    [script, script],
    [{ udt_script: script.udt_script!.slice(0, -1) + "1" }],
    [{ udt_type_script: testnetTusdScript }],
    [{ udt_script: tusdScript }],
  ]) {
    assert.equal(invoiceAsset("tUSD", { data: { attrs } }, true), false);
  }
  assert.equal(
    invoiceAsset(
      "tUSD",
      { ...invoice, udt_type_script: testnetTusdScript },
      true,
    ),
    false,
  );
  assert.equal(paymentAsset("tUSD", payment, true), true);
  assert.equal(paymentAsset("tUSD", payment, false), false);
  for (const udt_type_script of [null, tusdScript, {}])
    assert.equal(
      paymentAsset("tUSD", { ...payment, udt_type_script }, true),
      false,
    );
  assert.match(
    paymentCommand("example", 9600000, "direct", "tUSD"),
    /--max-fee-amount 10000$/,
  );
});

test("the replay matches both redacted fnn sessions, TLC amounts and sampled balances", () => {
  const run = recordings.find((r) => r.asset === "tUSD")!;
  assert.equal(run.steps.length, 4);
  for (const [
    index,
    { payment, status, invoice, balances },
  ] of fixture.observations.entries()) {
    assert.deepEqual(
      [status, payment.status, payment.fee],
      index ? ["Paid", "Success", "0x0"] : ["Cancelled", "Failed", "0x0"],
    );
    assert.equal(payment.payment_hash, invoice.data.payment_hash);
    assert.equal(Number(invoice.amount), 5_000_000);
    assert.deepEqual(
      balances.map((b) => [b.offered, b.incoming]),
      [
        [0, 0],
        [5000000, 5000000],
        [0, 0],
      ],
    );
    for (const [j, s] of run.steps.slice(index * 2, index * 2 + 2).entries()) {
      const wallet = s.wallet === "Hub" ? "hub" : "alice";
      assert.equal(s.hash, payment.payment_hash);
      assert.equal(s.observed, balances[j + 1].at.slice(11, -1) + " UTC");
      assert.deepEqual(
        [s.before, s.after],
        balances.slice(j, j + 2).map((b) => b[wallet] / 1e6),
      );
    }
  }
});

test("testnet adapter filters channels and refuses swapped invoices before sending", async (t) => {
  const path = mkdtempSync(tmpdir() + "/showup-udt-test-");
  const e = new Engine(path);
  t.after(() => {
    e.db.close();
    rmSync(path, { force: true, recursive: true });
  });
  const { channel } = fixture;
  assert.ok(matches("tUSD", channel.funding_udt_type_script, true));
  assert.ok(!matches("tUSD", channel.funding_udt_type_script, false));
  const { invoice } = fixture.observations[0];
  let hash = "",
    swap = false,
    sends = 0;
  // Only the shape and fixed amount/script come from the capture. The engine
  // chooses a fresh hash. This stub deliberately supplies no usable invoice.
  t.mock.method(
    globalThis,
    "fetch",
    async (_url: unknown, init: RequestInit) => {
      const { method, params } = JSON.parse(String(init.body));
      const ok = (result: unknown) => Response.json({ result });
      switch (method) {
        case "node_info":
          return ok({ chain_hash: testnet, version: "0.10.1" });
        case "list_channels":
          return ok({
            channels: [
              channel,
              { ...channel, funding_udt_type_script: tusdScript },
            ],
          });
        case "get_invoice":
          if (!hash)
            return Response.json({
              error: { code: -32000, message: "invoice not found" },
            });
          break;
        case "new_invoice":
          assert.deepEqual(
            params[0].udt_type_script,
            channel.funding_udt_type_script,
          );
          assert.equal(params[0].amount, invoice.amount);
          assert.ok(!("payment_preimage" in params[0]));
          hash = params[0].payment_hash;
          break;
        case "send_payment":
          sends++;
          return ok({ status: "Inflight" });
        default:
          throw Error("Unexpected method");
      }
      return ok({
        invoice_address: "fibt-test",
        status: "Open",
        invoice: {
          ...invoice,
          signature: "stub",
          data: {
            ...invoice.data,
            payment_hash: hash,
            attrs: invoice.data.attrs.map((a) => {
              if (!swap || !a.udt_script) return a;
              // Change only the last issuer nibble, preserving the zero flags.
              const old = a.udt_script;
              const changed =
                old.slice(0, -9) +
                (old.at(-9) === "0" ? "1" : "0") +
                old.slice(-8);
              assert.equal(old.length, changed.length);
              assert.notEqual(old, changed);
              return { ...a, udt_script: changed };
            }),
          },
        },
      });
    },
  );
  assert.deepEqual(
    (await panel(rpc)).nodes[0].channels.map((c) => c.spendable),
    ["40"],
  );
  const { id } = e.create({
    asset: "tUSD",
    title: "Test",
    venue: "Room",
    deposit: 5,
    capacity: 2,
    fund: "Fund",
    start: Date.now() + 60000,
    end: Date.now() + 90000,
  });
  const { ticket } = e.register(id, "Guest");
  await e.confirm(ticket);
  assert.ok(hash);
  await e.checkPayment(ticket);
  swap = true;
  await assert.rejects(
    e.pay(ticket, "alice"),
    /Unexpected testnet tUSD invoice/,
  );
  assert.equal(sends, 0);
  const doc = e.signedLedger(id);
  assert.equal(doc.payload.version, 4);
  assert.equal(doc.payload.simulated, false);
  assert.deepEqual(doc.payload.udt_script, testnetTusdScript);
  await verifyLedger(doc);
  doc.payload.simulated = true;
  await assert.rejects(verifyLedger(doc), /asset/);
});
