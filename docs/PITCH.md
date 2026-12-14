# A seat commitment for free workshops

A CKB meetup host needs to decide whether to book a room, order food or offer spare seats. ShowUp separates early interest from a confirmed seat. Guests can RSVP for free, then lock a refundable Fiber deposit nearer the event.

## On the day

1. **Before doors open**, compare locked seats with the minimum and invite people from the waitlist when someone withdraws. If the minimum is missed, ShowUp cancels the holds.
2. **At the door**, staff scan the guest’s ticket or find their alias. Confirm release before moving on. Retry queued scans before close.
3. **After the event**, close eligible no-shows, pay the named fund separately and record the receipt. Give the sponsor the [close report](screenshots/report.png) and signed checkpoint. The report separates all releases from money returned to checked-in guests.

## What would an organiser pay?

Test a flat fee per event, independent of forfeitures. Ask the host to price the staff time and unused supplies they could save, then quote a fee for the next event. The prototype charges nothing.

For illustration, if five of 50 guests miss a workshop, five 1 CKB settlements at the [observed Bottle fee](../E2E.md) would yield 5 CKB for the hub and cost those guests 0.005 CKB in total routing fees. Test CKB has no commercial value. This excludes hub funding, channel setup, liquidity, support and the separate payout.

For comparison, at the illustrative [US card rate](https://stripe.com/pricing) of 2.9% plus $0.30, capturing 50 deposits of $10 costs $29.50 even after refunds. [Authorising first](https://docs.stripe.com/payments/place-a-hold-on-a-payment-method) can avoid those captures within the authorisation window. Cards have broader reach and dispute processes. ShowUp relies on staff and the operator.

## Proposed pilot with two CKB meetups

Use two sessions with the same host, venue, capacity, time slot and reminder schedule. Use free signup alone for one and the same signup plus a testnet hold for the other. Explain custody, fees and scan refusal before registration. Keep a separate count of guests unable to use a wallet.

For each session record RSVPs, confirmations, timely withdrawals, refilled seats, arrivals, failed payments, staff minutes and unused supplies. Compare attendance across all RSVPs and among confirmed guests. Ask both hosts and guests about friction. Two sessions can reveal obstacles and willingness to pay. We have no measured no-show reduction.

Try a 5 tUSD deposit in the [local simulation](OPERATIONS.md#try-a-simulated-stable-deposit). It has no fiat value. Live Fiber UDT channels and guest-held presence receipts remain roadmap items.
