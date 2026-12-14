# ShowUp

Free to attend, costly to flake: an RSVP deposit that comes back the moment you're scanned in.

A door list for Fiber builder workshops, hackathon demos and community meetups. Register for free. When confirmation opens, lock test CKB on a Fiber invoice. At the door, show your ticket. A scan cancels the hold and frees the original channel balance. No withdrawal or second payment.

> worst an organiser can do is keep one deposit; if we vanish, everyone is refunded automatically.

That limit is per held ticket. The ShowUp engine holds the preimages, never the organiser. An organiser can refuse a scan. An operator with the secrets can cheat. Expiry protects outstanding holds, and recovery can take longer than the displayed deadline. Read [the threat model](THREAT_MODEL.md).

## Run locally

Use Node 24 and npm. Start three funded fnn v0.10.1 testnet nodes with local HTTP RPC. The hub uses port 18227, Alice 28227 and Bob 38227. Give Alice a direct channel to the hub and Bob a route via Bottle. Keep the nodes online.

```sh
npm ci
npm start
```

Open http://localhost:4173. Create an event and save the private dashboard link. Share only its RSVP link. Open that link for each guest, save their private ticket link and return there to confirm. Try the scanner or search for a guest by alias. After the scheduled end, close the event to settle unscanned holds.

- Confirmation opens 24 hours before start by default, up to 72 hours. RSVP, deposit issuance and withdrawal close at start. Door scans continue until close. Use a short event for a demo.
- At issuance, both invoice expiry (seconds) and final_expiry_delta (milliseconds) cover event end + 2h, with a 160 min floor. Prefer direct channels. Every routed hold occupies liquidity and a TLC slot on each hop.
- The RSVP page names the cause or organiser fund up front. A forfeit lands on the common hub and stays in its custody pending manual payout. No automatic split or keysend.
- Anyone with the event link can inspect the public ledger at `GET /api/events/{id}/ledger`. Match your payment_hash, status and check-in time against your ticket.

## What's real

| Feature | Scope |
| --- | --- |
| Invoice, hold, cancel, settle and balances | Real Fiber testnet calls. A refunded payment appears as Failed on the payer. |
| Alice and Bob | Shared custodial testnet wallets. Use your own node for independent control. |
| Browser wallet | Best effort for a connected fiber-js wallet. Keep the node online. |
| Dollar estimate | Illustrative only. Test CKB has no cash value. |
| Identity and reminders | Private links and aliases. No email, reminders or attendance verification beyond the door staff. |
