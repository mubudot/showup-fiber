# ShowUp · Refundable RSVPs on Fiber

**[Watch the 2:40 narrated demo](docs/showup-narrated-720p.mp4)** · Local MP4 · upload pending

RSVP for free. Lock a Fiber deposit to reserve a seat. **At the door**, `cancel_invoice` releases the deposit. **At close**, `settle_invoice` collects a no-show’s deposit for manual payout.

**Live proof** · [Two tickets through payout](docs/STORY.md) · [Door refund](docs/LIVE.md) · [Missed minimum](docs/QUORUM_E2E.md) · [Stopped engine](docs/FAILSAFE.md)

**[Try the five-step simulation](https://showup-fiber.pages.dev/)** · [Replay three testnet runs](https://showup-fiber.pages.dev/#replay) · [Download the lite tour](docs/showup.html)

For the latest full app, use Node 24 and run `npm ci && npm run build:disk`. Open `dist/showup.html` in Chrome. Choose **Verify a ledger** to test a signed example offline. Choose **tUSD demo** to lock 5 tUSD and release it at the door. UDT deposits are simulated only. No live Fiber UDT integration or UDT tests on fnn 0.10.1.

| [Live testnet · fnn 0.10.1](docs/LIVE.md) · simulated camera | Simulated Fiber · [Narrated demo](docs/showup-narrated-720p.mp4) |
| --- | --- |
| [<img src="docs/live.gif" width="360" alt="Live node panel, door result and refund">](docs/live.webm) | [<img src="docs/demo.gif" width="360" alt="Staff check Visitor in and release the deposit">](docs/showup-narrated-720p.mp4) |

[Silent WebM](docs/demo.webm) · [Script](docs/DEMO_VIDEO.md) · [Release candidate](docs/release/SHIP3.md). The hosted guide predates the local verifier, report updates and tUSD demo.

[<img src="docs/screenshots/pass.png" height="154" alt="Simulated pass"> <img src="docs/screenshots/door.png" height="154" alt="Simulated door"> <img src="docs/screenshots/dashboard.png" height="154" alt="Simulated dashboard">](docs/OPERATIONS.md#from-rsvp-to-close)

## Try it in a minute

1. Follow **Go** in the five-step guide. In **Door**, check Alice in by alias. Open **Alice** to see the release. Leave Bob unscanned.
2. In **Dashboard**, choose **Advance to event end**, **Close event**, then **Record payout**.
3. **Verify ledger signature** checks a real signature on simulated receipts. Open [**Event report**](docs/screenshots/report.png) to print the totals or download that signed checkpoint. On **Minimum dashboard**, advance to release both holds.

**Testnet only. The operator controls the preimages.** Staff can refuse scans. Guests risk the deposit plus fees. [Trust and recovery](THREAT_MODEL.md)

For the local server, unset `SHOWUP_ORIGIN` and run `npm ci && npm run demo:sandbox`. [Full disk build and operations](docs/OPERATIONS.md)

**Try a one-number edit.** In the local verifier, load the [public example](docs/story/anchored.json) and change its deposit. The signature fails. For [online verification](docs/OPERATIONS.md#check-any-v3-commitment-online), use `--ckb-tx` with any v3 ledger. `npm run verify:anchor` checks both archived testnet outputs, fees and locks. The check fails if neither RPC confirms.

## How a seat works

```mermaid
sequenceDiagram
    participant G as Guest
    participant S as ShowUp
    participant H as Fiber hub
    G->>S: RSVP for free, then request a seat
    S->>H: new_invoice(payment_hash)
    G->>H: send_payment(invoice) direct or via Bottle
    H-->>S: Received before start with space available
    S-->>G: Locked seat and door QR
    alt Door check-in, early withdrawal or missed minimum
        S->>H: cancel_invoice(payment_hash)
        H-->>G: Channel balance released
    else No-show at timely close
        S->>H: settle_invoice(preimage)
        H-->>S: Paid to hub for manual fund payout
    end
```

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
