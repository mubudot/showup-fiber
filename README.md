# ShowUp · Refundable RSVPs on Fiber

Reserve a workshop seat with a Fiber deposit and get it back when you check in.

**At the door in 60 seconds**
- Find Alice by alias and check her in. Leave Bob unchecked.
- Alice gets 1 CKB back at the door (`cancel_invoice`). At close, Bob forfeits 1 CKB (`settle_invoice`).
- Record the fund payout and verify the signed ledger to trace both deposits.

![Staff check in a guest and release the deposit at the door](docs/demo.gif)

**[Try the hosted simulation](https://showup-fiber.pages.dev/)** · Follow **Go** through five steps.<br>
[Watch the 2:40 narrated video](docs/showup-narrated-720p.mp4) · local, upload pending

> **CKB testnet** · [Anchor tx `0x0e139463…314a9cc3`](docs/release/SHIP1.md#b--ckb-testnet-anchor) · block **23,384,279**<br>
> **Tests** · 114 passed<br>
> **Verify both anchors** · `npm run verify:anchor` with Node 24 after `npm ci`

<details><summary>Which steps ran on testnet?</summary>

| Step | Proven live on testnet | Hosted simulation |
| --- | --- | --- |
| Reserve | Direct and routed CKB holds | Two reserved seats |
| Check in | CKB released with a simulated camera | Find Alice by alias |
| Close | Direct and routed no-shows, missed minimum | Leave Bob unchecked or miss the minimum |
| Verify | CKB testnet commitment to a private ledger | Signed public mock with its own testnet commitment |

</details>

## Follow the money

After check-in, open **Alice** to see the release. On **Dashboard**, choose **Advance to event end**, **Close event**, then **Record payout**. Select **Verify ledger signature** and open the [event report](docs/screenshots/report.png) to download the signed snapshot.

[<img src="docs/screenshots/pass.png" height="145" alt="Guest pass"> <img src="docs/screenshots/door.png" height="145" alt="Door check-in"> <img src="docs/screenshots/dashboard.png" height="145" alt="Dashboard">](docs/OPERATIONS.md#from-rsvp-to-close)

**Try changing one number.** Open [Verify a ledger](https://showup-fiber.pages.dev/#verify), load the public mock and add one to the deposit. The signature check fails.

<details><summary>Guest costs and Fiber RPCs</summary>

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
| Hub | [new_invoice](engine.ts#L1399) with hash only · [get_invoice](engine.ts#L1387) observes admission and outcome |
| Hub | [cancel_invoice](engine.ts#L1442) releases a hold · [settle_invoice](engine.ts#L1451) collects a no-show |
| Demo payer | [send_payment](engine.ts#L1114) locks the deposit · [get_payment](engine.ts#L724) checks fee and receipt |
| Hub | [parse_invoice](engine.ts#L545) and [get_payment](engine.ts#L580) check a separately paid beneficiary invoice |
| Both | [list_channels](engine.ts#L1342) checks TLCs and expiry, plus [hub liquidity](engine.ts#L874) |
| All | [node_info](fiber.ts#L43) verifies chain and version · [list_peers](tests/walkthrough.ts#L37) checks connectivity |

</details>

**Run locally.** With Node 24, run `npm ci && npm run build:disk` and open `dist/showup.html` in Chrome. For the local server, unset `SHOWUP_ORIGIN` and run `npm ci && npm run demo:sandbox`. Or [download the lite tour](docs/showup.html).

[Door recording](docs/live.webm) · [Door GIF](docs/live.gif) · [Silent walkthrough](docs/demo.webm) · [Verifier instructions](docs/OPERATIONS.md#verify-files-in-the-full-app) · [Testnet evidence](docs/release/SHIP1.md)

## Limitations & honesty

The demo verifies real signatures on simulated receipts. Each testnet anchor binds one checkpoint. It cannot prove attendance or identify the beneficiary. The [proposed pilot](docs/PITCH.md) would measure attendance.

### Limits

- **Testnet only.** The operator controls the preimages and pays the fund manually. Staff can refuse scans. Guests risk the deposit plus fees. [Trust and recovery](THREAT_MODEL.md)
- **tUSD** has no fiat value. UDT deposits are simulated only. No live Fiber UDT integration or UDT tests on fnn 0.10.1.

[Operations](docs/OPERATIONS.md) · [Hosting](DEPLOY.md) · [Submission](docs/release/SUBMISSION.md)
