import { createServer, type IncomingMessage } from "node:http";
import { isIP } from "node:net";
import { PublicRuns, Refusal } from "./run.ts";
import { httpsOrigin } from "./page.ts";

function client(req: IncomingMessage) {
  // nginx overwrites X-Real-IP. Never trust a browser-supplied forwarding chain.
  const address = req.headers["x-real-ip"];
  const prefix = clientPrefix(address);
  // nginx sends a canonical address. Keep it in memory for this minute only.
  return { address: address as string, prefix };
}

export function clientPrefix(value: unknown) {
  if (typeof value !== "string" || !isIP(value) || value.includes("%"))
    throw new Refusal("Proxy client address required.", 403);
  const v4 = (a: number, b: number, c: number) => [a, b, c].join(".") + "/24";
  if (isIP(value) === 4) {
    const [a, b, c] = value.split(".").map(Number);
    return v4(a, b, c);
  }
  // URL canonicalizes embedded dotted IPv4 and equivalent hex spellings.
  const [left, right] = new URL("http://[" + value + "]").hostname
    .slice(1, -1)
    .split("::");
  const head = left ? left.split(":") : [];
  const tail = right ? right.split(":") : [];
  const words = [
    ...head,
    ...Array(8 - head.length - tail.length).fill("0"),
    ...tail,
  ].map((word) => parseInt(word, 16));
  if (words.slice(0, 5).every((word) => !word) && words[5] === 0xffff)
    return v4(words[6] >> 8, words[6] & 255, words[7] >> 8);
  return (
    words
      .slice(0, 4)
      .map((word) => word.toString(16))
      .join(":") + "/64"
  );
}
async function emptyBody(req: IncomingMessage) {
  if (
    !/^application\/json(?:;\s*charset=utf-8)?$/i.test(
      req.headers["content-type"] ?? "",
    ) ||
    req.headers["content-encoding"]
  )
    throw new Refusal("Send JSON.", 415);
  let data = "";
  if (Number(req.headers["content-length"]) > 64)
    throw new Refusal("Body too large.", 413);
  for await (const chunk of req) {
    if (data.length + chunk.length > 64)
      throw new Refusal("Body too large.", 413);
    data += chunk.toString("latin1");
  }
  if (!/^[ \t\r\n]*\{[ \t\r\n]*\}[ \t\r\n]*$/.test(data))
    throw new Refusal("Send an empty JSON object.", 400);
}
const paths = new Set([
  "/api/health",
  "/api/run",
  "/api/run/check-in",
  "/api/run/no-show",
]);
function minuteLimit(perClient: number, global: number) {
  let bucket = -1,
    hits = 0;
  const clients = new Map<string, number>();
  return (key: string, now: number) => {
    const minute = Math.floor(now / 60000);
    if (minute !== bucket) {
      clients.clear();
      bucket = minute;
      hits = 0;
    }
    const count = (clients.get(key) ?? 0) + 1;
    if (count > perClient || hits >= global)
      throw new Refusal("Too many requests. Wait a minute.", 429);
    // Only admitted requests add keys, so the global budget bounds the map.
    clients.set(key, count);
    hits++;
  };
}

export function publicServer(
  runs: PublicRuns,
  backend: string,
  pages: string,
  html: string,
  now = Date.now,
) {
  const allowed = new Set([httpsOrigin(backend), httpsOrigin(pages)]);
  const host = new URL(backend).host;
  const poll = minuteLimit(900, 6000),
    preflight = minuteLimit(180, 1200),
    page = minuteLimit(120, 600),
    write = minuteLimit(180, 1200);
  const timer = setInterval(() => void runs.tick(), 1000);
  const server = createServer(
    { maxHeaderSize: 8192, headersTimeout: 10000, requestTimeout: 12000 },
    async (req, res) => {
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("Vary", "Origin");
      res.setHeader("Referrer-Policy", "no-referrer");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("X-Frame-Options", "DENY");
      res.setHeader(
        "Content-Security-Policy",
        "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
      );
      res.setHeader("Content-Type", "application/json");
      try {
        const { origin } = req.headers;
        if (
          req.headers.host !== host ||
          (origin !== undefined && !allowed.has(origin))
        )
          throw new Refusal("Untrusted host or origin.", 403);
        if (origin) res.setHeader("Access-Control-Allow-Origin", origin);
        const path = req.url!,
          method = req.method;
        if (path === "/" && method === "GET") {
          page(client(req).address, now());
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.setHeader(
            "Content-Security-Policy",
            "frame-ancestors 'none'; base-uri 'none'; connect-src " + backend,
          );
          res.end(html);
          return;
        }
        if (!paths.has(path)) throw new Refusal("Unknown route.", 404);
        const { address, prefix } = client(req);
        if (method === "GET") poll(address, now());
        else if (method === "OPTIONS") preflight(address, now());
        else write(prefix, now());
        if (method === "OPTIONS" && origin) {
          res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
          res.setHeader(
            "Access-Control-Allow-Headers",
            "Authorization, Content-Type",
          );
          res.setHeader("Access-Control-Max-Age", "600");
          res.writeHead(204).end();
          return;
        }
        if (method === "GET" && path === "/api/health") {
          res.end(JSON.stringify(await runs.health()));
          return;
        }
        if (method === "POST") {
          if (!origin) throw new Refusal("Origin required.", 403);
          await emptyBody(req);
          if (path === "/api/run") {
            if (req.headers.authorization)
              throw new Refusal("Unexpected credentials.", 400);
            res.statusCode = 201;
            res.end(JSON.stringify(await runs.start(prefix)));
            return;
          }
        }
        const key =
          req.headers.authorization?.match(/^Bearer ([\w-]{32})$/)?.[1];
        if (!key) throw new Refusal("Run access required.", 403);
        if (method === "GET" && path === "/api/run")
          res.end(JSON.stringify(runs.read(key)));
        else if (
          method === "POST" &&
          (path === "/api/run/check-in" || path === "/api/run/no-show")
        )
          res.end(
            JSON.stringify(
              runs.decide(
                key,
                path.endsWith("check-in") ? "check-in" : "no-show",
              ),
            ),
          );
        else throw new Refusal("Unknown route.", 404);
      } catch (e) {
        const err =
          e instanceof Refusal
            ? e
            : new Refusal("Live testnet unavailable. Try later.", 503);
        res.statusCode = err.status;
        res.end(JSON.stringify({ error: err.message }));
      }
    },
  );
  const drained = new Promise<void>((resolve, reject) =>
    server.once("close", () => {
      clearInterval(timer);
      runs.close().then(resolve, reject);
    }),
  );
  return Object.assign(server, { drained });
}
