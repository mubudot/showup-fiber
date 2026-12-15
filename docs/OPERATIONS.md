# ShowUp operations and evidence

## Before locking funds

**Testnet only.** A no-show can lose the deposit plus routing fees. Staff can refuse a scan. The hub receives forfeits and pays the named fund manually. The engine operator controls the preimages. Read [the trust model](../THREAT_MODEL.md) before locking funds.

## Try it in two minutes

**Hosted demo.** [Pages](https://showup-fiber.pages.dev/) opens in simulation. **Live testnet run** opens a separate panel that calls [the live service](https://showup-fiber.duckdns.org). The operator runs the payer and hub and controls settlement. No guest wallet is connected. The live panel uses 1 test CKB. tUSD deposits on Pages stay simulated. See [limits and recovery](../deploy/README.md#limits-and-recovery).

**Full disk sandbox.** Leave `SHOWUP_API_ORIGIN` unset. With Node 24 and dependencies installed, run `npm run build:disk` once and open or copy `dist/showup.html`. The resulting file needs no server or installation. It bundles the React UI, the same Engine, SQLite in memory, the simulated RPCs, the local workshop fixtures and vendor notices. Use the role bar within one tab. Private links expire on reload. Use a current browser with WebAssembly, gzip DecompressionStream and Web Crypto Ed25519. Both default offline builds work without network requests. No simulated invoice is payable on a real node.

**No installation.** Save the [guided simulation](showup.html) and open it locally in a current browser. Use a browser that runs JavaScript on local files. Some phone file previews display only text. This small model supports one new alias, two seeded workshops, alias check-in, closing, simulated payout and downloadable v3 snapshots. It uses the shared verifier and a fresh Web Crypto Ed25519 signer. Reloading resets both events.

**Local server.** With Node 24, run these commands in the repository root.

```sh
npm ci
npm run demo:mock
```

Open the printed organiser, door, RSVP, ticket and node links. Watch Alice check in automatically after 30 seconds. Leave Bob unscanned to see his routed hold settle at close. The final table compares spendable balances before, during and after both holds. Add `-- --keep` to keep exploring after the table prints.

- **Explore at your own pace.** Run `npm run demo:sandbox` instead for a local simulation on port 4173 (override with `PORT`). Switch between seeded tickets and staff views with **Demo roles**. Registration stays open for 12 hours. Comet already checked in. Scan Alice or use the door list, leave Bob as a no-show, lock Nova’s free RSVP or register yourself. On the dashboard, **Advance to event end** ends registration immediately in this sandbox. Choose **Close event** to resolve the remaining holds. The **Minimum dashboard** link opens a second event with two deposits and three seats required. Advance that event to see both holds cancelled. Ctrl+C discards everything.
- **No nodes required.** This command explicitly enables `SHOWUP_MOCK_FIBER=1`. The amber **Simulated Fiber** badge marks an in-memory simulation. Use the demo wallets. Simulated invoices cannot be paid externally. Unset `SHOWUP_ORIGIN` first.
- **Real testnet.** With the [three nodes configured](#run-locally), run `npm run demo`. **Bob spends 1 test CKB plus routing fees.** Preflight checks the chain, version, live peers, Bottle identity, ready channels and liquidity. Keep balances stable. The demo uses a temporary database. Only the RSVP link is public.

### Try a simulated stable deposit

Open the [hosted simulation](https://showup-fiber.pages.dev/), use the full disk build or run `npm run demo:sandbox`. The lite tour covers CKB only. **tUSD** represents a six-decimal asset in the simulator. This simulation uses no live channel or external payment option. For direct testnet tUSD see the [xUDT run](UDT_E2E.md). Neither asset has fiat value.

1. Choose **tUSD demo**. Alice and Bob each have 5 tUSD locked. To add a seat, use **tUSD RSVP**, register an alias, request the invoice and choose **Alice · direct**. The alias shares Alice’s demo wallet.
2. Under **tUSD Door**, check Alice and any added guest in. Each gets 5 tUSD back. Leave Bob unscanned. Return to **tUSD demo**, advance and close. Bob forfeits 5 tUSD and pays a separate 0.001 tUSD routing fee.
3. **Record payout** adds a simulated receipt for 5,000,000 base units. Verify the signature and download the v4 snapshot from **Event report**. Inspect it in **Verify a ledger** or run `npm run verify -- snapshot.json`. The CSV includes the asset and base units.
4. Open **tUSD minimum** and advance. Two guests fall short of three seats, so both holds return. For a custom amount choose **Create event** and select **tUSD** under **Deposit asset**. Use whole units.

### If the door loses connectivity

Load the scanner while connected. [Amber scans](screenshots/door-offline.png) are queued in this tab. Leave it open and reconnect **before close**. Use **Retry now** even if the browser still says Offline. A proxy rejection keeps the queue. If the staff link is revoked, give the organiser the listed aliases to reconcile before close. Check **Last 10 scans** for decisions and confirm **Released** against the roster. A queued scan alone cannot prevent a forfeit. With tab storage disabled, scanning is blocked. The disk sandbox runs locally even without a connection.

## Why Fiber hold invoices?

Start with CKB meetups and hackathons where guests already have funded channels. A host can distinguish interest from commitment before ordering meals or booking another room. Whether deposits actually reduce empty seats is a pilot question.

| Deposit method | When the guest attends | Cost and constraints |
| --- | --- | --- |
| ShowUp on Fiber | Cancel the original hold at the door | Zero net debit in [both tested routes](SPIKE_RESULTS.md). Holds tie up liquidity. The operator controls settlement. |
| Card charge and refund | Return the captured charge | [Stripe’s standard US pricing](https://stripe.com/pricing) retains the original processing fee. |
| Card authorisation | Release an uncaptured hold | [Manual capture](https://docs.stripe.com/payments/place-a-hold-on-a-payment-method) is a close alternative for card users. The organiser must respect the authorisation deadline. |
| L1 contract escrow | Spend the escrowed output under the contract rules | On-chain funding and release need confirmation and transaction fees. Batching can spread costs. Attendance still needs a trusted signal. |

**Illustrative event.** Fifty $10 US domestic online card charges cost $29.50 at 2.9% + $0.30 each, even if all are refunded. That calculation applies to captured charges only. At our measured testnet rates, 45 cancellations and five routed forfeits of 1 CKB each would put 5 CKB on the hub and cost those five payers a combined 0.005 CKB in routing fees. This compares workflows, without assigning a dollar value to test CKB. [Pilot economics and wallet roadmap](PITCH.md)

### Minimum seats to run

Set a minimum from 1 to capacity, or leave it at zero for ordinary events. For a workshop that needs eight confirmed guests, seven locked deposits and twenty free RSVPs mean cancellation. Only seats locked before start and still active at the decision count. Check-in waits for that decision. If the minimum is missed, ShowUp closes the event, clears outstanding settlement secrets from the live database and cancels the holds. Guests pay no routing fee in the tested cancellation paths. Release can remain pending while a node is unavailable. The dashboard separates quorum releases from door check-ins and withdrawals.

## What happened on testnet

[The three-node HTTP run](../E2E.md) matched both payment hashes and TLC expiries on fnn 0.10.1. Each seat cost 1 test CKB to lock. Times include polling and are observation bounds for this run.

| Route | Outcome | Pay to lock | Action to ledger | Action to payer balance | Spendable CKB before → held → after |
| --- | --- | ---: | ---: | ---: | --- |
| Alice direct | Refunded | 642 ms | 109 ms | 121 ms | 498 → 497 → 498 |
| Bob via Bottle | Forfeited | 1,777 ms | 625 ms | 1,043 ms | 497.998 → 496.997 → 496.997 |

The [live browser refund](LIVE.md) and [external CLI quorum run](QUORUM_E2E.md) used separate holds. In the HTTP run the hub received 1 CKB. Bob paid another 0.001 CKB for routing. A [separate direct and routed probe](SPIKE_RESULTS.md) observed zero net debit on both cancellations.

## From RSVP to close

```mermaid
sequenceDiagram
    participant G as Guest
    participant S as ShowUp
    participant H as Fiber hub
    G->>S: RSVP for free, then request a seat
    S->>H: new_invoice(payment_hash)
    G->>H: send_payment(invoice) direct or via Bottle
    H-->>S: Received before start with space available
    S-->>G: Locked seat and door QR
    alt Door check-in, early withdrawal or missed minimum
        S->>H: cancel_invoice(payment_hash)
        H-->>G: Channel balance released
    else No-show at timely close
        S->>H: settle_invoice(preimage)
        H-->>S: Paid to hub for manual fund payout
    end
```

These screens use simulated funds. Regenerate all eight with `npm run screenshots` and installed Chrome.

| Register interest | Lock the deposit |
| --- | --- |
| ![Public RSVP and deposit terms](screenshots/rsvp.png) | ![Private guest payment options](screenshots/lock.png) |

<p>
  <img src="screenshots/pass.png" width="205" alt="Locked mobile ticket with the door QR">
  <img src="screenshots/door.png" width="205" alt="Staff see the guest alias and refund after admission">
</p>

![Organiser dashboard after close](screenshots/dashboard.png)

![Guest receipt with the operator-observed Fiber timeline](screenshots/timeline.png)

### Event report

On a closed dashboard choose **Event report** beside **Verify ledger signature**. Check pending counts before sharing. Reopen after settlement or payout to take a new reading. **Print / PDF** uses one A4 sheet. Disable browser headers and footers to avoid printing the private dashboard URL. **Download signed snapshot** saves the exact checkpoint used by the sheet. Run its printed command in the repository with the download alongside it. The fee for the manual payout is signed. Compare the commitment against an independently published copy. Guest routing fees, time zone and title come from the dashboard and are unsigned.

The report uses the time zone shown on the creation form and retains the ISO close time. Events created before the zone was stored, or through the API without `timeZone`, use UTC. Attendance is checked-in invoices divided by all invoices, including expired or withdrawn ones. A dash means no invoices. Attendee returns count checked-in refunds only. The overall released amount also includes cancellations without a check-in.

![Simulated organiser report](screenshots/report.png)

## Run locally

Use Node 24 and three funded fnn 0.10.x testnet nodes. The tested version is 0.10.1. Default local RPC ports are 18227 for the hub, 28227 for Alice and 38227 for Bob. Override them with FIBER_HUB_URL, FIBER_ALICE_URL and FIBER_BOB_URL as needed. Use private, trusted endpoints. Give Alice a direct channel to the hub and Bob a route through Bottle. Check live peer connections as well as channel state.

```sh
npm ci
npm start
```

Open http://localhost:4173. Save the private dashboard link. Share the RSVP link with guests and the separate door link with trusted staff. Guests should save their private ticket links. There is no account recovery.

1. Create an event. Confirmation opens 24 hours before start by default, configurable from 1 to 72 hours. Free RSVPs and unpaid invoices never take a seat.
2. Get an invoice and pay **once**. The first payments the watcher sees as Received before start get seats. Pay early enough for routing and polling. Late or excess payments are cancelled, even after downtime. Guests can withdraw before start.
3. Scan the door QR or check the guest in by alias. A check-in commits the refund and clears the sealed preimage immediately. The scanner stays on until stopped. A repeated ticket shows an amber warning.
4. Close from the scheduled end. New events auto-close an hour later unless the organiser selects manual close. At end plus 1 hour 45 minutes the settlement window ends. A missed window releases unclaimed holds. A settlement already dispatched is never reversed by the watcher.

## Pay and verify

| Path | What it does |
| --- | --- |
| Demo wallet | Shared custodial test CKB with a 0.01 CKB fee limit per send. Alice pays directly and Bob routes through Bottle. A failed attempt can be retried once the payer reports Failed or no session and the hub still shows Open. |
| Fiber node | Copy the invoice, scan it with a compatible wallet or run the ticket's fnn-cli command on your funded node. Use the correct RPC URL. Choose the direct or single-router budget below. For live tUSD the UI offers Alice or a Fiber node and caps fees at 10,000 base units. Only the direct channel was tested. |
| Browser (experimental) | Requires a custom injected `window.fiber.sendPayment` adapter. No wallet is bundled. |
| Public ledger | `GET /api/events/{id}/ledger` lists hashes in hash order, status and a check-in flag. Public timelines expose approximate activity times without aliases. Search by hash to expand a timeline. |

The **Verify yourself** command queries the sending node. A released payment normally appears as Failed. Check the spendable balance too. Shared-wallet users need the operator to run this command. A public ledger entry is an assertion by the operator.

### Pay from your own fnn node

On your private ticket choose **Fiber node → Check before paying**. This checks the hub invoice and available space at that instant. Only your sending node knows its route. Select the correct testnet RPC endpoint and append `--dry-run true` to preview routing and fees. If you already attempted a payment, check its status before sending anything else.

Copy **one** command from the ticket. These fnn 0.10.1 examples use the minimum 9,600,000 ms final delta. The ticket calculates the actual limit and substitutes the invoice. The cap is 1,000,000 shannons (0.01 CKB).

```sh
# Direct channel to hub (+4 h)
fnn-cli payment send_payment --invoice <invoice> --tlc-expiry-limit 24000000 --max-fee-amount 1000000
# Via one router (+8 h)
fnn-cli payment send_payment --invoice <invoice> --tlc-expiry-limit 38400000 --max-fee-amount 1000000
```

These are upper bounds for direct and Bottle-like routes. They do not select a path. Other hop policies or additional routers can exceed the budget.

## Record a manual payout

The [live event report](STORY.md) traces one payment back to a controlled node acting as beneficiary.

After closing, wait for every invoice to resolve. The local dashboard offers **Record payout** for a positive forfeited total. In the sandbox this creates a synthetic receipt only. On testnet ask the fund for a signed fixed-amount SHA-256 invoice in the event asset covering the total or more. Pay it separately from the hub. Confirm receipt independently, then paste the original paid invoice and confirm publication. ShowUp reads the invoice and successful hub session and never sends this payment. The payout hash, preimage, amount and fee become public. The amount comes from the invoice because the observed session has no amount field. See [trust limits](../THREAT_MODEL.md).

## Check a receipt

Open **Public ledger** on a ticket to find its hash, or paste at least six hex digits into the RSVP ledger, with or without `0x`. A prefix may match several rows. Compare the full hash and status with `fnn-cli payment get_payment --payment-hash <hash>` on the sending node. A cancelled hold usually shows Failed and restores the balance. A settled no-show shows Success. Other failures also show Failed, so inspect the invoice and balance before drawing conclusions.

For shared wallets, the ticket can show a terminal payer-reported fee. After a cancellation, the two spendable values are observations on the same channel while the matching TLC was present and after it cleared. Other payments can affect these numbers. A node outage, a missing observation or an external payer can leave them unavailable. The hub confirmation timer measures the time to the watcher’s cancellation confirmation.

For a forfeited shared-wallet payment, the ledger can also show the preimage already revealed to the payer. The browser checks its SHA-256 hash. A match confirms that the two values belong together. It cannot establish who received the funds. Receipts are optional and external payers must check their own nodes.

For an independently published base64 public key, expand **Pin expected signer key**, paste it and click **Verify ledger signature**. After verification you can copy an offline command for that signer. A command generated from an unconfirmed signer only repeats the original trust assumption. V3 signs event terms, the simulation flag, the manual payout record and the preceding head’s hash. The browser keeps the last verified snapshot locally for each event. Check a history warning before trusting a newer result. V1 and v2 downloads still verify individually.

Compare consecutive downloads with `npm run verify -- old.json new.json`. Pass intervening files in order for gaps. Fetch a saved checkpoint at `GET /api/events/{id}/ledger.json?seq=N`. The browser requests missing links automatically for gaps of up to 256. A first verification cannot establish what happened before that snapshot.

Click **Verify ledger signature** to verify the event, Ed25519 signature and every supplied receipt against the displayed rows. The short fingerprint identifies the supplied public key. This cannot establish freshness or the operator’s identity. For an independent check, download the signed snapshot or request `GET /api/events/{id}/ledger.json`. Check the event ID and run `npm run verify -- showup-ledger.json`. The public signing key is available at `GET /api/ledger-key`. Set `SHOWUP_LEDGER_KEY` to an independently trusted base64 public key to require a specific signer. Without a pin, verification only checks consistency with the key in the file. See [the trust model](../THREAT_MODEL.md) for what this establishes.

## What happens if the engine stops?

One direct testnet hold returned automatically. Recovery depends on the channel and peers. The invoice deadline is a settlement policy boundary. A Received payment has a separate channel expiry. The ticket shows observed incoming and demo payer TLC expiries when available. External payers should check their own outgoing channel. Offline recovery may require a force-close, fees and additional time.

Invoice expiry in seconds and the minimum final delta in milliseconds cover event end plus two hours, with a 160-minute floor. The delta starts at payment. Fiber adds privacy padding and forwarding time. ShowUp reserves two days below the 14-day protocol ceiling and limits demo sends to the requested delta plus 4 hours direct or 8 hours via Bottle. Other routes may need more time. The watcher stops new settlements at least 15 minutes before the invoice deadline.

The [direct probe and recovery procedure](FAILSAFE.md) document an early ExpiryTooSoon failure at 09:00:17 UTC after engine exit. Alice had 499 of 499 CKB spendable at 09:25:36, before the 11:40:34 TLC expiry. The invoice still read Received. The [27-hour and 75-hour Bottle probes](LONG_HOLD.md) tested acceptance followed by immediate cancellation.

## Reading the dashboard

Use **My events → Save in this tab** on a trusted organiser device to bookmark the current dashboard. The creation page links to the list. Open it to refresh attendance and amounts across saved events. **Forget** removes a bookmark. Use **Staff access** on the dashboard to rotate a door link.

Payer fees appear only on matching terminal payment sessions. The dashboard shows an unknown fee total if any forfeited payment lacks a verified fee. A hub settlement and a manual beneficiary payout are separate operations.

The organiser sees five recent Fiber calls by default. **Show all** expands the feed for this event, with the last sample for each hash, node, method and outcome. Calls are ordered newest first and highlighted on cancellation or settlement. Simulated calls show “sim”. Live latency measures one RPC, while the door refund timer includes the watcher and hub acknowledgement. The temporary log keeps about 2,048 calls across events and resets on restart. Only the organiser sees the feed. Door staff see cancellation latency on the scan result.

Hub liquidity estimates available inbound funds across ready channels for the event asset, subtracting pending incoming amounts. It refreshes every ten seconds independently of the watcher. An amber warning means the total falls short of the remaining seats at the advertised deposit. Passing this check cannot guarantee a route or reserve capacity. The local creation form also shows the estimate. Hosted mode requires an organiser link.

## Verification and operations

- Run `npm run browser:tour` and `npm run browser:disk` for the two offline paths. Rebuild the guided file with `npm run build:tour` after editing the tour or verifier.
- Expand **Checkpoint commitment** after verifying a signature. Check an independently obtained value for that event and sequence, or use `npm run verify -- snapshot.json --anchor <hex>`. No publication happens automatically. For a gap exceeding 256 sequences, compare consecutive signed downloads in order with the CLI. The browser retains its old checkpoint.

- Regenerate the [captioned pitch](DEMO_VIDEO.md) with `npm run record:pitch` on Linux with Chrome, Xvfb, `xvfb-run`, `xauth`, Liberation Sans, FFmpeg and FFprobe. The older camera rehearsal (`npm run record`) writes to `dist/`.
- `npm run check` checks TypeScript. `npm test` runs isolated engine, RPC and HTTP regressions.
- `npm run browser` uses installed Chrome, a simulated camera and a live 1 test CKB direct refund. Set SHOWUP_MOCK_FIBER=1 for an isolated browser run.
- `npm run e2e` updates [E2E.md](../E2E.md) with real HTTP, channel and ledger checks. **Bob spends 1 test CKB plus fees.** Keep other channel balances stable. Bottle must be the only common router. The default identity check uses the tested Bottle fingerprint. Set BOTTLE_PUBKEY to pin another verified Bottle identity.
- The watcher runs every 600 ms when idle. Run one process per database. Preserve the private data directory across restarts. SHOWUP_DATA defaults to `data`. Keep separate backups of the database and engine key. The engine refuses to replace a missing key.
- Default mode is localhost only and assumes trusted users. Use the [public service runbook](../deploy/README.md) for capped runs. Keep the [full event server](../DEPLOY.md) private. [Current status](../STATUS.md) describes coverage and limitations.

## Compare a checkpoint with a CKB transaction file

Run `npm run verify -- snapshot.json --ckb-tx-file tx.json` locally. Supply a decoded transaction, a `get_transaction` result with a decoded `transaction` field, or its JSON-RPC response. With multiple snapshots the CLI checks the chain and compares the last head. Set the signer pin independently as above.

An output must contain exactly `0x` followed by the 64 hex digits of the verified v3 commitment. The CLI prints the zero-based output index. A file can be fabricated. Confirm the transaction and its inclusion independently before relying on it. No node connection, wallet or signing material is used.

## Verify files in the full app

Open [Verify a ledger](https://showup-fiber.pages.dev/#verify) or choose it in the full disk build. Supply a trusted public key before selecting one or more v3 CKB or simulated v4 tUSD snapshots of the same event. Both versions display a checkpoint commitment. The current build and CLI also check recorded testnet v4 tUSD snapshots. This does not enable live tUSD deposits on Pages. The archived CKB anchors are v3, and the CLI requires v3 for `--anchor`, `--anchor-record`, `--ckb-tx` and `--ckb-tx-file`. Files stay in the browser. The verifier orders them by sequence, checks consecutive links and compares the last commitment with the bundled public mock record. A dash means a check was skipped. A single file gives no history comparison. Try **Load public mock example**, then **Try changing the deposit +1**. The explorer link is optional and leaves the app.

## Check any v3 commitment online

Run `npm run verify -- snapshot.json --ckb-tx <hash>` with a 0x-prefixed transaction hash. Optionally add `--ckb-rpc <url>` to use one trusted HTTP(S) endpoint. The CLI sends read-only lookups for the transaction and block headers. Snapshot bytes stay local. It checks CKB testnet genesis, committed status, exact output data and the block hash at that height, then reports the index, block and UTC time. This trusts RPC responses. Fee and lock checks apply only to the two archived transactions in `npm run verify:anchor`.

Both commands fail on inconsistent or malformed responses and on zero confirmations for any requested transaction. If one default endpoint is unavailable and the other confirms, expect a partial warning. An unavailable custom endpoint fails the check.
