# ShowUp · Refundable RSVPs on Fiber

Free RSVPs leave organisers guessing how many guests will show up. A Fiber hold reserves a seat.

**At the door**, `cancel_invoice` releases the deposit. **At close**, `settle_invoice` collects a no-show’s deposit for manual payout.

**Live proof** · [Two tickets through payout](docs/STORY.md) · [Door refund](docs/LIVE.md) · [Missed minimum](docs/QUORUM_E2E.md) · [Stopped engine](docs/FAILSAFE.md)

**[Try the full app now](https://showup-fiber.pages.dev/)** · Simulated wallets · [Replay three testnet runs](https://showup-fiber.pages.dev/#replay). Offline with Node 24, run `npm ci && npm run build:disk`, then open `dist/showup.html` directly in a browser. Or download the [lite tour](docs/showup.html).

| [Live testnet · fnn 0.10.1](docs/LIVE.md) · simulated camera | Simulated Fiber · [2:40 captioned tour](docs/demo.webm) |
| --- | --- |
| [<img src="docs/live.gif" width="360" alt="Live node panel, door result and refund">](docs/live.webm) | [<img src="docs/demo.gif" width="360" alt="Guided workshop, payout, report, tamper check and archived replay">](docs/demo.webm) |

**Live** uses testnet funds and a simulated camera. The [offline pitch](docs/DEMO_VIDEO.md) labels the simulation and archived testnet runs. Rebuild with `npm run record:pitch`.

[<img src="docs/screenshots/pass.png" height="154" alt="Simulated pass"> <img src="docs/screenshots/door.png" height="154" alt="Simulated door"> <img src="docs/screenshots/dashboard.png" height="154" alt="Simulated dashboard">](docs/OPERATIONS.md#from-rsvp-to-close)

## Try it in a minute

1. Follow **Go** in the five-step guide. In **Door**, check Alice in by alias. Open **Alice** to see the release. Leave Bob unscanned.
2. In **Dashboard**, choose **Advance to event end**, **Close event**, then **Record payout**.
3. **Verify ledger signature** checks a real signature on simulated receipts. Open [**Event report**](docs/screenshots/report.png) to print the totals or download that signed checkpoint. On **Minimum dashboard**, advance to release both holds.

**Testnet only. The operator controls the preimages.** Staff can refuse scans. Guests risk the deposit plus fees. [Trust and recovery](THREAT_MODEL.md)

For the local server, unset `SHOWUP_ORIGIN` and run `npm ci && npm run demo:sandbox`. [Full disk build and operations](docs/OPERATIONS.md)

**Check the testnet anchors** · Run `npm run verify:anchor` to verify the [public mock](docs/story/anchored.json) signatures, receipts and checkpoint history. The direct event’s snapshot stays private. Online, two CKB testnet RPCs let you check both commitments, fees and output locks. The command warns if either endpoint is unavailable. [Release evidence](SHIP1.md) · [Reproduce offline](docs/STORY.md#reproducible-simulation--separate-from-the-live-event-above)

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

Set a minimum to run a workshop. If too few seats are locked when it starts, ShowUp cancels all holds. Try **Advance to event end** in the sandbox’s **Minimum dashboard** with two of three required seats locked.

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
| Hub | [new_invoice](engine.ts#L1342) with hash only · [get_invoice](engine.ts#L1330) observes admission and outcome |
| Hub | [cancel_invoice](engine.ts#L1384) releases a hold · [settle_invoice](engine.ts#L1393) collects a no-show |
| Demo payer | [send_payment](engine.ts#L1059) locks the deposit · [get_payment](engine.ts#L679) checks fee and receipt |
| Hub | [parse_invoice](engine.ts#L503) and [get_payment](engine.ts#L537) check a separately paid beneficiary invoice |
| Both | [list_channels](engine.ts#L1286) checks TLCs and expiry, plus [hub liquidity](engine.ts#L818) |
| All | [node_info](fiber.ts#L42) verifies chain and version · [list_peers](tests/walkthrough.ts#L37) checks connectivity |

**Why holds?** Fifty captured $10 card payments can cost $29.50 even after refunds at the illustrative US rate. A card authorisation is another option. [Compare costs and pilot assumptions](docs/PITCH.md).

[Full video](docs/demo.webm) · [Setup, payment commands, screenshots and verification](docs/OPERATIONS.md) · [Status](STATUS.md) · [Hosting](DEPLOY.md)
