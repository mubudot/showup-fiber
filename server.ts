import { createServer, type IncomingMessage } from "node:http";
import { readFile } from "node:fs/promises";
import { Engine, Problem } from "./engine.ts";
import { isIP } from "node:net";
import { panel } from "./fiber.ts";

async function body(req: IncomingMessage) {
  if (
    req.headers["content-type"]?.split(";")[0].trim().toLowerCase() !==
    "application/json"
  )
    throw new Problem("Send JSON.", 415);
  let data = "";
  req.setEncoding("utf8");
  for await (const part of req) {
    data += part;
    if (data.length > 8192) throw new Problem("Request too large.", 413);
  }
  try {
    const obj = JSON.parse(data);
    if (obj && typeof obj === "object" && !Array.isArray(obj)) return obj;
  } catch {}
  throw new Problem("Invalid JSON.", 400);
}
type Advance = (id: string, auth: string) => unknown;
async function api(
  engine: Engine,
  req: IncomingMessage,
  path: string,
  advance?: Advance,
) {
  const auth =
    req.headers.authorization?.match(/^Bearer ([\w-]{32})$/)?.[1] ?? "";
  const [, , resource, id, action, extra] = path.split("/");
  if (
    req.method === "POST" &&
    /^\/api\/events\/[\w-]{32}\/door\/rotate$/.test(path)
  ) {
    await body(req);
    return engine.rotateDoor(id, auth);
  }
  if (extra !== undefined) throw new Problem("Unknown route.", 404);
  if (req.method === "GET") {
    if (path === "/api/inbound") return { inbound: await engine.inbound() };
    if (path === "/api/nodes") return panel(engine.rpc);
    if (path === "/api/ledger-key") return { publicKey: engine.ledgerKey };
    if (resource === "events" && id) {
      if (!action) return engine.event(id);
      if (action === "ledger") return engine.ledger(id);
      if (action === "ledger.json") {
        const seq = new URLSearchParams(req.url!.split("?")[1]).get("seq");
        if (seq === null) return engine.signedLedger(id);
        if (!/^[1-9]\d*$/.test(seq) || !Number.isSafeInteger(Number(seq)))
          throw new Problem("Invalid sequence.", 400);
        return engine.signedLedger(id, Number(seq));
      }
      if (action === "inbound") {
        engine.event(id, auth);
        return { inbound: await engine.inbound() };
      }
      if (action === "manage") return engine.roster(id, auth, true);
      if (action === "roster") return engine.roster(id, auth);
    }
    if (path === "/api/ticket") return engine.ticket(auth);
  } else if (req.method === "POST") {
    const input = await body(req);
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

function limiter() {
  let minute = -1;
  const counts = new Map<string, number>();
  function take(bucket: string, max: number) {
    const count = counts.get(bucket) ?? 0;
    if (count >= max)
      throw new Problem("Demo rate limit reached. Try again next minute.", 429);
    counts.set(bucket, count + 1);
  }
  return (req: IncomingMessage, path: string) => {
    const current = Math.floor(Date.now() / 60000);
    if (current !== minute) {
      minute = current;
      counts.clear();
    }
    const header = req.headers["x-real-ip"];
    // One trusted loopback TLS proxy must overwrite this header.
    const client =
      typeof header === "string" && isIP(header) ? header : "shared";
    take("global", 3000);
    take(client + "/all", 900);
    if (req.method !== "POST") return;
    take("writes", 150);
    const action = path.split("/").pop()!;
    const limits: Record<string, number> = {
      events: 3,
      rsvp: 12,
      confirm: 8,
      pay: 4,
      preflight: 12,
    };
    if (Object.hasOwn(limits, action))
      take(client + "/" + action, limits[action]);
  };
}
export function app(
  engine: Engine,
  origin = process.env.SHOWUP_ORIGIN,
  advance?: Advance,
) {
  const simulated = "simulated" in engine.rpc;
  if (
    (simulated || process.env.SHOWUP_MOCK_FIBER === "1") &&
    origin !== undefined
  )
    throw Error("Simulated Fiber cannot use SHOWUP_ORIGIN.");
  if (advance && !simulated) throw Error("Sandbox requires simulated Fiber.");
  const hosted = origin ? new URL(origin) : null;
  if (hosted) {
    if (hosted.protocol !== "https:" || hosted.origin !== origin)
      throw Error("Use an exact HTTPS origin without a path.");
    engine.enableHostedMode();
  }
  const limit = limiter();
  let active: Promise<void> | undefined;
  let receipts: Promise<void> | undefined;
  function collect() {
    receipts ??= engine
      .collectReceipts()
      .catch(() => console.warn("Receipt collection deferred."))
      .finally(() => {
        receipts = undefined;
      });
  }
  const sweep = () =>
    (active ??= engine
      .sweep()
      .then(collect)
      .finally(() => (active = undefined)));
  const timer = setInterval(sweep, 600);
  void sweep();
  const server = createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
    res.setHeader("Cross-Origin-Embedder-Policy", "require-corp");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'",
    );
    res.setHeader("Content-Type", "application/json");
    try {
      const host = req.headers.host;
      const allowedHost = hosted
        ? hosted.host === host
        : /^localhost(:\d+)?$/.test(host ?? "");
      if (
        !allowedHost ||
        (req.headers.origin &&
          req.headers.origin !== (hosted?.origin ?? "http://" + host))
      )
        throw new Problem("Untrusted host or origin.", 403);
      const path = req.url!.split("?")[0];
      if (path === "/favicon.ico") {
        res.writeHead(204).end();
        return;
      }
      if (path.startsWith("/api/")) {
        if (hosted) {
          if (path === "/api/nodes" || path === "/api/inbound")
            throw new Problem("Private node panel.", 403);
          limit(req, path);
        }
        const result = await api(engine, req, path, advance);
        res.end(JSON.stringify(result));
        if (req.method === "POST") void sweep();
        return;
      }
      const type =
        path === "/"
          ? "text/html; charset=utf-8"
          : path === "/main.css"
            ? "text/css"
            : path === "/main.js"
              ? "text/javascript"
              : /^\/[\w-]+\.woff2$/.test(path)
                ? "font/woff2"
                : null;
      if (!type) throw new Problem("Not found.", 404);
      const file = await readFile(
        path === "/" ? "web/index.html" : "dist" + path,
      );
      res.setHeader("Content-Type", type);
      res.end(
        simulated && path === "/"
          ? file
              .toString()
              .replace(
                '<html lang="en">',
                advance
                  ? '<html lang="en" data-simulated data-sandbox>'
                  : '<html lang="en" data-simulated>',
              )
              .replace("Fiber testnet", "Simulated Fiber")
          : file,
      );
    } catch (err) {
      const problem =
        err instanceof Problem
          ? err
          : new Problem(
              "Operation interrupted. Check local nodes and refresh.",
              503,
            );
      res.statusCode = problem.code;
      res.end(JSON.stringify({ error: problem.message }));
    }
  });
  const drained = new Promise<void>((resolve) => {
    server.once("close", () => {
      clearInterval(timer);
      void Promise.allSettled([active])
        .then(() => receipts)
        .finally(() => {
          engine.db.close();
          resolve();
        });
    });
  });
  return Object.assign(server, { drained });
}
if (import.meta.main) {
  if (process.env.SHOWUP_MOCK_FIBER === "1")
    throw Error(
      "npm start requires real nodes. For local simulation unset SHOWUP_ORIGIN and use npm run demo:mock.",
    );
  process.umask(0o077);
  const port = Number(process.env.PORT || 4173);
  const server = app(new Engine(process.env.SHOWUP_DATA)).listen(
    port,
    "localhost",
    () =>
      console.log(
        "ShowUp · " + (process.env.SHOWUP_ORIGIN || "http://localhost:" + port),
      ),
  );
  for (const sig of ["SIGINT", "SIGTERM"])
    process.once(sig, () => server.close());
}
