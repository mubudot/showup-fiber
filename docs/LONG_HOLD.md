# Bottle long-hold probe

2026-12-14T03:29:27+00:00 · fnn v0.10.1 · testnet

Bob → Bottle → hub, one 1 CKB hold at a time. Each duration covers the window, a one-hour event and two hours of grace. The sender supplied only the invoice, leaving tlc_expiry_limit at its default.

| Hours | expiry (s) | final_expiry_delta (ms) | Observed | Payment hash |
| ---: | ---: | ---: | --- | --- |
| 27 | 97200 | 97200000 | Accepted in 6.5 ms · Received by 822.46 ms · Cancelled, payer Failed and balance restored by 818.19 ms · no tlc_expiry_limit error | 0x8f102bc322032951a8be854238d6ff58f48adfe0d5ca27ab685dc5184549dc95 |
| 75 | 270000 | 270000000 | Accepted in 6.59 ms · Received by 823.68 ms · Cancelled, payer Failed and balance restored by 819.84 ms · no tlc_expiry_limit error | 0x077a97572ad81f376dc0cf191ba5497b6044d10411249da1538f264b78c7c044 |

The same payment hash was checked on both Bottle legs for each Received hold. Times include polling every 200 ms. Cancellation began immediately after verification. This tests route acceptance only. It does not measure multi-day liveness or timeout recovery.
