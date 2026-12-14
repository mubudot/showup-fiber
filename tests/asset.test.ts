import assert from "node:assert/strict";
import { test } from "node:test";
import { formatUnits, units, tusdScript } from "../assets.ts";
import { hex, panel } from "../fiber.ts";
import { simulator } from "./simulator.ts";

test("simulated channels keep the tUSD fee and hold out of both CKB balances", async () => {
  assert.equal(formatUnits(1000001n, "tUSD"), "1.000001");
  assert.equal(formatUnits(100000001n, "CKB"), "1.00000001");
  assert.equal(
    formatUnits(90071992547409930001n, "tUSD"),
    "90071992547409.930001",
  );
  const rpc = simulator(0);
  const invoice = {
    payment_hash: "fake",
    amount: hex(units(5, "tUSD")),
    final_expiry_delta: 100000,
  };
  await assert.rejects(
    rpc("hub", "new_invoice", { ...invoice, udt_type_script: {} }),
    /Unknown simulated asset/,
  );
  const { invoice_address } = await rpc("hub", "new_invoice", {
    ...invoice,
    udt_type_script: tusdScript,
  });
  await assert.rejects(
    rpc("bob", "send_payment", {
      invoice: invoice_address,
      max_fee_amount: hex(999),
    }),
    /Fee/,
  );
  await rpc("bob", "send_payment", {
    invoice: invoice_address,
    max_fee_amount: hex(1000),
  });
  const balances = async () =>
    (await panel(rpc)).nodes[2].channels.map((c) => [c.asset, c.spendable]);
  assert.deepEqual(await balances(), [
    ["CKB", 500],
    ["tUSD", "494.999"],
  ]);
  await rpc("hub", "cancel_invoice", { payment_hash: invoice.payment_hash });
  assert.deepEqual(await balances(), [
    ["CKB", 500],
    ["tUSD", "500"],
  ]);
});
