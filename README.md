# ShowUp · Refundable RSVPs on Fiber

ShowUp lets a workshop host reserve seats with refundable deposits. A guest gets the full deposit back at check-in. If they miss the event, the host collects it for the named fund.

[Try the hosted simulation](https://showup-fiber.pages.dev/) · [Watch the 2:40 walkthrough](https://youtu.be/jkd3JKXdEl0) · [Three-minute test](TESTING.md)

## How it uses Fiber

The hub creates a hold invoice with a payment hash and keeps the preimage private. A seat is reserved when Fiber reports **Received**. Checking in or withdrawing before start calls `cancel_invoice` to release the hold. At close, `settle_invoice` reveals the preimage for each eligible no-show. Missing the minimum attendance releases all holds.

We tested [direct and routed CKB](FIBER.md) and [direct tUSD on a testnet xUDT channel](docs/UDT_E2E.md). The [signed ledger](https://showup-fiber.pages.dev/#verify) lets you check receipts and changes between snapshots.

## Run locally

Use Node.js 24, npm and Chrome. From the project root in a POSIX shell, leave `SHOWUP_ORIGIN` unset. No wallet or Fiber node is needed.

```sh
npm ci && npm run build
npm test && npm run build:disk
npm run verify -- docs/story/opening.json docs/story/anchored.json
npm run verify:anchor
npm run demo:mock
```

Open `dist/showup.html` in Chrome and follow **Go**. The first verifier works offline. The second checks [two commitments](docs/release/SHIP1.md) using public CKB testnet RPCs. The final command starts a two-minute simulation, prints local links and exits.

**Live mode needs your own testnet nodes.**

1. [Set up fnn 0.10.1](docs/OPERATIONS.md#run-locally) with faucet CKB. Connect Alice directly to the hub and Bob through Bottle, a routing node.
2. For optional tUSD, [configure the whitelist and direct channel](docs/UDT_E2E.md#repeat-with-your-own-testnet-nodes).

```sh
FIBER_HUB_URL=http://localhost:18227 npm start
```

Open http://localhost:4173. Set `PORT` if busy. [Fresh checkout results](docs/FRESH_CHECKOUT.md)

## Hosted live testnet run
The separate [live service](deploy/README.md) passed API and Chrome runs on `e6afc77`. Alice holds 1 test CKB. Check in for a refund or miss the event to settle after 15 seconds. The hub pays Alice back separately. Unattended holds time out at two minutes.

This build allows one run at a time, 3 per hour and 6 per rolling 24 hours per network (IPv4 /24 or IPv6 /64). UTC daily caps are 40 runs and 20 CKB in settlement attempts. Alice keeps 10 CKB in reserve. Fees are capped at zero. Unconfirmed returns block new runs.

## Mocked / simulated

- The default hosted and disk demos simulate all payments, balances, fees, payouts and time jumps for CKB and tUSD. Replay shows archived observations. The public example contains signed simulated receipts.
- Alice and Bob are operator-run payer nodes. There is no guest wallet integration. We tested withdrawal before start by RPC only. The withdrawal UI was tested in simulation.
- The browser check feeds a QR image to the camera. You can check in by alias. A physical camera was not tested.
- On testnet the operator pays the fund manually. ShowUp records the receipt. The CKB trial used a controlled wallet as the beneficiary.

## Known limitations
Testnet only. tUSD has no fiat value. Only direct tUSD deposits were tested. Staff can refuse a scan, the operator controls preimages, and guests risk the deposit plus fees. Signatures and anchors cannot prove attendance or beneficiary identity. [Trust model](THREAT_MODEL.md) · [Submission](docs/release/SUBMISSION.md)

## Availability
For judging through 15 January 2027, the static simulation, replay and [ledger verification](docs/OPERATIONS.md#verify-files-in-the-full-app) work without our nodes. Pages has three CKB replays and a simulated tUSD demo. The local build adds a real direct tUSD replay. The optional live run needs the backend and connected testnet nodes.
