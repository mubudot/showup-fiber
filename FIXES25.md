# Round 25 · Live panel and replay styling

**Pages candidate pending deployment.** [Manifest](docs/release/current.json) · 951,800 bytes · SHA-256 `db7163b2adf3663279a9cd2c2ba169591464926aabf60c822725b6f3b1ce9c79`. The [release notes](docs/release/SHIP3.md) retain the previous production digest.

## What changed

- **Action hierarchy.** Both the inactive replay link and the live button used the same lime fill. The live variant now gives the inactive replay link a neutral surface, dark text and an inset outline. The live button keeps its lime fill. Keyboard focus stays visible on both controls. Labels, navigation, selected state and the offline simulation are unchanged.
- **Payment hashes.** The reported horizontal line could not be reproduced in Chrome. Both widths showed two lines of text with a clear gap, no text decoration, border or generated content. The original code block was transparent inside an opaque modal. With the liquidity bar aligned behind the first line, hiding the bar produced byte-identical hash screenshots at 390 × 844, 390 × 720, 1280 × 800 and 1280 × 720. The cause remains unconfirmed.
- **Preventive change.** Deposit and return hashes now have an isolated stacking context, opaque white background, padding, 1.65 line height and explicit decoration reset. Existing wrap-anywhere and selection behavior remain intact. The panel rules are in [live/style.css](live/style.css). The separate backend cap update is described below.

The [disk and Pages template](tests/build-disk.ts) now requests `telephone=no`. Hash links marked by Apple data detectors inherit the surrounding color and have no text decoration. The Chrome test injects a detector-style link to check both rules and copying at 390 px (DPR 3) and 1280 px. Playwright WebKit was unavailable, so there is no WebKit screenshot or confirmation on iOS. The original screenshots below document the first styling pass.

## Browser evidence

Playwright ran Chrome against the saved production build and the staged candidate. Requests were intercepted locally. The repeating hash is synthetic. No testnet transaction was submitted.

| Area | Before | After |
| --- | --- | --- |
| Header at 390 px | [Before](docs/screenshots/ui25/header-before-390.png) | [After](docs/screenshots/ui25/header-after-390.png) |
| Header at 1280 px | [Before](docs/screenshots/ui25/header-before-1280.png) | [After](docs/screenshots/ui25/header-after-1280.png) |
| Panel at 390 px | [Before](docs/screenshots/ui25/panel-before-390.png) | [After](docs/screenshots/ui25/panel-after-390.png) |
| Panel at 1280 px | [Before](docs/screenshots/ui25/panel-before-1280.png) | [After](docs/screenshots/ui25/panel-after-1280.png) |

## Checks and release files

- **Clock regression.** The original offline review test began failing when the machine clock passed the simulated settlement deadline. The operator and worker now share the fixture clock. Simulated TLC expiries, the demo walkthrough and HTTP quota tests also use their corresponding test clocks. Both repositories passed two consecutive full runs of 159/159 tests with no skips.
- **Recovery commands.** Each [offline recovery block](deploy/README.md#offline-reconciliation) checks the Node executable, service account, working directory, resolver and required inputs before stopping the service. Use one block per recovery.

- [Browser tests](tests/public-browser.ts) passed at both widths with isolated RPCs. They now check button fills and focus rings, opaque hash backgrounds, stacking, line spacing and non-overlapping wrapped text. The existing copy checks still pass.
- [Documentation tests](tests/docs.test.ts) check the pending notice in [README](README.md), [video notes](docs/DEMO_VIDEO.md) and the Pages release notes. The submission retains its production verifier link and is checked independently. The initial notice exceeded the README size limit. Shortening it restored the existing limit check.
- TypeScript and both builds passed. Full suite 159/159, docs 13/13 and privacy 3/3. Both disk variants and all eight screenshots passed the privacy scan. Manifest refresh and release staging produced only `dist/pages/index.html` in the Pages directory. No deployment was performed.

## Daily live-run cap

The only backend change is `limits.perDay` in [live/run.ts](live/run.ts). The worker counts 200 starts per UTC day across the site. The panel reads `limits.perDay` from `/api/health` and displays the installed value. This takes effect on backend upgrade. Changing this quota requires no Pages rebuild.

[Quota tests](tests/public.test.ts) complete 200 simulated check-ins, restart the worker and require HTTP status 429 on admission 201 with no additional payment. They verify the API limits and the separate 20-settlement stop. Network limits remain three starts per rolling hour and six per rolling 24 hours for each IPv4 /24 or IPv6 /64. API reads remain 900 per address and 6,000 globally per fixed minute. The isolated Chrome test checks the panel’s daily count. [Status](STATUS.md) and the [deployment guide](deploy/README.md) describe the upgrade.

### Liquidity estimate

These are code-based testnet bounds for a funded, ready direct channel. No live balances were queried.

- Each deposit holds 1 CKB (100,000,000 shannons). Alice needs at least 11 CKB spendable at admission to keep a 10 CKB reserve. The hub needs 1 CKB inbound capacity. Both directions allow zero payment fees and one part. A no-show credits the hub 1 CKB, which it sends back to Alice. The return uses that credit.
- **200 completed check-ins** reuse the same 1 CKB sequentially. The cumulative holds total 200 CKB. Net channel change is zero. At most 20 settlement attempts are allowed per UTC day. Reaching that limit also blocks new starts, even below 200. With 180 check-ins followed by 20 successful no-shows, 20 CKB moves each way and final balances are unchanged.
- **Stuck hold or failed return.** One unresolved run blocks the next. At most 1 CKB is held or awaiting return. An unreturned settlement leaves Alice down 1 CKB and the hub up 1 CKB until reconciled. For comparison, 200 unreturned settlements would move 200 CKB from Alice to the hub and require 210 CKB at Alice including reserve. Both the single-run guard and the settlement cap prevent that scenario.
- **On-chain operator spend for these runs** is 0 CKB. The public flow only uses the existing channel. Funding, closing, disputes and other operator transactions are outside this estimate.

### Existing VPS upgrade

The archive is named `showup-live-<short public revision>.tar.gz`. Read its SHA-256 from the matching sidecar. The default Node binary is `/opt/showup/node/bin/node`. Compare it with `ExecStart` in `systemctl cat showup-live.service` and set `NODE` if necessary. The fresh-install template uses a different path.

Use the new archive and its matching `.sha256` sidecar in the same directory. Set `bundle` to the supplied archive filename and `BACKEND_ORIGIN` to the existing HTTPS origin. Run the following as the installation administrator after checking that no run is active. Preserve the entire state directory, environment, accounts, units, TLS and nginx configuration. No schema change, dependency install, node restart or nginx reload is required.

```sh
set -eu
node=${NODE:-/opt/showup/node/bin/node}
test -x "$node"
: "${bundle:?Set bundle to the supplied archive filename}"
: "${BACKEND_ORIGIN:?}"
sha256sum -c "$bundle.sha256"
base=/opt/showup
state=/var/lib/showup-live
test -d "$base/app" && test ! -L "$base/app" || exit 1
test -s "$state/live.key"
test -s "$state/live.sqlite"
next=$(mktemp -d "$base/app.next.XXXXXXXX")
tar --no-same-owner -xzf "$bundle" -C "$next"
chmod 755 "$next"
test "$bundle" = "showup-live-$(cut -c1-7 "$next/REVISION").tar.gz"
test -s "$next/dist/showup.html"
grep -q 'perDay: 200,' "$next/live/run.ts"
curl -fsS "$BACKEND_ORIGIN/api/health" | "$node" -e 'const h=JSON.parse(require("node:fs").readFileSync(0,"utf8")); if(h.active!==false) process.exit(1)'
umask 077
backup=$(mktemp -d "$base/backup.XXXXXXXX")
echo "Rollback directory $backup"
systemctl stop showup-live.service
cp -a "$state" "$backup/state"
mv "$base/app" "$backup/app"
if ! mv "$next" "$base/app"; then
  mv "$backup/app" "$base/app"
  systemctl start showup-live.service
  exit 1
fi
systemctl start showup-live.service
systemctl is-active showup-live.service
curl -fsS --retry 5 --retry-connrefused --retry-delay 2 "$BACKEND_ORIGIN/api/health" | "$node" -e 'const h=JSON.parse(require("node:fs").readFileSync(0,"utf8")); console.log(h); const l=h.limits; if(l.perDay!==200 || l.perHour!==3 || l.perClientDay!==6 || l.settledPerDay!==20) process.exit(1)'
```

Check node readiness, balances, retained usage and pause reason. For rollback, stop `showup-live.service`, move the new app to `$backup/rejected`, move `$backup/app` back to `$base/app` and restart only that service. Keep the latest live state. The previous cap may block starts until midnight UTC if usage already exceeds it.
