# ShowUp · Refundable RSVPs on Fiber

A free RSVP shows interest. A Fiber hold reserves a seat and a door scan releases the deposit without a second payment.

[<img src="docs/demo.gif" width="540" alt="Simulated Fiber ticket, door scan and refund">](docs/demo.webm)

## Try it in two minutes

**Testnet only. The operator controls the preimages.** This local sandbox simulates all funds. Use Node 24 with `SHOWUP_ORIGIN` unset.

```sh
npm ci && npm run demo:sandbox
```

- Open the printed **Alice** ticket and **Door** links. Check Alice in by alias and watch her ticket update.
- Leave Bob unscanned. On **Dashboard**, inspect Fiber activity, choose **Advance to event end**, then **Close event**.
- Open **RSVP** and verify the ledger signature and forfeiture receipt. Press Ctrl+C to discard the sandbox.

## Testnet evidence

| Test on fnn 0.10.1 | Observed result |
| --- | --- |
| [Direct check-in](E2E.md) | 498 → 497 → 498 CKB spendable, restored within 121 ms of the scan |
| [No-show via Bottle](E2E.md) | 1 CKB collected on the hub, 0.001 CKB routing fee |
| [Direct and routed cancellation](docs/SPIKE_RESULTS.md) | Zero net payer debit on both paths |
| [Missed minimum](docs/QUORUM_E2E.md) | Live external CLI, both direct and routed balances restored |
| [Engine stopped](docs/FAILSAFE.md) | One direct hold failed early with ExpiryTooSoon. Alice regained 499 CKB while the invoice still said Received. |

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

## Why holds?

Fifty captured $10 card payments can cost $29.50 even after refunds at the illustrative US rate. A card authorisation is another option. [Compare costs and pilot assumptions](docs/PITCH.md).

> **Before locking funds**
> Staff can refuse a scan. Missing check-in can cost the deposit plus fees.
> The hub collects forfeits and pays the fund manually. Recovery can require on-chain fees.
> Read the [trust model](THREAT_MODEL.md) and [recovery steps](docs/FAILSAFE.md).

[Full video](docs/demo.webm) · [Setup, payment commands, screenshots and verification](docs/OPERATIONS.md) · [Status](STATUS.md) · [Hosting](DEPLOY.md)
