import { ckb, hex, testnet, MissingInvoice, type Rpc } from "../fiber.ts";
import { receiptHash } from "../runtime.ts";
import { randomBytes } from "node:crypto";
import assert from "node:assert/strict";

// Stateful in-process RPC double. Private values are generated per test.
export function lane() {
  const removed: { payment_hash: string; alice: unknown; hub: unknown }[] = [];
  function remove(payment_hash: string, from: "alice" | "hub") {
    const outbound = { Outbound: "RemoveAckConfirmed" };
    const inbound = { Inbound: "RemoveAckConfirmed" };
    removed.push({
      payment_hash,
      alice: from === "alice" ? outbound : inbound,
      hub: from === "hub" ? outbound : inbound,
    });
  }
  const f = {
    outbound: { Outbound: "Committed" } as unknown,
    inbound: { Inbound: "Committed" } as unknown,
    removed,
    alice: 30,
    hub: 15,
    ready: true,
    wrongNetwork: false,
    alter: "",
    offline: false,
    failedReturn: false,
    lostReturn: false,
    rejectReturns: 0,
    returnCalls: 0,
    retirements: 0,
    rejectSettle: false,
    discardCancel: false,
    cancelCalls: 0,
    settleWins: false,
    missingThrows: false,
    returnLookupError: "",
    hideReturn: false,
    delayedFailure: false,
    lostSettle: false,
    lostDeposit: false,
    disconnect: false,
    sends: 0,
    returns: 0,
    cancels: 0,
    settles: 0,
    held: "",
    secret: "",
    delay: false,
    completeSettlement: (): void => {
      throw Error("No delayed settlement");
    },
  };
  const bills = new Map<string, any>(),
    sessions = new Map<string, any>();
  const rpc: Rpc = async (n, method, params = {}) => {
    if (f.offline) throw Error("private diagnostic");
    const hash = String(params.payment_hash),
      bill = bills.get(hash);
    switch (method) {
      case "node_info":
        return {
          version: "0.10.1",
          pubkey: n + "-private-id",
          chain_hash: f.wrongNetwork ? "other" : testnet,
        };
      case "list_peers":
        return {
          peers: f.disconnect
            ? []
            : [{ pubkey: (n === "hub" ? "alice" : "hub") + "-private-id" }],
        };
      case "list_channels": {
        if (!f.ready || n === "bob") return { channels: [] };
        // fnn 0.10.1 lists removed TLCs even after both balances are restored.
        const tlc = (payment_hash: string, index: number, status: unknown) => ({
          id: hex(30 + index),
          amount: hex(ckb),
          payment_hash,
          status,
        });
        const pending_tlcs = removed.map((entry, i) =>
          tlc(entry.payment_hash, i, entry[n]),
        );
        if (f.held)
          pending_tlcs.push(
            tlc(f.held, removed.length, n === "alice" ? f.outbound : f.inbound),
          );
        return {
          channels: [
            {
              channel_id: "private-channel",
              pubkey: (n === "hub" ? "alice" : "hub") + "-private-id",
              enabled: true,
              state: { state_name: "ChannelReady" },
              local_balance: hex(f[n] * ckb),
              funding_udt_type_script: null,
              offered_tlc_balance: hex(n === "alice" && f.held ? ckb : 0),
              received_tlc_balance: hex(n === "hub" && f.held ? ckb : 0),
              pending_tlcs,
            },
          ],
        };
      }
      case "new_invoice": {
        assert.equal(params.amount, hex(ckb));
        assert.equal(params.currency, "Fibt");
        assert.ok(!params.payment_preimage);
        assert.equal(!!params.payment_hash, n === "hub");
        const secret = "0x" + randomBytes(32).toString("hex");
        const id = n === "hub" ? hash : receiptHash(secret);
        const inv = {
          invoice_address: "fibt-private-" + id,
          status: "Open",
          invoice: {
            signature: "private-signature",
            amount: params.amount,
            currency: "Fibt",
            data: {
              payment_hash: id,
              attrs: [
                { hash_algorithm: "sha256" },
                { payee_public_key: n + "-private-id" },
              ],
            },
          },
        };
        if (n === "alice") f.secret = secret;
        bills.set(id, inv);
        return structuredClone(inv);
      }
      case "parse_invoice": {
        const parsed = structuredClone(
          bills.get(String(params.invoice).slice(13)),
        );
        if (f.alter === "asset")
          parsed.invoice.data.attrs.push({ udt_script: "other" });
        if (f.alter === "amount") parsed.invoice.amount = hex(2 * ckb);
        if (f.alter === "target")
          parsed.invoice.data.attrs[1].payee_public_key = "unknown";
        if (f.alter === "hash") parsed.invoice.data.payment_hash = "wrong";
        return parsed;
      }
      case "send_payment": {
        assert.equal(params.max_fee_amount, "0x0");
        assert.equal(params.max_parts, "0x1");
        const id = String(params.invoice).slice(13),
          b = bills.get(id);
        assert.ok(b && b.status === "Open");
        const session = {
          payment_hash: id,
          status: "Inflight",
          fee: "0x0",
          payment_preimage: "",
        };
        if (n === "hub") {
          f.returnCalls++;
          if (f.returnCalls <= f.rejectReturns)
            throw Error("rejected before session");
        }
        sessions.set(id, session);
        if (n === "alice") {
          f.sends++;
          f.held = id;
          b.status = "Received";
          if (f.lostDeposit) throw Error("lost ack");
        } else {
          assert.equal(n, "hub");
          f.returns++;
          remove(id, "hub");
          assert.equal(id, receiptHash(f.secret));
          if (f.failedReturn) {
            session.status = "Failed";
            return session;
          }
          f.alice++;
          f.hub--;
          b.status = "Paid";
          session.status = "Success";
          session.payment_preimage = f.secret;
          if (f.lostReturn) throw Error("lost ack");
        }
        return session;
      }
      case "get_invoice":
        if (!bill) throw new MissingInvoice();
        return structuredClone(bill);
      case "get_payment":
        if (n === "hub") {
          if (f.returnLookupError) throw Error(f.returnLookupError);
          if (f.hideReturn || !sessions.has(hash)) {
            if (f.missingThrows)
              throw Error(
                "InvalidParameter: Payment session not found: Hash256(" +
                  hash +
                  ")",
              );
            return { status: "Unknown" };
          }
        }
        return sessions.get(hash) ?? { status: "Unknown" };
      case "cancel_invoice":
        if (n === "alice") {
          f.retirements++;
          assert.equal(bill.status, "Open");
          bill.status = "Cancelled";
          return {};
        }
        f.cancelCalls++;
        if (f.settleWins) f.completeSettlement();
        if (bill.status === "Paid") throw Error("already paid");
        if (f.discardCancel) throw Error("lost cancel");
        bill.status = "Cancelled";
        if (f.held === hash) remove(hash, "alice");
        f.held = "";
        f.cancels++;
        if (sessions.has(hash) && !f.delayedFailure)
          Object.assign(sessions.get(hash), {
            status: "Failed",
            failed_error: "InvoiceCancelled",
          });
        return {};
      case "settle_invoice":
        assert.equal(hash, receiptHash(String(params.payment_preimage)));
        f.settles++;
        const complete = () => {
          f.alice--;
          f.hub++;
          bill.status = "Paid";
          remove(hash, "alice");
          f.held = "";
          Object.assign(sessions.get(hash), {
            status: "Success",
            payment_preimage: params.payment_preimage,
          });
        };
        if (f.rejectSettle) throw Error("lost before delivery");
        if (f.delay) {
          f.completeSettlement = complete;
          return {};
        }
        complete();
        if (f.lostSettle) throw Error("lost ack");
        return {};
      default:
        throw Error("Unexpected RPC");
    }
  };
  return { f, rpc, sessions, bills };
}
