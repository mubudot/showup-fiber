# One event from RSVP to payout · live Fiber testnet

On 2026-12-14, 10:15–10:18 UTC, Chrome drove the local ShowUp UI at `783c500` against fnn 0.10.1. It created a one-minute event, registered two aliases, requested and paid two hold invoices, checked in the first guest, waited for the scheduled end and closed the event. **The camera input was simulated. The invoices, channel traffic, close, payout and verification were live.** The test harness capped sends at zero fee.

Both tickets used the same direct Alice wallet in sequence. Alice also stood in for the workshop fund with a separate signed invoice. This tested a round trip between controlled nodes. The [earlier Bottle forfeit](../E2E.md) was a different event.

| Step | Observed RPC duration | Alice spendable / hub local on this channel (CKB) | Payer fee |
| --- | --- | --- | --- |
| Before | Idle direct channel | 499 / 51 | — |
| [First lock](screenshots/live-nodes.png) | Issue 10 ms, send 10 ms | 498 / 51 | — |
| [Door check-in](screenshots/live-door.png) | Cancel 3 ms, hub confirmed in 11 ms | [499 / 51](screenshots/live-receipt.png) | 0 |
| Second lock | Issue 5 ms, send 8 ms | 498 / 51 | — |
| No-show at close | Settle 4 ms, Paid observed 115 ms after dispatch | 498 / 52 | 0 |
| [Manual payout recorded](screenshots/live-story.png) | Hub send returned Created in 7 ms, then Success | 499 / 51 | 0 |

Each hold was 100,000,000 shannons. The hub gained that amount and paid it back in full. Both direct channel balances matched the opening values to the shannon, with zero offered on Alice and zero incoming on the hub. RPC durations measure calls, not finality.

## Payment hashes and observations (UTC)

- **Door** `0xae8d0d8e0d695c9e06b886ebb85003b077defd0ea4f8859194241ebc1ab596db` locked at 10:15:41.732. The hub reported Cancelled at 10:15:46.024 and the payer reported Failed at 10:15:46.559. [Three stills from this leg](live.webm).
- **No-show** `0xdf1f86ab24202d3a26899e752f71fbe532a84df92892fe20884e3488a48ef97d` locked at 10:15:54.582. Close committed at 10:18:00.626. The hub reported Paid at 10:18:00.747 and Alice reported Success at 10:18:00.755.
- **Payout** `0x75f3a92e806ac6d5ee3e6b468e3bd872a1ad3d0b064dcc7f9a87a7bbd1912ea0`. An operator-side RPC outside ShowUp paid Alice’s fixed-amount SHA-256 invoice. The hub reported Success with the matching preimage, Alice’s invoice showed Paid and balances were restored by 10:18:02.335. The dashboard accepted the paid invoice at 10:18:02.526 using read-only hub calls.

## What the ledger verified

Chrome verified the pinned v3 signer, the chain from sequence 1 to 2, the forfeiture receipt and the payout preimage. The pinned CLI check also passed. Increasing the payout fee by one shannon in a copy caused rejection. The final checkpoint at 10:18:02.592 had SHA-256 `8475763ac091bd0d98695742ceb42fbe6fcb6601be4287891380c80990972391`.

The round-five CLI subsequently matched the sequence-2 commitment `87ad99c079c6a4493cad254f29ba283cbf8a71ce635bb976044f63d64aa63cdd` for public event ID `hNthA7QpqnklHcNR3ZsHj0pY5Q4xEokQ`. This comparison was local. A separate operator transaction later put that exact commitment in output 0 of [CKB testnet block 23,384,279](release/SHIP1.md#b--ckb-testnet-anchor).

The repository retains the [verification screen](screenshots/live-story.png) and hashes. The original snapshot contains payment preimages and signing metadata and is excluded. These observations cannot independently establish the beneficiary’s identity or the amount received. See [trust limits](../THREAT_MODEL.md).

## Reproducible simulation · separate from the live event above

Run `npm run story -- --mock` to regenerate this page and the [balance data](story/mock.json). The command preserves the dated testnet account above. It runs the event engine with a fixed clock and simulated Fiber, without a browser or a connection to nodes.

| Simulated step | Fixture time (UTC) | Alice spendable | Bob spendable | Hub direct | Hub via Bottle |
| --- | --- | --- | --- | --- | --- |
| Opening balances | 10:00:00 | 500 | 500 | 500 | 500 |
| Alice locks directly | 10:00:01 | 499 | 500 | 500 | 500 |
| Bob locks via Bottle | 10:00:02 | 499 | 498.999 | 500 | 500 |
| Alice checks in | 11:00:00 | 500 | 498.999 | 500 | 500 |
| Bob forfeits at close | 12:00:00 | 500 | 498.999 | 500 | 501 |

Balances are in CKB. Bob pays 0.001 CKB in simulated routing fees. The hub gains 1 CKB. The simulator supplies a matching payout receipt at zero fee without transferring funds, so the table ends at settlement.

The pinned v3 verifier and CLI checked sequence 1 → 2, 1 forfeiture receipt and the payout preimage. Increasing the signed payout fee by one shannon caused verification to fail. The engine discards its random keys, original snapshots and private database. For public verification, [opening](story/opening.json) and [closing](story/anchored.json) preserve the simulated timings, terms and outcomes with deterministic synthetic IDs, proofs and a public fixture signer. Anyone can recreate that signature. The testnet commitment identifies the exact closing bytes. Fixture times are synthetic.

Run `npm run verify -- docs/story/opening.json docs/story/anchored.json --anchor-record docs/anchor.json` offline. Add `--online` for both CKB testnet RPC checks.
