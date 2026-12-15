# ShowUp · Refundable RSVPs on Fiber

ShowUp lets a workshop host reserve seats with refundable deposits. A guest gets the full deposit back at check-in. If they miss the event, the host collects it for the named fund.

[Try ShowUp](https://showup-fiber.pages.dev/) · [Live testnet run](https://showup-fiber.duckdns.org) · [Watch the 2:40 walkthrough](https://youtu.be/jkd3JKXdEl0) · [Three-minute test](TESTING.md)

## How it uses Fiber

The hub creates a hold invoice with a payment hash and keeps the preimage private. A seat is reserved when Fiber reports **Received**. Checking in or withdrawing before start calls `cancel_invoice` to release the hold. At close, `settle_invoice` reveals the preimage for each eligible no-show. Missing the minimum attendance releases all holds.

We tested [direct and routed CKB](FIBER.md) and [direct tUSD on a testnet xUDT channel](docs/UDT_E2E.md). The [signed ledger](https://showup-fiber.pages.dev/#verify) lets you check receipts and changes between snapshots.

## Run locally

Use Node.js 24, npm and Chrome. In a POSIX shell at the project root, unset `SHOWUP_ORIGIN` and `SHOWUP_API_ORIGIN`. No wallet or node needed.

```sh
npm ci && npm run build
npm test && npm run build:disk
npm run verify -- docs/story/opening.json docs/story/anchored.json
npm run verify:anchor
npm run demo:mock
```

Open `dist/showup.html` in Chrome and follow **Go**. Verification works offline. The anchor check queries [two commitments](docs/release/SHIP1.md) using public CKB testnet RPCs. The two-minute simulation prints local links and exits.

**Local live mode needs your own testnet nodes.**

1. [Set up fnn 0.10.1](docs/OPERATIONS.md#run-locally) with faucet CKB. Connect Alice directly to the hub and Bob through Bottle, a routing node.
2. For optional tUSD, [configure the whitelist and direct channel](docs/UDT_E2E.md#repeat-with-your-own-testnet-nodes).

```sh
FIBER_HUB_URL=http://localhost:18227 npm start
```

Open http://localhost:4173. Set `PORT` if busy. [Fresh checkout results](docs/FRESH_CHECKOUT.md)

## Hosted live testnet run
On Pages, the **Live testnet run** button opens a panel connected to [the live service](https://showup-fiber.duckdns.org). Hold 1 test CKB from Alice. Check in for a refund or miss the event to settle after 15 seconds. The hub pays Alice back separately. After 120 seconds without a choice, the service starts cancelling the hold.

One run at a time. Each IPv4 /24 or IPv6 /64 gets 3 starts per hour and 6 per rolling 24 hours. After the backend upgrade, 200 starts or 20 settlement attempts block new runs until UTC midnight. Zero fees, 10 CKB reserve. Pending returns block runs.

## Mocked / simulated

- The default dashboard simulates CKB and tUSD payments, balances, fees, payouts and time jumps. Replay uses archived data. Live runs stay separate from the simulated ledger.
- Alice and Bob are operator-run payer nodes. There is no guest wallet integration. We tested withdrawal before start by RPC only. The withdrawal UI was tested in simulation.
- The browser check feeds a QR image to the camera. You can check in by alias. A physical camera was not tested.
- On testnet the operator pays the fund manually. ShowUp records the receipt. The CKB trial used a controlled wallet as the beneficiary.

## Known limitations
Testnet only. tUSD has no fiat value. Only direct tUSD deposits were tested. Staff can refuse a scan, the operator controls preimages and settlement, and guests risk the deposit plus fees. Signatures and anchors cannot prove attendance or beneficiary identity. [Trust model](THREAT_MODEL.md) · [Submission](docs/release/SUBMISSION.md)

## Availability
The hosted page predates the local UI fixes.
For judging through 15 January 2027, Pages offers the simulation and an optional live testnet run. Only the live panel needs our backend and nodes. Replay and [ledger verification](docs/OPERATIONS.md#verify-files-in-the-full-app) work offline after loading. Pages tUSD deposits are simulated.
