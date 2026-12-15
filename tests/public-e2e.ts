// Opt in only. Exercises the deployed API, never a node RPC.
import { setTimeout as sleep } from "node:timers/promises";
import assert from "node:assert/strict";
import { httpsOrigin } from "../live/page.ts";
const base = httpsOrigin(process.env.SHOWUP_API_ORIGIN);
async function api(path: string, key = "", post = false) {
  const response = await fetch(base + "/api/" + path, {
    method: post ? "POST" : "GET",
    redirect: "error",
    signal: AbortSignal.timeout(15000),
    headers: {
      Origin: base,
      ...(key ? { Authorization: "Bearer " + key } : {}),
      ...(post ? { "Content-Type": "application/json" } : {}),
    },
    body: post ? "{}" : undefined,
  });
  if (!response.ok)
    throw Error(
      "Public demo HTTP " +
        response.status +
        ". Inspect health before retrying.",
    );
  return response.json();
}
for (const action of ["check-in", "no-show"]) {
  const before = await api("health");
  assert.ok(
    before.channelReady && !before.paused && !before.active,
    "Check live health, reserve and caps.",
  );
  console.log(action, "before CKB", before.spendable);
  const { key, paymentHash } = await api("run", "", true);
  assert.match(paymentHash, /^0x[0-9a-f]{64}$/);
  console.log("Deposit", paymentHash);
  let acted = false,
    done = false;
  for (let i = 0; i < 95; i++) {
    await sleep(2000);
    const state = await api("run", key);
    assert.equal(state.paymentHash, paymentHash);
    if (state.reason || state.phase === "cancelled")
      throw Error("Run interrupted. Inspect health.");
    if (state.phase === "held" && !acted) {
      await api("run/" + action, key, true);
      acted = true;
    }
    if (["returned", "refunded"].includes(state.phase)) {
      assert.ok(acted);
      assert.equal(
        state.phase,
        action === "check-in" ? "refunded" : "returned",
      );
      if (action === "no-show") {
        assert.match(state.returnHash, /^0x[0-9a-f]{64}$/);
        console.log("Return", state.returnHash);
      }
      done = true;
      break;
    }
  }
  assert.ok(done, "Timed out. Inspect health.");
  const after = await api("health");
  console.log("After CKB", after.spendable);
  assert.deepEqual(
    after.spendable,
    before.spendable,
    "Balances changed or another run started.",
  );
}
