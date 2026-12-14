# ShowUp status · 2026-12-14

The [improvement report](IMPROVE1.md) covers the local walkthrough, mobile flow, organiser tools, signed receipts and verification. The local fix pass covers both reviews' P0 and P1 findings. See [FIXES.md](FIXES.md) for the evidence, corrected claims and remaining limits. The opted-in [hosted demo configuration](DEPLOY.md) was exercised locally. Nothing was deployed, pushed or posted.

## Verified

- TypeScript, build and 38 isolated tests passed. Regressions cover late payment, capacity races, immediate secret removal, settlement dispatch and margin, wallet retry, migration, ledger counts and privacy, scoped credentials, deadline handling, RPC verification and HTTP limits.
- Chrome at 390 px completed the six-screen flow. It read a rendered ticket from a simulated camera, observed a live refund and detected the duplicate without restarting the stream.
- [Live HTTP results](E2E.md) verify Alice’s direct return and Bob’s settlement via Bottle. Both tickets matched incoming and outgoing TLC expiry timestamps. The first routed attempt failed when Bottle was disconnected despite ChannelReady. Reconnecting the existing peer restored the route.
- Earlier 27-hour and 75-hour Bottle holds were cancelled immediately. They demonstrate route acceptance only.

## Natural expiry observation in progress

At 05:00:34 UTC, a separate ShowUp process issued a minimum-delta 1 test CKB invoice and observed Alice’s direct payment. The engine exited. Both fnn nodes stayed online. The read-only observer records the original hash and Alice’s balance in [the expiry probe](docs/FAILSAFE.md). The invoice deadline is about 07:40 UTC. The actual TLC expires at 11:40 UTC after the minimum privacy padding. The last observed state during this pass was Received / Inflight, with 498 of the original 499 CKB spendable. No natural refund is claimed yet.

This snapshot does not establish the final outcome. Physical camera, custom browser wallet and offline-hub recovery remain untested. Quorum is deferred.
