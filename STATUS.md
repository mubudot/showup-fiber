# ShowUp status · 2026-12-14

## Verified

- TypeScript, both builds and all 90 isolated tests passed. See [release checks](SHIP1.md). Regressions cover late payment, capacity races, immediate secret removal, settlement dispatch and margin, wallet retry, migration, ledger counts and privacy, scoped credentials, deadline handling, RPC verification and HTTP limits.
- [Testnet replay](https://showup-fiber.pages.dev/#replay) presents seven archived payments across three runs in the full demo. [Release evidence](SHIP1.md) covers the static deployment, scan and replay checks.
- Chrome ran both offline files at 390 and 1280 px with zero subrequests. Each demonstrated simulated payments with real signature verification.
- Chrome at 390 px completed the simulated mobile flow, including QR enlargement, a scan and duplicate, shared and external payer receipts, revocation, minimum-seat cancellation and signer pinning. The [live browser refund](docs/LIVE.md) used a simulated camera and real testnet nodes. The [same event](docs/STORY.md) also exercised a live direct no-show, external hub payout to Alice as the fund and manual recording.
- [Live HTTP results](E2E.md) verify Alice’s direct return and Bob’s settlement via Bottle. Both tickets matched incoming and outgoing TLC expiry timestamps. The first routed attempt failed when Bottle was disconnected despite ChannelReady. Reconnecting the existing peer restored the route.
- An operator anchored sequence 2 for the [private direct run](SHIP1.md#b--ckb-testnet-anchor) and the separate [public mock](docs/story/anchored.json) in CKB testnet blocks 23,384,279 and 23,384,827. `npm run verify:anchor` checks both outputs and the public signature chain.
- The full simulation has a five-step guide to ledger verification. Closed dashboards offer a [printable report](docs/screenshots/report.png) with a signed download. Marked door-link rejections list known queued aliases. Proxy failures retain scans.
- Earlier 27-hour and 75-hour Bottle holds were cancelled immediately. They demonstrate route acceptance only.

## Natural expiry evidence

The [direct probe](docs/FAILSAFE.md) survived the invoice deadline, then failed with ExpiryTooSoon at 09:00:17 UTC before the 11:40:34 TLC expiry. At 09:25:36 Alice had all 499 CKB back. Both channel ends were ready and the hub invoice still read Received.

The [live CLI quorum run](docs/QUORUM_E2E.md) restored both direct and routed balances. Physical camera, custom browser wallet and offline-hub recovery remain untested. Fund payout remains manual. The [hosted demo](https://showup-fiber.pages.dev/) runs the simulation only. No UDT support, hosted testnet service or outbound hub payment endpoint.

## Walkthroughs

- Added [13 CKBoost answers](SUBMISSION.md) in short and long versions and a [2:40 demo script](docs/DEMO_VIDEO.md). The replay covers all seven archived Fiber payment hashes. Both walkthroughs passed offline in Chrome.
- The mock story reproduces both public checkpoints. [SHIP1](SHIP1.md) records the Pages releases and separate testnet anchors. UDT deposits and guest presence receipts remain roadmap items.
