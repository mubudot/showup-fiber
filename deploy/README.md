# Capped testnet service

Run these steps **on the destination only**, on a dedicated Debian or Ubuntu host. Keep the original nodes stopped. Never run two copies of a channel database. Back up the three stopped directories first. Use the migrated fnn 0.10.1 binary and faucet-funded testnet state. No new channel or wallet is created by this package.

## Prepare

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

1. Verify each service is active. Each node renders a private runtime YAML from its migrated config. RPCs bind only to IPv4 loopback on 18227, 28227 and 38227. Alice and Bob P2P use loopback on 28228 and 38228. Only seller P2P listens publicly on 18228. The launcher disables automatic CKB and UDT channel acceptance, keeps the whitelist and rejects missing node state. Keep RPC, management ports and the backend firewalled. Allow only HTTPS and seller P2P for this demo. If Alice did not reconnect after migration, reconnect her to the original seller peer locally using the existing private operator tooling.
2. The nginx block assumes direct client connections and overwrites the client address. Do not place another proxy in front without configuring trusted address handling. Install it into the nginx HTTP context, check TLS and run the smoke test.

```sh
install -m 600 "$OUTPUT_DIR/showup.conf" /etc/nginx/conf.d/showup.conf
nginx -t
systemctl reload nginx
curl --fail "$BACKEND_ORIGIN/api/health"
```

3. Require all three node checks, a ready direct channel, sufficient reserve and no pause or active run. Run the following from the release directory with Node 24. It uses two runs, including one real 1 CKB settlement and one normal 1 CKB payment back. Inspect the two balances and payment hashes. Watch service RSS and restarts under traffic. The memory limits are initial budgets for a small host.

```sh
SHOWUP_API_ORIGIN="$BACKEND_ORIGIN" /opt/node/bin/node tests/public-e2e.ts
```

The backend serves its own live-enabled page using the bundled simulation and `SHOWUP_ORIGIN`. The public API requires `SHOWUP_PUBLIC_LIVE=1`, `SHOWUP_PAGES_ORIGIN` and an absolute `SHOWUP_DATA`. Leave simulator and Fiber endpoint overrides unset. For a separate Pages candidate build from source with dependencies installed, set `SHOWUP_API_ORIGIN` to the backend origin for `npm run build:disk` and run `npm run scan:disk`. The backend package always takes the original simulation-only file. Publishing a candidate is a separate decision.

## Failure handling

Only one process may own the demo data. A two-minute deadline triggers cancellation, including for abandoned tabs. A restart cancels undecided holds and observes dispatched settlements by hash. If a node is down, cancellation must wait for RPC recovery. Never replay an ambiguous send. The service checks the exact balance change before creating a return invoice and requires the original balances before admitting another run.

If health reports a pause, keep new runs disabled. Restore connectivity and check the local audit trail with the read-only command below. Inspect invoice and payer states privately by hash. A confirmed return clears automatically when the channel balances match. If a return definitively failed, reconcile the outstanding 1 CKB manually on the same channel and have the operator review the paused row before resuming. Never delete the database to clear a limit or send a second payment when the first is uncertain.

```sh
/opt/node/bin/node --input-type=module -e 'import {DatabaseSync} from "node:sqlite"; const db=new DatabaseSync("/var/lib/showup-live/live.sqlite",{readOnly:true}); console.table(db.prepare("SELECT phase,hash,returnHash,pause FROM runs WHERE done=0").all()); console.table(db.prepare("SELECT * FROM audit ORDER BY time DESC LIMIT 12").all())'
```
