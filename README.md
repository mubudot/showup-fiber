# ShowUp · Refundable RSVPs on Fiber

Free RSVPs leave workshop hosts guessing how many seats to set aside.
Guests reserve a seat with a Fiber hold that ShowUp releases at check-in (`cancel_invoice`) or collects for a no-show at close (`settle_invoice`).

![Staff check in a guest and release the simulated deposit at the door](docs/demo.gif)

**[Try it hosted](https://showup-fiber.pages.dev/)** · [Watch the 2:40 narrated video](docs/showup-narrated-720p.mp4) (local, upload pending) · [Verify a real testnet ledger commitment](docs/release/SHIP1.md#b--ckb-testnet-anchor)

| Step | Proven live on testnet | Hosted simulation |
| --- | --- | --- |
| Reserve | Direct and routed CKB holds | CKB or 5 tUSD |
| Check in | CKB released with a simulated camera | Check Alice in by alias |
| Close | Direct and routed no-shows, missed minimum | Leave Bob unscanned or miss the minimum |
| Verify | CKB testnet commitment to a private ledger | Signed public mock with a separate testnet commitment |

## Try it in a minute

1. Follow **Go** in the five-step guide. In **Door**, check Alice in by alias. Open **Alice** to see the release. Leave Bob unscanned.
2. In **Dashboard**, choose **Advance to event end**, **Close event**, then **Record payout**.
3. **Verify ledger signature** checks a real signature on simulated receipts. Open [**Event report**](docs/screenshots/report.png) to print totals or download the signed checkpoint. On **Minimum dashboard**, advance to release both holds.

[<img src="docs/screenshots/pass.png" height="154" alt="Simulated pass"> <img src="docs/screenshots/door.png" height="154" alt="Simulated door"> <img src="docs/screenshots/dashboard.png" height="154" alt="Simulated dashboard">](docs/OPERATIONS.md#from-rsvp-to-close)

**Try a one-number edit.** In [Verify a ledger](https://showup-fiber.pages.dev/#verify), load the [public mock](docs/story/anchored.json) and change its deposit. The signature fails. For [online verification](docs/OPERATIONS.md#check-any-v3-commitment-online), use `--ckb-tx` with any v3 ledger. `npm run verify:anchor` checks both archived testnet outputs, fees and locks. It fails if neither RPC confirms.

## Limits

**Testnet only. The operator controls the preimages.** Staff can refuse scans. Guests risk the deposit plus fees. The operator pays the fund manually. [Trust and recovery](THREAT_MODEL.md)

The hosted demo simulates Fiber payments. UDT deposits are simulated only. No live Fiber UDT integration or UDT tests on fnn 0.10.1. The recording covers CKB. Choose **tUSD demo** in the app to lock 5 tUSD and release it at the door.

## Run offline or replay a testnet event

With Node 24, run `npm ci && npm run build:disk` and open `dist/showup.html` in Chrome, or [download the lite tour](docs/showup.html). For the local server, unset `SHOWUP_ORIGIN` and run `npm ci && npm run demo:sandbox`.

[Replay three testnet runs](https://showup-fiber.pages.dev/#replay) · [Two tickets through payout](docs/STORY.md) · [Live door refund with simulated camera](docs/live.webm) · [Door GIF](docs/live.gif) · [Silent WebM](docs/demo.webm) · [Script](docs/DEMO_VIDEO.md) · [Pages release](docs/release/SHIP3.md)

## How a seat works

[From free RSVP to close](docs/OPERATIONS.md#from-rsvp-to-close) shows when the hub locks, releases or settles a deposit.

### Guest cost per 1 CKB deposit

| Outcome | Net deposit / fee | Evidence on fnn 0.10.1 |
| --- | --- | --- |
| Door scan | 0 / 0 | [Door UI](docs/LIVE.md), 3 ms cancel RPC, 11 ms to [hub confirmation](docs/STORY.md) |
| Withdrawal before start | 0 / 0 expected | [Cancellation tested](docs/SPIKE_RESULTS.md), withdrawal UI simulated |
| Missed minimum | 0 / 0 | [Direct and Bottle CLI payments](docs/QUORUM_E2E.md) |
| Direct no-show | 1 / 0 | [Direct UI settlement](docs/STORY.md) |
| No-show via Bottle | 1 / 0.001 | [Routed HTTP settlement](E2E.md) |
| Engine stopped | 0 / 0 in one test | [Early ExpiryTooSoon](docs/FAILSAFE.md), 499 CKB restored while hub still read Received |

The [live payout](docs/STORY.md) moved 1 CKB from the hub to Alice as the stand-in fund at zero fee. Run `npm run story -- --mock` to regenerate the report with a separate simulated Bottle forfeit.

### Fiber RPC map

| Node | RPC and purpose |
| --- | --- |
| Hub | [new_invoice](engine.ts#L1399) with hash only · [get_invoice](engine.ts#L1387) observes admission and outcome |
| Hub | [cancel_invoice](engine.ts#L1442) releases a hold · [settle_invoice](engine.ts#L1451) collects a no-show |
| Demo payer | [send_payment](engine.ts#L1114) locks the deposit · [get_payment](engine.ts#L724) checks fee and receipt |
| Hub | [parse_invoice](engine.ts#L545) and [get_payment](engine.ts#L580) check a separately paid beneficiary invoice |
| Both | [list_channels](engine.ts#L1342) checks TLCs and expiry, plus [hub liquidity](engine.ts#L874) |
| All | [node_info](fiber.ts#L43) verifies chain and version · [list_peers](tests/walkthrough.ts#L37) checks connectivity |

**Why holds?** Fifty captured $10 card payments can cost $29.50 even after refunds at the illustrative US rate. A card authorisation is another option. [Compare costs and pilot assumptions](docs/PITCH.md).

[Operations](docs/OPERATIONS.md) · [Status](STATUS.md) · [Hosting](DEPLOY.md) · [Submission](docs/release/SUBMISSION.md) · [Release evidence](docs/release/SHIP1.md) · [Round 12](docs/OPERATIONS.md#verify-files-in-the-full-app) · [Round 13](docs/release/FIXES13.md) · [Round 14](docs/release/FIXES14.md) · [Round 15](FIXES15.md)
