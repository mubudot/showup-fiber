# ShowUp status · 2026-12-14

The [second improvement report](IMPROVE2.md) covers the sandbox, recording, minimum attendance, external payments and in-browser verification. The [first improvement report](docs/reviews/IMPROVE1.md) covers the local walkthrough, mobile flow, organiser tools, signed receipts and verification. The local fix pass covers both reviews' P0 and P1 findings. See [FIXES.md](docs/reviews/FIXES.md) for the evidence, corrected claims and remaining limits. The opted-in [hosted demo configuration](DEPLOY.md) was exercised locally. Nothing was deployed, pushed or posted.

## Verified

- TypeScript, build and 52 isolated tests passed. Regressions cover late payment, capacity races, immediate secret removal, settlement dispatch and margin, wallet retry, migration, ledger counts and privacy, scoped credentials, deadline handling, RPC verification and HTTP limits.
- Chrome at 390 px completed the six-screen flow. It read a rendered ticket from a simulated camera, observed a live refund and detected the duplicate without restarting the stream.
- [Live HTTP results](E2E.md) verify Alice’s direct return and Bob’s settlement via Bottle. Both tickets matched incoming and outgoing TLC expiry timestamps. The first routed attempt failed when Bottle was disconnected despite ChannelReady. Reconnecting the existing peer restored the route.
- Earlier 27-hour and 75-hour Bottle holds were cancelled immediately. They demonstrate route acceptance only.

## Natural expiry evidence

The [archived direct probe and recovery procedure](docs/FAILSAFE.md) end with a ChannelReady observation at 08:20:31 UTC on 2026-12-14. Alice had 498 of 499 CKB spendable, Received / Inflight, after engine exit at 05:00:34. The hold persisted past the 07:40:34 invoice deadline. There is no sample at the 11:40:34 TLC expiry. The terminal payment state, balance recovery and channel outcome remain unknown.

This snapshot does not establish the final outcome. Physical camera, custom browser wallet and offline-hub recovery remain untested. Quorum was tested with simulated payments. Fund payout remains manual.
