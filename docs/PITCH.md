# How many workshop seats are really taken?

A free RSVP tells a host who’s interested. A Fiber deposit confirms a seat before the host orders food or books a room.

## One workshop

- **Before doors open**, compare locked seats with the minimum. Offer withdrawn seats to the waitlist. If the workshop misses its minimum, ShowUp releases the holds.
- **At the door**, scan a ticket or find an alias. Confirm the release and retry queued scans before close.
- **At close**, settle eligible no-shows, pay the fund separately and record the receipt. Share the [attendance report](screenshots/report.png) and signed checkpoint.

## What would a host pay?

The prototype is free. Ask hosts what unused supplies and staff time cost them, then test a flat fee per event independent of forfeitures.

For 50 captured $10 deposits, the illustrative [US card rate](https://stripe.com/pricing) of 2.9% plus $0.30 costs $29.50 even after refunds. [Card authorisation](https://docs.stripe.com/payments/place-a-hold-on-a-payment-method) can avoid capture within its time limit. Cards offer wider reach and dispute processes.

On Fiber, a check-in cancels the original hold. Five 1 CKB no-shows at the [observed Bottle fee](../E2E.md) would yield 5 CKB for the hub and cost those guests 0.005 CKB in routing fees. Test CKB has no commercial value. This excludes channel setup, liquidity, support and payout costs.

## Proposed pilot with two CKB meetups

Keep the host, venue, capacity, time slot and reminders fixed. Compare free signup with signup plus a testnet hold. Explain operator control, fees and scan refusal before registration.

Count RSVPs, confirmations, withdrawals, refilled seats, arrivals, wallet barriers, payment failures, staff minutes and unused supplies. Compare attendance among all signups and confirmed guests. Ask about friction and willingness to pay. We have no measured no-show reduction.
