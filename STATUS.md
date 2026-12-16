# ShowUp status · 2026-12-16

## Verified

- [Round 27](FIXES27.md) · [Deployed to Pages on 16 December](docs/release/SHIP3.md) with Chinese typography, line breaks and localized workshop labels. The 1,006,988-byte build replaces the 951,156-byte release retained for rollback.
- [Round 26](FIXES26.md) · The [deployed demo](docs/release/SHIP3.md) offers an EN / 中文 switch in the simulation, live panel, verifier and replay. English remains the default. The offline tour also supports both languages.
- Pending backend upgrade · 200 live starts per UTC day across the site. The separate 20-settlement limit, network quotas and read limits are unchanged. [Upgrade and liquidity](FIXES25.md#daily-live-run-cap)
- [Pages](https://showup-fiber.pages.dev/) is deployed with the optional **Live testnet run** panel connected to [the public backend](https://showup-fiber.duckdns.org). The [production check](docs/release/SHIP3.md) matched all 951,156 bytes and seven release markers.
- The operator reported a paused check-in on backend `ba1aac3`. The local fix passed isolated restart tests with retained `RemoveAckConfirmed` records. Live recovery still needs verification after upgrade.
- The [live service](deploy/README.md) uses operator-run nodes, no guest wallet and operator-controlled settlement. The network quotas, delayed return recovery and audited offline resolution passed isolated tests. Pages tUSD deposits stay simulated.

- The operator confirmed real testnet runs on the deployed `e6afc77` backend. [Public E2E](tests/public-e2e.ts) refunded `0x1faee654…`, settled `0x793bb313…` and returned `0x23d02a14…`. Chrome refunded `0x565ab89b…`, settled `0x0b2f74b8…` and returned `0xbbe30709…`. These are payment hash prefixes.

- 15 December · [Direct tUSD on testnet](docs/UDT_E2E.md) passed on fnn 0.10.1. Check-in returned 5 tUSD and close settled another 5. The current player includes nine recorded payments in four runs. [Tester script](TESTING.md) · [Fresh checkout](docs/FRESH_CHECKOUT.md)

- The previous 940,571-byte [Pages release](https://showup-fiber.pages.dev/) matched the deployment manifest and all seven markers. [Browser and parity checks](docs/release/SHIP3.md) passed.
- TypeScript, both builds and all 166 isolated tests passed. Regressions cover late payment, capacity races, immediate secret removal, settlement dispatch and margin, wallet retry, migration, ledger counts and privacy, scoped credentials, deadline handling, RPC verification, HTTP limits and bilingual i18n parity/hardcoded-English/quota checks.
- [Testnet replay](https://showup-fiber.pages.dev/#replay) includes seven archived CKB payments across three runs. [Earlier release evidence](docs/release/SHIP1.md) covers the original deployment, scan and replay checks.
- Chrome ran both offline files at 390 and 1280 px with zero subrequests. Each demonstrated simulated payments with real signature verification.
- Chrome at 390 px completed the simulated mobile flow, including QR enlargement, a scan and duplicate, shared and external payer receipts, revocation, minimum-seat cancellation and signer pinning. The [live browser refund](docs/LIVE.md) used a simulated camera and real testnet nodes. The [same event](docs/STORY.md) also exercised a live direct no-show, external hub payout to Alice as the fund and manual recording.
- [Live HTTP results](E2E.md) verify Alice’s direct return and Bob’s settlement via Bottle. Both tickets matched incoming and outgoing TLC expiry timestamps. The first routed attempt failed when Bottle was disconnected despite ChannelReady. Reconnecting the existing peer restored the route.
- An operator anchored sequence 2 for the [private direct run](docs/release/SHIP1.md#b--ckb-testnet-anchor) and the separate [public mock](docs/story/anchored.json) in CKB testnet blocks 23,384,279 and 23,384,827. `npm run verify:anchor` checks the public signature chain locally and both commitments, fees and output locks online.
- The full simulation has a five-step guide to ledger verification. Closed dashboards offer a [printable report](docs/screenshots/report.png) with a signed download. Marked door-link rejections list known queued aliases. Proxy failures retain scans.
- Earlier 27-hour and 75-hour Bottle holds were cancelled immediately. They demonstrate route acceptance only.

## Natural expiry evidence

The [direct probe](docs/FAILSAFE.md) survived the invoice deadline, then failed with ExpiryTooSoon at 09:00:17 UTC before the 11:40:34 TLC expiry. At 09:25:36 Alice had all 499 CKB back. Both channel ends were ready and the hub invoice still read Received.

The [live CLI quorum run](docs/QUORUM_E2E.md) restored both direct and routed balances. Physical camera, custom browser wallet and offline-hub recovery remain untested. Fund payout remains manual. Public runs allow only a fixed deposit and a choice of outcome. Routed tUSD and a tUSD fund payout remain untested.

## Walkthroughs

- [Narrated demo](https://youtu.be/jkd3JKXdEl0) · 2:40, unlisted on YouTube · [Offline 720p MP4](docs/showup-narrated-720p.mp4)
- Added [13 CKBoost answers](docs/release/SUBMISSION.md) in short and long versions and a [2:40 demo script](docs/DEMO_VIDEO.md). Replay covers all seven archived Fiber payment hashes from the CKB runs. Both walkthroughs passed offline in Chrome.
- The mock story reproduces both public checkpoints. [SHIP1](docs/release/SHIP1.md) records the Pages releases and separate testnet anchors. Guest presence receipts remain a roadmap item.
