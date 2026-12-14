# ShowUp

A free RSVP records interest in a workshop or meetup. A confirmed Fiber deposit gets you a seat. At the door, a scan cancels the hold and frees the original channel balance. No second payment is needed.

**Testnet only.** A no-show can lose the deposit plus routing fees. Staff can refuse a scan. The hub receives forfeits and pays the named fund manually. The engine operator controls the preimages. Read [the trust model](THREAT_MODEL.md) before locking funds.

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
| Demo wallet | Shared custodial test CKB. Alice pays directly and Bob routes through Bottle. A failed attempt can be retried once the payer reports Failed or no session and the hub still shows Open. |
| Fiber node | Copy the invoice, scan it with a compatible wallet or run the ticket's fnn-cli command on your funded node. Use the correct RPC URL. |
| Browser (experimental) | Requires a custom injected `window.fiber.sendPayment` adapter. No wallet is bundled. |
| Public ledger | `GET /api/events/{id}/ledger` lists hashes in hash order, status and a check-in flag. It omits names and arrival times. Live changes can still reveal timing. |

The **Verify yourself** command queries the sending node. A released payment normally appears as Failed. Check the spendable balance too. Shared-wallet users need the operator to run this command. A public ledger entry is an assertion by the operator.

## What happens if the engine stops?

Unsettled holds whose preimages were never sent can unwind through Fiber timeout handling. The invoice deadline is a settlement policy boundary. A Received payment has a separate channel expiry. The ticket shows observed incoming and demo payer TLC expiries when available. External payers should check their own outgoing channel. Offline recovery may require a force-close, fees and additional time.

Invoice expiry in seconds and the minimum final delta in milliseconds cover event end plus two hours, with a 160-minute floor. The delta starts at payment. Fiber adds privacy padding and forwarding time. ShowUp reserves two days below the 14-day protocol ceiling and limits demo sends to the requested delta plus 4 hours direct or 8 hours via Bottle. Other routes may need more time. The watcher stops new settlements at least 15 minutes before the invoice deadline.

The workspace's `spike/failsafe.mjs` runs a minimum-delta direct hold, exits the isolated engine and records UTC observations in `spike/FAILSAFE.md`. The run started on 2026-12-14. Consult the live report for the outcome. The earlier 27-hour and 75-hour Bottle probes tested acceptance followed by immediate cancellation.

## Verification and operations

- `npm run check` checks TypeScript. `npm test` runs isolated engine, RPC and HTTP regressions.
- `npm run browser` uses installed Chrome, a simulated camera and a live 1 test CKB direct refund.
- `npm run e2e` updates [E2E.md](E2E.md) with real HTTP, channel and ledger checks. **Bob spends 1 test CKB plus fees.** Keep other channel balances stable. Bottle must be the only common router. Set BOTTLE_PUBKEY to check its identity.
- The watcher runs every 600 ms when idle. Run one process per database. Preserve the private data directory across restarts. SHOWUP_DATA defaults to `data`. Keep separate backups of the database and engine key. The engine refuses to replace a missing key.
- Default mode is localhost only and assumes trusted users. See [the capped demo guide](DEPLOY.md) before considering a hosted instance. [Review findings](FIXES.md) and [current status](STATUS.md) describe coverage and limitations.
