# ShowUp stopped · direct testnet expiry probe

Archived testnet observation. UTC samples, polling every 5 seconds. The observer never cancels or settles. Both fnn nodes stay online. The 160 min final delta plus the minimum 240 min privacy reserve gives a direct sender limit of 400 min.

- 2026-12-14T05:00:34.241Z · fnn 0.10.1 · Alice spendable 499 CKB · no outstanding offers
- 2026-12-14T05:00:34.639Z · Hash-only invoice 0x3afa755c0d9c1b94680f797bdd1a21c34b2e8f7adf065df05ec8a4e5018ebc44 · 1 test CKB · final delta 9600000 ms · invoice deadline ≈ 2026-12-14T07:40:34.625Z
- 2026-12-14T05:00:34.777Z · Received / Locked · both legs match · Alice spendable 498 CKB · actual incoming TLC expiry 2026-12-14T11:40:34.650Z
- 2026-12-14T05:00:34.795Z · Engine process exited. Only read-only RPC observations follow.
- 2026-12-14T05:00:34.824Z · Received · Inflight · 498 CKB spendable · 1 offered · 1 incoming

The preliminary run at 05:00:09 UTC used the default sender limit. For the same minimum invoice delta its incoming TLC expired at 2026-12-20T23:40:09.256Z. That trial was manually cancelled and Alice was back at 499 CKB by 05:00:26 UTC. Only the capped run above counts toward the natural expiry test. Further samples follow below.

- 2026-12-14T05:05:30.973Z · Received · Inflight · 497 CKB spendable · 2 offered · 2 incoming
- 2026-12-14T05:05:51.057Z · Received · Inflight · 498 CKB spendable · 1 offered · 1 incoming

From 05:05 to 05:07 UTC, separate HTTP checks briefly held one additional CKB on the same channel. The samples report aggregate channel balances. The monitored hash stayed Received / Inflight and the extra offers were cancelled independently.

- 2026-12-14T05:08:32.860Z · Read-only observer resumed on the original payment hash.
- 2026-12-14T05:08:32.876Z · Received · Inflight · Committed · 498 CKB spendable · 1 offered · 1 incoming
- 2026-12-14T05:23:35.061Z · Received · Inflight · Committed · 498 CKB spendable · 1 offered · 1 incoming
- 2026-12-14T05:38:37.047Z · Received · Inflight · Committed · 498 CKB spendable · 1 offered · 1 incoming
- 2026-12-14T05:53:38.974Z · Received · Inflight · Committed · 498 CKB spendable · 1 offered · 1 incoming
