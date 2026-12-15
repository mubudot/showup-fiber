# ShowUp · CKBoost submission

**[Watch the 2:40 narrated demo](https://youtu.be/jkd3JKXdEl0)** · [Offline MP4](../showup-narrated-720p.mp4)

Choose one version per field. Short answers fit 300 characters.

## Project name

**Short**

ShowUp

**Long**

ShowUp · Refundable RSVPs on Fiber

## One-line pitch

**Short**

Reserve a workshop seat with a Fiber deposit. Check in to release it. Miss the event and the organiser can collect it.

**Long**

Guests RSVP for free and confirm their seat with a Fiber hold. Check-in releases the original deposit without a separate refund payment.

## Problem

**Short**

Even a full signup list can leave empty seats. Hosts need a headcount in time to change a meal order or offer someone else a place.

**Long**

A free signup shows interest. A locked deposit confirms a seat. Guests can withdraw before the start, giving the host time to invite someone from the waitlist. Only confirmed seats count towards the workshop minimum.

## Target users

**Short**

CKB meetup organisers, workshop hosts and hackathon teams whose guests already have funded Fiber channels.

**Long**

The host decides whether to run a limited-seat event. Guests reserve seats closer to the date. Staff check people in by QR or alias using a separate door link. The dashboard shows confirmed seats, arrivals and the amount owed to the fund.

## How Fiber is used

**Short**

The hub creates a hold invoice with the payment hash. Check-in cancels the hold. At a timely close, the hub can settle a no-show with the preimage. We tested direct and routed payments on Fiber testnet.

**Long**

1. ShowUp seals a random preimage locally and passes its SHA-256 hash to `new_invoice`. Alice pays directly. Bob routes through Bottle.
2. The engine polls `get_invoice`. A seat locks when the engine sees Received before the start with space available.
3. Check-in, early withdrawal or a missed minimum triggers `cancel_invoice`. Check the restored balance because the payer may show Failed.
4. At a timely close, `settle_invoice` supplies the preimage for each eligible no-show. The hub receives the deposit.

## Architecture

**Short**

React gives guests, staff and hosts separate views. A Node.js service stores tickets in SQLite, watches Fiber RPCs and signs ledger snapshots. The dashboard simulates payments. A separate live panel uses operator-run testnet nodes.

**Long**

Private links separate the guest, staff and organiser roles. A TypeScript engine reconciles SQLite records with Fiber RPCs across restarts. It clears the settlement secret when it commits a release and records settlement dispatch before sending the preimage.

The operator pays the fund separately. ShowUp reads the hub result and records the receipt. [Pages](https://showup-fiber.pages.dev/) runs the simulated event in memory. Its optional **Live testnet run** panel calls [the testnet backend](https://showup-fiber.duckdns.org). The operator runs both nodes. No guest wallet is connected.

## Verified testnet evidence

**Short**

In E2E.md, Bob’s no-show cost 1 test CKB plus a 0.001 CKB routing fee through Bottle. Payment hash 0x713460f80bedfd25e9ce4f17bac3b335492117c5b9a2950d61dde0965cb2d739. The separate door run in docs/STORY.md covers release, settlement and payout.

**Long**

[Replay the three CKB runs](https://showup-fiber.pages.dev/#replay) from 14 December 2026 on fnn 0.10.1.

- [Direct and routed payments](../../E2E.md) · Alice’s spendable balance returned to 498 CKB. Bob paid 1 CKB to the hub and 0.001 CKB in routing fees through Bottle.
- [Door through payout](../STORY.md) · A simulated camera triggered a real testnet release. Both tickets used the same direct wallet. After the no-show settled, the operator paid Alice as the stand-in fund. Both balances returned to their starting values.
- [Missed minimum](../QUORUM_E2E.md) · Both direct and routed balances recovered.

## Ledger verifiability

**Short**

Run npm run verify:anchor to check the public mock’s signatures and receipts, then both CKB testnet commitments, fees and output locks. Download the signed snapshot from the event report.

**Long**

Open [Verify a ledger](https://showup-fiber.pages.dev/#verify), load the public mock and increase the deposit by one. The signature check fails. For your own snapshots, check the signer independently and run `npm run verify -- old.json new.json` to verify continuity.

Run `npm run verify:anchor` to check both [CKB testnet outputs](../anchor.json).

- **Private direct run** · Block 23,384,279 anchors the sequence-2 commitment. The original ledger stays private.
- **Public mock** · Block 23,384,827 anchors a separate reproducible example in transaction `0xd74611e20e9e27fc25fc09c48b85bc48f7c41851532006569e852f4c31dc1fb8`. Each demo session starts unanchored.

The A4 report shows attendance, attendee refunds, forfeits and payout. The signature covers the ledger. Title, display time zone and aggregate payer fees are unsigned.

## Limitations

**Short**

Live payments use testnet CKB and direct tUSD. The operator controls preimages and pays the fund manually. Staff can refuse check-in. Queued scans must arrive before close. The live panel uses operator-run nodes. Pages tUSD deposits are simulated. We have no measured no-show reduction.

**Long**

- **Funds** · Testnet only. Holds tie up liquidity. Guests risk the deposit plus routing fees. [Direct tUSD](../UDT_E2E.md) ran on fnn 0.10.1. It has no fiat value. Routed tUSD and tUSD fund payouts remain untested.
- **Trust** · The operator controls preimages. Staff can refuse scans. Keep queued scans in the same tab and reconnect before close. Signatures cannot prove attendance, payout or beneficiary identity. [Trust model](../../THREAT_MODEL.md)
- **Field testing** · Physical scanning, the custom browser wallet and offline-hub recovery remain untested. We have no measured reduction in no-shows.

## Roadmap

**Short**

Compare workshops with and without deposits. Track drop-off, attendance and staff time. Test mobile wallets, physical scanning and outage recovery.

**Long**

Run the [two-meetup pilot](../PITCH.md). Include guests who drop out before locking a deposit. Compare attendance, withdrawals, refilled seats, payment failures and staff time.

Test wallet fees and expiry displays, door scanning and recovery during outages. Future work includes guest-held check-in receipts, independent payout evidence and routed testnet xUDT payments.

## Team

**Short**

mubudot · solo builder

**Long**

I built ShowUp as a solo project under the handle mubudot.

## AI tools disclosure

**Short**

I used Codex and other coding assistants to build ShowUp. Claude and Antigravity reviewed it. ElevenLabs generated the English voiceover with Northbeam Narrator and eleven_multilingual_v2 (docs/DEMO_VIDEO.md).

**Long**

Codex helped implement the guided demo, report and anchor checks and revise the submission and demo script. Claude and Antigravity reviewed the code. Regression tests cover review findings on late payments and seat limits. ElevenLabs generated the narration with Northbeam Narrator and eleven_multilingual_v2. See [mixing and subtitle timing](../DEMO_VIDEO.md#narrated-cut).

## How a judge can try it in one minute

**Short**

Open https://showup-fiber.pages.dev/ and follow Go to simulate check-in, close, payout and verification. Choose Live testnet run for a separate 1 CKB hold on operator nodes, also available at https://showup-fiber.duckdns.org.

**Long**

For the guided simulation, open [Pages](https://showup-fiber.pages.dev/) and keep the same tab open.

1. **0–15 seconds** · Follow **Go** to check Alice in. Open her ticket to see 1 CKB released at zero fee. Leave Bob unchecked.
2. **15–30 seconds** · In **Dashboard**, advance to event end and close. Bob forfeits 1 CKB and pays a 0.001 CKB routing fee.
3. **30–45 seconds** · Select **Record payout**, then **Verify ledger signature**. Check the forfeiture receipt and payout preimage.
4. **45–60 seconds** · Open **Event report** and download the signed snapshot. Choose **Testnet replay** to see the archived runs.
