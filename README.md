# ShowUp · Refundable RSVPs on Fiber

A free RSVP shows interest. A Fiber hold reserves a seat and a door scan releases the deposit without a second payment.

| [Live testnet · fnn 0.10.1](docs/LIVE.md) · simulated camera | Simulated Fiber · full walkthrough |
| --- | --- |
| [<img src="docs/live.gif" width="360" alt="Live node panel, door result and refund">](docs/live.webm) | [<img src="docs/demo.gif" width="360" alt="Simulated Fiber ticket, door scan and refund">](docs/demo.webm) |

[<img src="docs/screenshots/pass.png" height="154" alt="Simulated pass"> <img src="docs/screenshots/door.png" height="154" alt="Simulated door"> <img src="docs/screenshots/dashboard.png" height="154" alt="Simulated dashboard">](docs/OPERATIONS.md#from-rsvp-to-close)

## Try it in two minutes

**Testnet only. The operator controls the preimages.** This local sandbox simulates all funds. Use Node 24 with `SHOWUP_ORIGIN` unset.

```sh
npm ci && npm run demo:sandbox
```

- Open the printed **Alice** ticket and **Door** links. Check Alice in by alias and watch her ticket update.
- Leave Bob unscanned. On **Dashboard**, inspect Fiber activity, choose **Advance to event end**, then **Close event**.
- Choose **Record payout** for a simulated receipt. On **RSVP**, verify the ledger signature, payout and forfeiture. Press Ctrl+C to discard the sandbox.

[Live CLI quorum test](docs/QUORUM_E2E.md) · [Three-node HTTP results](E2E.md) · [Early timeout recovery](docs/FAILSAFE.md)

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

### Fiber RPC map

| Node | RPC and purpose |
| --- | --- |
| Hub | [new_invoice](engine.ts#L1357) with hash only · [get_invoice](engine.ts#L1345) observes admission and outcome |
| Hub | [cancel_invoice](engine.ts#L1398) releases a hold · [settle_invoice](engine.ts#L1407) collects a no-show |
| Demo payer | [send_payment](engine.ts#L1074) locks the deposit · [get_payment](engine.ts#L674) checks fee and receipt |
| Hub | [parse_invoice](engine.ts#L503) and [get_payment](engine.ts#L537) check a separately paid beneficiary invoice |
| Both | [list_channels](engine.ts#L1301) checks TLCs and expiry, plus [hub liquidity](engine.ts#L813) |
| All | [node_info](fiber.ts#L42) verifies chain and version · [list_peers](tests/walkthrough.ts#L37) checks connectivity |

### Guest cost per 1 CKB deposit

| Outcome | Net deposit / fee | Evidence on fnn 0.10.1 |
| --- | --- | --- |
| Door scan | 0 / 0 | [Direct HTTP check-in](E2E.md), restored within 121 ms |
| Withdrawal before start | 0 / 0 expected | [Cancellation tested](docs/SPIKE_RESULTS.md), withdrawal UI simulated |
| Missed minimum | 0 / 0 | [Direct and Bottle CLI payments](docs/QUORUM_E2E.md) |
| Direct no-show | 1 / 0 | [Direct settlement probe](docs/SPIKE_RESULTS.md) |
| No-show via Bottle | 1 / 0.001 | [Routed HTTP settlement](E2E.md) |
| Engine stopped | 0 / 0 in one test | [Early ExpiryTooSoon](docs/FAILSAFE.md), 499 CKB restored while hub still read Received |

## Why holds?

Fifty captured $10 card payments can cost $29.50 even after refunds at the illustrative US rate. A card authorisation is another option. [Compare costs and pilot assumptions](docs/PITCH.md).

> **Before locking funds**
> Staff can refuse a scan. Missing check-in can cost the deposit plus fees.
> The hub collects forfeits and pays the fund manually. Recovery can require on-chain fees.
> Read the [trust model](THREAT_MODEL.md) and [recovery steps](docs/FAILSAFE.md).

[Full video](docs/demo.webm) · [Setup, payment commands, screenshots and verification](docs/OPERATIONS.md) · [Status](STATUS.md) · [Hosting](DEPLOY.md)
