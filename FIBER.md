# Fiber calls and CKB evidence

Try **Live testnet run** on [Pages](https://showup-fiber.pages.dev/) or [the live service](https://showup-fiber.duckdns.org). Our Alice node holds 1 test CKB. Check-in releases it. After a no-show the hub settles and pays Alice back separately. No guest wallet is connected. The simulated dashboard and its tUSD deposits are independent of this run.

The following measurements come from separate event tests.

### Guest cost per 1 CKB deposit

| Outcome | Net deposit / fee | Evidence on fnn 0.10.1 |
| --- | --- | --- |
| Door scan | 0 / 0 | [Door UI](docs/LIVE.md), 3 ms cancel RPC, 11 ms to [hub confirmation](docs/STORY.md) |
| Withdrawal before start | 0 / 0 expected | [Cancellation tested](docs/SPIKE_RESULTS.md), withdrawal UI simulated |
| Missed minimum | 0 / 0 | [Direct and Bottle CLI payments](docs/QUORUM_E2E.md) |
| Direct no-show | 1 / 0 | [Direct UI settlement](docs/STORY.md) |
| No-show via Bottle | 1 / 0.001 | [Routed HTTP settlement](E2E.md) |
| Engine stopped | 0 / 0 in one test | [Early ExpiryTooSoon](docs/FAILSAFE.md), 499 CKB restored while hub still read Received |

The hub paid Alice 1 CKB as the stand-in fund at zero fee.

### Fiber RPC map

| Node | RPC and purpose |
| --- | --- |
| Hub | [new_invoice](engine.ts#L1422) with hash only · [get_invoice](engine.ts#L1410) observes admission and outcome |
| Hub | [cancel_invoice](engine.ts#L1468) releases a hold · [settle_invoice](engine.ts#L1477) collects a no-show |
| Demo payer | [send_payment](engine.ts#L1137) locks the deposit · [get_payment](engine.ts#L745) checks fee and receipt |
| Hub | [parse_invoice](engine.ts#L574) and [get_payment](engine.ts#L600) check a separately paid beneficiary invoice |
| Both | [list_channels](engine.ts#L1365) checks TLCs and expiry, plus [hub liquidity](engine.ts#L895) |
| All | [node_info](fiber.ts#L43) verifies chain and version · [list_peers](tests/walkthrough.ts#L37) checks connectivity |

[Direct testnet xUDT](docs/UDT_E2E.md) uses the same hold lifecycle and a separate channel.

## Screens and recordings

[<img src="docs/screenshots/pass.png" height="145" alt="Guest pass"> <img src="docs/screenshots/door.png" height="145" alt="Door check-in"> <img src="docs/screenshots/dashboard.png" height="145" alt="Dashboard">](docs/OPERATIONS.md#from-rsvp-to-close)

[Demo GIF](docs/demo.gif) · [Door recording](docs/live.webm) · [Door GIF](docs/live.gif) · [Silent walkthrough](docs/demo.webm) · [Guided offline tour](docs/showup.html)
