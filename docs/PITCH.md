# A seat commitment for free workshops

A workshop organiser needs a headcount while there is still time to offer spare seats. Ask for a free RSVP first. Open a short confirmation window near the event so each guest can lock a deposit or withdraw. Scan at the door to release the balance. An eligible no-show loses the deposit to the hub for manual payout.

## Test the proposition

Start with CKB meetups, then hackathons and workshops. Compare similar sessions with and without the deposit. Track confirmed seats, withdrawals in time to refill, attendance, payment failures and support time. Include guests who drop out before confirming. A higher attendance percentage among a smaller set of wallet users can hide lost participation. We have no measured no-show reduction.

For an illustrative 50-seat session, assume five no-shows. At [the observed testnet rates](SPIKE_RESULTS.md), the other 45 guests recover their deposits in full. Five 1 CKB settlements over Bottle yield 5 CKB for the hub and 0.005 CKB total routing fees paid by the no-shows. The [HTTP measurements](../E2E.md) include a direct return observed within 121 ms of check-in. Timing, liquidity and fees can change. The organiser also needs a funded hub, operations, support and a separate fund payout. The test excludes channel setup, outages, capital costs and any payout fees.

For the same headcount, [Stripe’s US standard domestic card rate](https://stripe.com/pricing) on an illustrative $10 online deposit costs the merchant $0.59 per captured payment. Refunding attendees leaves the $29.50 original processing bill. [Authorising first](https://docs.stripe.com/payments/place-a-hold-on-a-payment-method) avoids charging each attendee if the event fits the capture window. Cards have broad reach and dispute processes. ShowUp requires guests to trust staff and the engine operator.

## Who would pay?

Try a flat hosted fee paid by organisers if avoided waste and saved staff time justify it. This would keep revenue independent of how many guests forfeit. The prototype charges no platform fee. Test CKB has no commercial value in these calculations.

Guests without nodes can try shared, custodial demo wallets. The next adoption step is a compatible mobile wallet with clear expiry and fee controls. Broader workshops would also benefit from stable-value asset support. Before using real funds, address operator custody, independent check-in evidence and verifiable payout to a beneficiary.
