import { createServer, type IncomingMessage } from "node:http";
import { readFile } from "node:fs/promises";
import { Engine, Problem } from "./engine.ts";
import { panel } from "./fiber.ts";

async function body(req: IncomingMessage) {
  if (req.headers["content-type"] !== "application/json")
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
async function api(engine: Engine, req: IncomingMessage, path: string) {
  const auth =
    req.headers.authorization?.match(/^Bearer ([\w-]{32})$/)?.[1] ?? "";
  const [, , resource, id, action, extra] = path.split("/");
  if (extra !== undefined) throw new Problem("Unknown route.", 404);
  if (req.method === "GET") {
    if (path === "/api/nodes") return panel();
    if (resource === "events" && id) {
      if (!action) return engine.event(id);
      if (action === "ledger") return engine.ledger(id);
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
      if (action === "close") return engine.close(id, auth);
    }
    if (path === "/api/ticket/confirm") return engine.confirm(auth);
    if (path === "/api/ticket/pay") return engine.pay(auth, input.wallet);
    if (path === "/api/ticket/withdraw") return engine.withdraw(auth);
  }
  throw new Problem("Unknown route.", 404);
}

export function app(engine: Engine) {
  let active: Promise<void> | undefined;
  const sweep = () =>
    (active ??= engine.sweep().finally(() => (active = undefined)));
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
      if (
        !host ||
        !/^localhost(:\d+)?$/.test(host) ||
        (req.headers.origin && req.headers.origin !== "http://" + host)
      )
        throw new Problem("Use localhost.", 403);
      const path = req.url!.split("?")[0];
      if (path.startsWith("/api/")) {
        const result = await api(engine, req, path);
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
      res.end(file);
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
  server.on("close", () => {
    clearInterval(timer);
    void Promise.resolve(active).then(() => engine.db.close());
  });
  return server;
}
if (import.meta.main) {
  process.umask(0o077);
  const port = Number(process.env.PORT || 4173);
  app(new Engine(process.env.SHOWUP_DATA)).listen(port, "localhost", () =>
    console.log("ShowUp · http://localhost:" + port),
  );
}
