# ShowUp stopped · direct testnet expiry probe

This is the canonical archive for one direct fnn testnet hold. The original observer polled every five seconds during observation windows. It never cancelled or settled. The 160 min final delta plus the minimum 240 min privacy reserve gives a direct sender limit of 400 min.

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
- 2026-12-14T06:08:41.024Z · Received · Inflight · Committed · 498 CKB spendable · 1 offered · 1 incoming
- 2026-12-14T06:23:43.054Z · Received · Inflight · Committed · 498 CKB spendable · 1 offered · 1 incoming
- 2026-12-14T06:38:45.104Z · Received · Inflight · Committed · 498 CKB spendable · 1 offered · 1 incoming
- 2026-12-14T06:53:47.009Z · Received · Inflight · Committed · 498 CKB spendable · 1 offered · 1 incoming
- 2026-12-14T07:08:48.904Z · Received · Inflight · Committed · 498 CKB spendable · 1 offered · 1 incoming
- 2026-12-14T07:23:50.797Z · Received · Inflight · Committed · 498 CKB spendable · 1 offered · 1 incoming
- 2026-12-14T07:38:52.645Z · Received · Inflight · Committed · 498 CKB spendable · 1 offered · 1 incoming
- 2026-12-14T07:40:37.855Z · Invoice deadline passed · Received · Inflight · Committed · 498 CKB spendable · 1 offered · 1 incoming
- 2026-12-14T07:53:54.515Z · Received · Inflight · Committed · 498 CKB spendable · 1 offered · 1 incoming
- 2026-12-14T08:08:56.353Z · Received · Inflight · Committed · 498 CKB spendable · 1 offered · 1 incoming
- 2026-12-14T08:20:22.809Z · Received · Inflight · Committed · 497 CKB spendable · 2 offered · 2 incoming
- 2026-12-14T08:20:27.831Z · Received · Inflight · Committed · 498 CKB spendable · 1 offered · 1 incoming

The brief second offer at 08:20:22 UTC was the browser regression on a separate payment hash. That scan cancelled its own hold. By 08:20:27 the aggregate spendable balance had returned to its pre-test 498 CKB. An independent read-only check at 08:20:31.700 UTC found the original hash still Received / Inflight with its outgoing TLC Committed, 498 CKB spendable and 1 CKB offered on the ready direct channel.

- 2026-12-14T08:43:36.842Z · Read-only Alice check · Inflight · ChannelReady · matching outbound Committed · 498 CKB spendable · 1 offered
- 2026-12-14T08:43:36.857Z · Read-only hub check · Received · ChannelReady · matching inbound Committed · 1 CKB incoming

## Archive outcome and recovery

**No post-expiry observation as of 08:43:36 UTC on 2026-12-14.** The direct channel was still ChannelReady. The outgoing TLC remained committed. The invoice deadline passed at about 07:40:34 UTC. The sample at 07:40:37 still showed Received / Inflight. This archive ends before the 11:40:34 channel expiry. We did not observe a terminal payer status, a return to 499 CKB for this hash, a recovery time or whether the channel survived expiry. The earlier manual cancellation is a separate payment. No routed or offline-peer timeout was tested.

For an interrupted event, preserve the payment hash, before/after balances and UTC timestamps. Keep both nodes online if possible.

1. On the sending node run `fnn-cli payment get_payment --payment-hash <hash>`. Inspect `list_channels` for the outgoing hash, channel state and expiry. Ask the hub operator to check `get_invoice` and the incoming TLC by the same hash. Use private RPC endpoints. The invoice deadline alone does not release a hold.
2. The operator should restart one watcher with the original current database, journal and matching engine key. Check its clock and connectivity first. Normal close rules still apply. Committed refunds retry cancellation. A dispatched or ambiguous settlement must only be observed. Never reset the dispatch flag, replay a payment, restore a stale database over current state or send a preimage manually.
3. For this disposable probe the database was removed. Continue read-only checks through the outgoing expiry. Without trustworthy dispatch history, do not attempt a replacement settlement or cancellation. If the peer is offline, the channel leaves ChannelReady or the hold persists past expiry, preserve logs and escalate to the node operator for channel recovery. On-chain resolution can take longer and incur fees.
4. Confirm Failed, absence of the active TLC on both ends and restored spendable balance (local less offered, accounting for other activity). Success indicates settlement. Treat missing data or inconsistent balances as unresolved.
