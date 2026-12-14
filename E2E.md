# ShowUp · three-node testnet run

2026-12-14T03:29:09.662Z · fnn v0.10.1 · 1 test CKB each

| Route | Ledger | Hub / payer | Pay → lock (ms) | Action → ledger (ms) | Action → payer balance (ms) | Spendable CKB before → held → after |
| --- | --- | --- | ---: | ---: | ---: | --- |
| Alice direct | Refunded | Cancelled / Failed | 644 | 110 | 119 | 499 → 498 → 499 |
| Bob via Bottle | Forfeited | Paid / Success | 1155 | 626 | 741 | 498.999 → 497.998 → 497.998 |

Measured via HTTP with 100 ms sampling and the app watcher. Durations are observation bounds. The actions were a QR token check-in and event close after the scheduled end. No synthetic payment responses.

Both channel ends showed the corresponding hash during each hold. Alice regained her original spendable balance. Bob paid the deposit and routing fee. The hub gained exactly 1 CKB on Bob’s route.

- Refunded · 0xcb5b376480961abbae233727bad887e620a98e11d4e06e435619bfb09748711d
- Forfeited · 0x3ab059f9c39a55454d492adddfe66810c7480ec6d04714f6def122c9b548cee7
