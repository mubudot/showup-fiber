# ShowUp · three-node testnet run

2026-12-14T05:06:36.631Z · fnn v0.10.1 · 1 test CKB each

| Route | Ledger | Hub / payer | Pay → lock (ms) | Action → ledger (ms) | Action → payer balance (ms) | Spendable CKB before → held → after |
| --- | --- | --- | ---: | ---: | ---: | --- |
| Alice direct | Refunded | Cancelled / Failed | 642 | 109 | 121 | 498 → 497 → 498 |
| Bob via Bottle | Forfeited | Paid / Success | 1777 | 625 | 1043 | 497.998 → 496.997 → 496.997 |

Measured via HTTP with 100 ms sampling and the app watcher. Durations are observation bounds. The actions were a QR token check-in and event close after the scheduled end. No synthetic payment responses.

Both channel ends showed the corresponding hash and matched the private ticket’s TLC expiries. Other stable holds are excluded by measuring balance changes. Alice regained her original spendable balance. Bob paid the deposit and routing fee. The hub gained exactly 1 CKB on Bob’s route.

- Forfeited · 0x713460f80bedfd25e9ce4f17bac3b335492117c5b9a2950d61dde0965cb2d739
- Refunded · 0xb5b2e54b3ac6f07b4c16115fd1697a8edd0285d9cd8e3e8b0fc87235eaaa0a89

Alice's starting balance excludes the 1 CKB natural timeout probe. Its separate engine exited at 05:00:34 UTC. See the workspace's `spike/FAILSAFE.md` for the independent timeline and live outcome.
