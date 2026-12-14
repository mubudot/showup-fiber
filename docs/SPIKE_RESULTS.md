# Fiber hold invoices · CKB testnet · 2026-12-14

**Passed directly and through Bottle.** Bottle and Bracer both accepted v0.10.1 channels and reached `ChannelReady`. Bracer was tested for channel opening only. Three fnn v0.10.1 Linux x86_64 portable nodes (d9b6bbd, archive SHA-256 verified). Faucet claims 709646–48 committed for 10,000 test CKB each. The faucet rejected 2,000 with HTTP 422.

## Results per 1 CKB invoice

| Payer → seller | Action | Send → Received (ms) | Action → payer status (ms) | Action → balance observed (ms) | Spendable CKB before → held → after |
|---|---|---:|---:|---:|---|
| Alice direct | cancel | 109.07 | 58 | 103.61 | 500 → 499 → 500 |
| Alice direct | settle | 109.20 | 5 | 104.46 | 500 → 499 → 499 |
| Bob via Bottle | cancel | 3662.27 | 875 | 3659.93 | 500 → 498.999 → 500 |
| Bob via Bottle | settle | 3660.79 | 1002 | 3659.27 | 500 → 498.999 → 498.999 |

Payer status uses `get_payment.last_updated_at` minus action start on the same host. Received and balance times are **upper bounds** including polling (100 ms direct, 650 ms then 3 s routed). [Measurements](measurements.json) include hashes and balances as [local, offered, received] in shannons.

- Cancellation gave seller `Cancelled` and payer `Failed / InvoiceCancelled`. Spendable = `local_balance - offered_tlc_balance`. Local stayed at 500 during the hold. Offered returned to zero. Final `RemoveAckConfirmed` rows can remain in `pending_tlcs`.
- Settlement gave `Paid / Success`, matching preimage and +1 CKB to seller on each route. Both public legs carried the same hash. Bottle charged 0.001 CKB on settlement and zero on cancellation.

Archived results from the initial protocol probe. For corrected timeout behaviour see [the expiry probe](FAILSAFE.md).
