# Legacy event server

For public judging, [Pages](https://showup-fiber.pages.dev/) offers the simulation and a **Live testnet run** panel connected to [the capped backend](https://showup-fiber.duckdns.org). Follow the [isolated deployment guide](deploy/README.md) for that service.

The event server below exposes management actions and uses a different budget. It binds to localhost even in hosted mode. Keep it private.

## Prepare

1. Use a dedicated unprivileged account, Node 24 and dedicated, minimally funded testnet channels. Give Alice a direct channel to the hub and Bob a route through Bottle. Check that the peers are connected on both legs. Keep all RPC endpoints private. Never reuse a real wallet.
2. Run `npm ci && npm run check && npm test && npm run build` in the app directory. Create a persistent private data volume and preserve the engine key separately from database backups. Run exactly one server per database.
3. Configure a single trusted TLS reverse proxy on the same host. Allow only the intended host, preserve Host and Origin, **replace** X-Real-IP with the client's address and discard incoming forwarding headers. Never forward to fnn. Disable request body, authorization header and response logging. Restrict access to invited testers at the proxy. Set connection and request rate limits there too.

Example using an already configured TLS virtual host in nginx, inside its server block. Substitute the intended hostname for the reserved example below and use the same hostname for SHOWUP_ORIGIN. Keep the node process reachable only by the local proxy and trusted operators.

```nginx
location / {
    client_max_body_size 8k;
    proxy_set_header Host $http_host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For "";
    proxy_pass http://localhost:4173;
}
```

## Start locally behind the proxy

```sh
umask 077
export SHOWUP_ORIGIN=https://demo.invalid
export SHOWUP_DATA=./data
node server.ts
```

The origin must be an exact canonical HTTPS origin without a trailing slash. An unset origin means localhost-only development with uncapped wallets. Never point the proxy at that mode. The hosted node panel is blocked. Keep the proxy's default virtual host closed. Serve the app at the root. Use HTTPS for camera access.

## Limits and checks

- The host accepts events ending within 24 hours and deposits of 1–5 test CKB. Each demo wallet permits two simultaneous payments. Both wallets share **25 test CKB per database**. Each send permanently reserves the deposit plus 0.01 CKB of maximum routing fee before calling fnn. Refunds, interruptions, failures and retries consume the budget. Restarting preserves it. Replacing or rolling back the database defeats the cap.
- Per client per UTC minute, allow 3 event creates, 12 RSVPs, 8 confirmations, 12 invoice checks, 4 demo payments and 900 API requests. All clients together get 150 POSTs and 3,000 API requests per minute. Missing or invalid client addresses share one bucket. Rate counters reset on process restart. Distributed clients can exhaust the demo. The proxy should restrict access and enforce its own limits.
- Before inviting anyone, check that an incorrect Host or Origin and the node panel return 403, an oversized deposit returns 400 and repeated creates return 429. Verify on two devices that a door link cannot close an event. Keep bearer links private. A custom proxy must never log them.
- Stop admitting testers at the proxy first. Leave the watcher and nodes available until outstanding deposits resolve. Check both channel balances and payment sessions. Stop the app with SIGTERM and retain the data volume. Keep the nodes monitored for channel recovery.

## If a door link leaks

On the private dashboard, choose **Rotate door link** and confirm. All copies of that event’s old staff link lose roster and check-in access immediately. Share the new **Door QR** privately. Rotation survives restarts. It cannot undo admissions or erase data already copied. Review the check-ins and keep the watcher running.

If the dashboard is unavailable, restrict roster and check-in requests at the proxy. Blocking a fragment alone cannot stop a copied credential. A compromised organiser link still grants full access. Restrict the service and investigate. Do not replace the engine key. Active deposits and signing continuity depend on it.
