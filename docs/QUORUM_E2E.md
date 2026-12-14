# Missed minimum · live Fiber testnet

On 2026-12-14 at 09:26 UTC, the local engine at `92aec00` issued two 1 CKB holds for a minimum of three. Preflight checked the ready, connected CKB channels and the Bottle fingerprint. For each invoice we ran the ticket’s generated `fnn-cli payment send_payment` arguments with only the local payer endpoint added via `--url`. The final delta was 9,600,000 ms. Direct and routed limits were 24,000,000 and 38,400,000 ms respectively. The engine adapter allowed only invoice creation, observation and cancellation. No simulated clock, browser or settlement.

| fnn 0.10.1 route | Spendable CKB before → held → after | Hub cancel RPC | Final hub / payer | Fee |
| --- | --- | --- | --- | --- |
| Alice direct | 499 → 498 → 499 | 2 ms | Cancelled / Failed | 0 |
| Bob via Bottle | 496.997 → 495.996 → 496.997 | 2 ms | Cancelled / Failed | 0 |

- Direct hash `0x6719f5ff193074c88d313cb68ab27e5ed83d4c9ee3aabf091656b653ce79ba80`
- Routed hash `0x8924599e836772d99252355c085eaa09ab3b3713232b96e5ef82e6334c37be6f`

Both hashes matched Committed outbound and inbound TLCs at 09:26:16, with Inflight / Received. Start was 09:26:45.322. The sweep counted two locks and closed at 09:26:45.329. Both activity rows reported Cancelled. At 09:26:46.591 the signed v2 snapshot verified with two unchecked Refunded rows.

Hub confirmation can precede release. Alice was back at 499 by 09:26:46.571. Bob was still Inflight at 09:26:46.585 despite the hub’s RemoveAckConfirmed. His payer session last updated at 09:26:47.393. At 09:26:53.493 his spendable balance was restored. Both payers showed ChannelReady, RemoveAckConfirmed and zero final fee. Net debit was zero for each.
