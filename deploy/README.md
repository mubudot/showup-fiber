# Capped testnet service

Run these steps **on the destination only**, on Debian or Ubuntu. Prefer a dedicated host. Keep the original nodes stopped. Never run two copies of a channel database. Back up the three stopped directories first. Use the migrated fnn 0.10.1 binary and faucet-funded testnet state. No new channel or wallet is created by this package.

On a shared host, verify that unrelated services use separate unprivileged accounts and cannot read the mode-0700 state directories. Budget RAM for those services, nginx and the OS in addition to the four units (774 MiB combined maxima). Inspect RSS, swap and restarts under load. Adjust memory thresholds or move the workload if headroom is low. The node units need outbound testnet connectivity.

## Prepare

For an existing installation, check `ExecStart` with `systemctl cat showup-live.service`. The hosted upgrade uses `/opt/showup/node/bin/node` by default. Set `NODE` to the installed executable if it differs. For the fresh-install template below, use `export NODE=/opt/node/bin/node` when running the offline reconciliation steps.

Use a privileged shell for installation. Provide these environment values privately on the server.

- `BUNDLE` is the absolute path to the release archive. `FNN_BINARY` is the absolute path to the trusted executable. `MIGRATED` contains directories named seller, alice and bob.
- `SERVICE_PREFIX` is a short lowercase prefix for four new service accounts. `BACKEND_ORIGIN` and `PAGES_ORIGIN` are exact HTTPS origins without paths, ports or trailing slashes. DNS and a valid TLS certificate must already be in place. `TLS_CHAIN` and `TLS_KEY` are absolute paths to the certificate chain and private key.
- Install Node 24 as `/opt/node/bin/node`. The extracted application uses Node built-ins and the bundled page. No npm install is needed. Reserve TCP 4173 for the backend.

```sh
set -eu
export SERVICE_PREFIX BACKEND_ORIGIN PAGES_ORIGIN TLS_CHAIN TLS_KEY
export OUTPUT_DIR=/etc/showup
apt-get install nginx python3-yaml gettext-base
/opt/node/bin/node -e "if (process.versions.node.split('.')[0] !== '24') process.exit(1)"
install -d -m 755 /opt/showup/app /opt/showup/bin
install -m 755 "$FNN_BINARY" /opt/showup/bin/fnn
tar --no-same-owner -xzf "$BUNDLE" -C /opt/showup/app
cd /opt/showup/app
sh deploy/render.sh
for role in seller alice bob web; do
  account="$SERVICE_PREFIX-$role"
  useradd --system --user-group --no-create-home --shell /usr/sbin/nologin "$account"
  if [ "$role" != web ]; then
    dest="/var/lib/showup-$role"
    test ! -e "$dest"
    cp -a "$MIGRATED/$role" "$dest"
    chown -R "$account:$account" "$dest"
    chmod 700 "$dest"
    chmod 600 "$dest/password" "$dest/ckb/key"
  fi
done
install -m 644 "$OUTPUT_DIR/"*.service /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now showup-fnn@seller showup-fnn@alice showup-fnn@bob
systemctl enable --now showup-live
ss -ltn
```

The setup above is for a first install. On updates replace application files only. Preserve the node states, `/var/lib/showup-live` (database, WAL and key) and service accounts. Never run the migration copy again against an existing installation.

## Check before opening access

1. Verify each service is active. Each node renders a private runtime YAML from its migrated config. RPCs bind only to IPv4 loopback on 18227, 28227 and 38227. Alice and Bob P2P use loopback on 28228 and 38228. Only seller P2P listens publicly on 18228. The launcher sets automatic CKB funding to zero and the minimum to `1000000000000000000` shannons. In fnn 0.10.1 zero leaves inbound CKB requests pending manual acceptance. The launcher also removes UDT auto-accept amounts, keeps the whitelist and rejects missing node state. Keep RPC, management ports and the backend firewalled. Allow only HTTPS and seller P2P for this demo. If Alice did not reconnect after migration, reconnect her to the original seller peer locally using the existing private operator tooling.
2. The nginx block assumes direct client connections and overwrites the client address. Do not place another proxy in front without configuring trusted address handling. Install it into the nginx HTTP context, check TLS and run the smoke test.

```sh
install -m 600 "$OUTPUT_DIR/showup.conf" /etc/nginx/conf.d/showup.conf
nginx -t
systemctl reload nginx
curl --fail "$BACKEND_ORIGIN/api/health"
```

3. Require all three node checks, a ready direct channel, sufficient reserve and no pause or active run. Run the following from the release directory with Node 24. It uses two runs, including one real 1 CKB settlement and one normal 1 CKB payment back. Inspect the two balances and payment hashes. Watch service RSS and restarts under traffic. The memory limits are initial budgets for a small host.

```sh
SHOWUP_API_ORIGIN="$BACKEND_ORIGIN" "${NODE:-/opt/node/bin/node}" tests/public-e2e.ts
```

## Pages and the public service

[Pages](https://showup-fiber.pages.dev/) offers the simulation and an optional **Live testnet run** panel. It contacts [the live backend](https://showup-fiber.duckdns.org) only when opened. The backend uses `SHOWUP_ORIGIN=https://showup-fiber.duckdns.org` and `SHOWUP_PAGES_ORIGIN=https://showup-fiber.pages.dev`, with `SHOWUP_PUBLIC_LIVE=1` and an absolute `SHOWUP_DATA`. Leave simulator and Fiber endpoint overrides unset.

For the Pages file, run these commands from a source checkout with dependencies installed.

```sh
SHOWUP_API_ORIGIN=https://showup-fiber.duckdns.org npm run build:disk
npm run scan:disk
```

The output is `dist/showup.html`. The deployed Pages build uses this origin. Keep it exported when checking parity. For the backend bundle, unset `SHOWUP_API_ORIGIN` and build again. The server injects its origin into the default simulation at startup.

**Optional redirect.** Keep a valid certificate for the former name. In a separate TLS server block with `server_name old.example;`, use `return 308 https://primary.example$request_uri;`. Replace both placeholders. Configure the client to call the primary origin directly because API requests reject redirects.

## Limits and recovery

These instructions cover **backend `cec1e10` and later** with the matching nginx template. Verify the installed `REVISION` before using this procedure. Pages can run independently of a backend upgrade.

One direct run at a time. Each IPv4 /24 or IPv6 /64 shares three starts per rolling hour and six per rolling 24 hours. After the backend upgrade, 200 starts or 20 settlement attempts across the site stop new runs until UTC midnight. Check the installed values in `/api/health`. Each action requires the run capability and permits one decision.

| Independent app budget per fixed minute | Per client | Global |
| --- | ---: | ---: |
| API GET | 900 per address | 6,000 |
| API OPTIONS | 180 per address | 1,200 |
| GET / | 120 per address | 600 |
| Writes | 180 per prefix | 1,200 |

Polling cannot consume starts or preflights. At nginx, each address shares 15 requests per second across API methods with a further four-per-second POST limit. The page has its own two-per-second zone. On upgrade, install the page zone, exact root location and API-only location together. Both locations inherit the proxy headers and timeouts from the server block.

Use one process per data directory. On first open, the service adds missing recovery columns to `runs` automatically. An active legacy row with `cancelAt` counts as one attempt. Keep the original database, WAL, key and quotas. Restart cancels undecided holds. Node outages can delay any recovery.

- **Settlement.** Unattended holds enter cancellation at the two-minute deadline. For an already dispatched settlement the worker waits another 120 seconds, then allows up to three cancellation attempts at least 120 seconds apart. Each requires the signed Received invoice, Alice’s Inflight payment for the same hash, matching held transfers on the original channel and exact held balances. The worker commits `cancelAttempts` and `cancelAt` before each RPC. A crash spends that attempt. Even after RPC failure it checks the invoice again. Paid takes the normal return path. Cancellation requires a Cancelled or Expired invoice, Alice’s matching Failed payment and a restored idle channel. After three unconfirmed attempts the worker stays paused and keeps observing.
- **Return.** RPC failure or a 60-second delay pauses starts. The worker rechecks every 30 seconds. It commits a return hash before sending and requires Alice’s completed payment, the original idle channel and exact −1/+1 CKB deltas. A completed return requires the correct receipt, paid invoice and both balances back at baseline.
- **Missing session.** Wait at least two minutes from the return claim, or from first observation for a legacy row with no send time. A specific missing-session response permits retiring an Open return invoice once. Confirm it is Cancelled or Expired and recheck session absence. Only then can the worker queue one fresh invoice and recheck the old invoice, session, payment and channel before dispatch. A successful send reply, observed session, Received or Paid invoice, or restored balances prevent another automatic transfer. An explicit failed session or a second unsent attempt with a shortfall needs operator review.

### Offline reconciliation

1. Restore connectivity and allow automatic confirmation first. Inspect the active deposit, return and recent audit entries locally. Never delete state, edit rows or repeat a payment with an uncertain outcome.

```sh
set -eu
cd /opt/showup/app
node=${NODE:-/opt/showup/node/bin/node}
test -x "$node"
web_account=$(systemctl show showup-live.service --property=User --value)
test -n "$web_account"
runuser -u "$web_account" -- "$node" --input-type=module -e 'import {DatabaseSync} from "node:sqlite"; const db=new DatabaseSync("/var/lib/showup-live/live.sqlite",{readOnly:true}); console.table(db.prepare("SELECT phase,hash,returnHash,priorHash,cancelAt,cancelAttempts,sentAt,retireAt,seen,pause FROM runs WHERE done=0").all()); console.table(db.prepare("SELECT * FROM audit ORDER BY time DESC LIMIT 12").all())'
```

2. For a terminal failure, keep the nodes running. The recovery commands below stop only the web service. Confirm the invoice and payment statuses privately by full hash. For a confirmed Failed return with an unpaid invoice, reconcile the exact shortfall on the same channel while the worker is stopped. For a missing session use the resolver first. If a payment may still complete, do not transfer anything. Restart observation and investigate.
3. Set `DEPOSIT_HASH` to the full original deposit payment hash from the paused row. Set `BACKEND_ORIGIN` to the installed HTTPS origin. Each block looks up the service account before stopping the service. The resolver requires the web service to be inactive. It may claim and cancel an overdue hold or retire an unpaid return invoice under the same guards as the worker. It never settles or sends payments. A refusal may leave a durable claim or observation. Never clear it manually.

```sh
set -eu
cd /opt/showup/app
node=${NODE:-/opt/showup/node/bin/node}
test -x "$node"
web_account=$(systemctl show showup-live.service --property=User --value)
test -n "$web_account"
: "${DEPOSIT_HASH:?}" "${BACKEND_ORIGIN:?}"
test -r live/resolve.ts
systemctl stop showup-live.service
runuser -u "$web_account" -- env SHOWUP_DATA=/var/lib/showup-live "$node" live/resolve.ts "${DEPOSIT_HASH:?}"
systemctl start showup-live.service
curl --fail "$BACKEND_ORIGIN/api/health"
```

**One extra cancellation.** Only for a paused `settling` row with `cancelAttempts = 3`, use this block instead of the standard recovery block above. The same hold and balance checks apply. This spends a fourth and final claim even if the RPC fails. A repeat invocation cannot issue another cancel. If the outcome stays uncertain, keep observing and investigate the nodes. Never reset the counter.

```sh
set -eu
cd /opt/showup/app
node=${NODE:-/opt/showup/node/bin/node}
test -x "$node"
web_account=$(systemctl show showup-live.service --property=User --value)
test -n "$web_account"
: "${DEPOSIT_HASH:?}" "${BACKEND_ORIGIN:?}"
test -r live/resolve.ts
systemctl stop showup-live.service
runuser -u "$web_account" -- env SHOWUP_DATA=/var/lib/showup-live "$node" live/resolve.ts "${DEPOSIT_HASH:?}" --recancel
systemctl start showup-live.service
curl --fail "$BACKEND_ORIGIN/api/health"
```

If the command prints `returnDue`, restart the worker as shown to verify and send the pending return. If a second unsent return has been retired, confirm both sessions are absent and invoices unpayable before manual reconciliation. A terminal result requires restored balances on the original idle channel and records `operator resolved returned` or `operator resolved cancelled` in the same transaction as the terminal state. On refusal the shell stops before restart. Review the reason and resume the service for observation when safe. Check health before allowing new runs.
