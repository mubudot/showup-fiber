import { Engine, Problem } from "./engine.ts";
import { panel } from "./fiber.ts";

export type Advance = (id: string, auth: string) => unknown;
export async function dispatch(
  engine: Engine,
  url: string,
  auth: string,
  input?: Record<string, unknown>,
  advance?: Advance,
) {
  const [path, query] = url.split("?");
  const [, , resource, id, action, extra] = path.split("/");
  if (input && /^\/api\/events\/[\w-]{32}\/door\/rotate$/.test(path)) {
    return engine.rotateDoor(id, auth);
  }
  if (extra !== undefined) throw new Problem("Unknown route.", 404);
  if (!input) {
    if (path === "/api/inbound")
      return {
        inbound: await engine.inbound(
          new URLSearchParams(query).get("asset") === "tUSD" ? "tUSD" : "CKB",
        ),
      };
    if (path === "/api/nodes") return panel(engine.rpc);
    if (path === "/api/ledger-key") return { publicKey: engine.ledgerKey };
    if (resource === "events" && id) {
      if (!action) return engine.event(id);
      if (action === "ledger") return engine.ledger(id);
      if (action === "ledger.json") {
        const seq = new URLSearchParams(query).get("seq");
        if (seq === null) return engine.signedLedger(id);
        if (!/^[1-9]\d*$/.test(seq) || !Number.isSafeInteger(Number(seq)))
          throw new Problem("Invalid sequence.", 400);
        return engine.signedLedger(id, Number(seq));
      }
      if (action === "inbound") {
        const event = engine.event(id, auth);
        return { inbound: await engine.inbound(event.asset) };
      }
      if (action === "manage") return engine.roster(id, auth, true);
      if (action === "roster") return engine.roster(id, auth);
    }
    if (path === "/api/ticket") return engine.ticket(auth);
  } else if (input) {
    if (path === "/api/events") return engine.create(input);
    if (resource === "events" && id) {
      if (action === "rsvp") return engine.register(id, input.name);
      if (action === "check") return engine.check(id, auth, input.qr);
      if (action === "advance" && advance) return advance(id, auth);
      if (action === "payout")
        return engine.recordPayout(id, auth, input.invoice);
      if (action === "close") return engine.close(id, auth);
    }
    if (path === "/api/ticket/confirm") return engine.confirm(auth);
    if (path === "/api/ticket/preflight") return engine.checkPayment(auth);
    if (path === "/api/ticket/pay") return engine.pay(auth, input.wallet);
    if (path === "/api/ticket/withdraw") return engine.withdraw(auth);
  }
  throw new Problem("Unknown route.", 404);
}
