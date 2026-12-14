# ShowUp status · 2026-12-14

The [third improvement report](docs/reviews/IMPROVE3.md) covers Fiber activity, liquidity, guest receipts, door rotation and signed v2 ledgers. The [second improvement report](IMPROVE2.md) covers the sandbox, recording, minimum attendance, external payments and in-browser verification. The [first improvement report](docs/reviews/IMPROVE1.md) covers the local walkthrough, mobile flow, organiser tools, signed receipts and verification. The local fix pass covers both reviews' P0 and P1 findings. See [FIXES.md](docs/reviews/FIXES.md) for the evidence, corrected claims and remaining limits. The opted-in [hosted demo configuration](DEPLOY.md) was exercised locally. Nothing was deployed, pushed or posted.

## Verified

- TypeScript, build and 60 isolated tests passed. Regressions cover late payment, capacity races, immediate secret removal, settlement dispatch and margin, wallet retry, migration, ledger counts and privacy, scoped credentials, deadline handling, RPC verification and HTTP limits.
- Chrome at 390 px completed the simulated mobile flow, including QR enlargement, a scan and duplicate, shared and external payer receipts, revocation, minimum-seat cancellation and signer pinning. The earlier live browser refund used a different payment from the expiry probe.
- [Live HTTP results](E2E.md) verify Alice’s direct return and Bob’s settlement via Bottle. Both tickets matched incoming and outgoing TLC expiry timestamps. The first routed attempt failed when Bottle was disconnected despite ChannelReady. Reconnecting the existing peer restored the route.
- Earlier 27-hour and 75-hour Bottle holds were cancelled immediately. They demonstrate route acceptance only.

## Natural expiry evidence

The [direct probe](docs/FAILSAFE.md) survived the invoice deadline, then failed with ExpiryTooSoon at 09:00:17 UTC before the 11:40:34 TLC expiry. At 09:25:36 Alice had all 499 CKB back. Both channel ends were ready and the hub invoice still read Received.

The [live CLI quorum run](docs/QUORUM_E2E.md) restored both direct and routed balances. Physical camera, custom browser wallet and offline-hub recovery remain untested. Fund payout remains manual.
