# ShowUp · Refundable RSVPs on Fiber

ShowUp lets a workshop host reserve seats with refundable deposits. A guest gets the full deposit back at check-in. If they miss the event, the host collects it for the named fund.

[Try the hosted simulation](https://showup-fiber.pages.dev/) · [Watch the 2:40 walkthrough](https://youtu.be/jkd3JKXdEl0) · [Three-minute test](TESTING.md)

## How it uses Fiber

The hub creates a hold invoice with a payment hash and keeps the preimage private. A seat is reserved when Fiber reports **Received**. Checking in or withdrawing before start calls `cancel_invoice` to release the hold. At close, `settle_invoice` reveals the preimage for each eligible no-show. Missing the minimum attendance releases all holds.

We tested [direct and routed CKB](FIBER.md) and [direct tUSD on a testnet xUDT channel](docs/UDT_E2E.md). The [signed ledger](https://showup-fiber.pages.dev/#verify) lets you check receipts and changes between snapshots.

## Run locally

Use Node.js 24, npm and Chrome. From the project root in a POSIX shell, leave `SHOWUP_ORIGIN` unset. No wallet or Fiber node is needed.

```sh
npm ci
npm run build
npm test
npm run build:disk
npm run verify -- docs/story/opening.json docs/story/anchored.json
npm run verify:anchor
npm run demo:mock
```

Open `dist/showup.html` in Chrome and follow **Go**. The first verifier works offline. The second checks [two commitments](docs/release/SHIP1.md) using public CKB testnet RPCs. The final command starts a two-minute simulation, prints local links and exits.

**Live mode needs your own testnet nodes.** Fund fnn 0.10.1 nodes with faucet CKB. Connect Alice directly to the hub and Bob through Bottle. For tUSD, follow the [whitelist and channel setup](docs/UDT_E2E.md#repeat-with-your-own-testnet-nodes). Example local configuration with the simulator off and default payer ports, after [node setup](docs/OPERATIONS.md#run-locally) — `FIBER_HUB_URL=http://localhost:18227 npm start`. Open http://localhost:4173. If the port is busy, set `PORT` to a free port and open that port instead. [Fresh checkout results](docs/FRESH_CHECKOUT.md)

## Mocked / simulated

- Hosted and disk demos simulate all payments, balances, fees, payouts and time jumps for CKB and tUSD. Replay shows archived observations. The public example contains signed simulated receipts.
- The browser check feeds a QR image to the camera. You can check in by alias. A physical camera was not tested.
- On testnet the operator pays the fund manually. ShowUp records the receipt. The CKB trial used a controlled wallet as the beneficiary.

## Known limitations

Testnet only. tUSD has no fiat value. Only direct tUSD deposits were tested. Staff can refuse a scan, the operator controls preimages, and guests risk the deposit plus fees. Signatures and anchors cannot prove attendance or beneficiary identity. [Trust model](THREAT_MODEL.md) · [Submission](docs/release/SUBMISSION.md)

## Availability

Through 15 January 2027, judges need only the static Pages file. It runs locally after loading, including replay and [ledger verification](docs/OPERATIONS.md#verify-files-in-the-full-app). The hosted release has three CKB replays. The local build adds the tUSD replay. Neither needs our nodes.
