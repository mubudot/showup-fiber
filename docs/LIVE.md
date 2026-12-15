# Browser check-in · live Fiber testnet

For a public run, select **Live testnet run** on [Pages](https://showup-fiber.pages.dev/) or open [the live service](https://showup-fiber.duckdns.org). Choose **Hold 1 test CKB**, then **Check in** or **Miss event**. The operator runs both nodes and controls settlement. No guest wallet is connected. Copy payment hashes before closing the panel. The dashboard and tUSD flow stay simulated.

## Recorded event check-in

The [full event report](STORY.md) covers both guests, the manual payout and the signed ledger. The [12-second WebM](live.webm) and [GIF](live.gif) hold three stills from the first guest’s check-in on 2026-12-14 at 10:15 UTC. Chrome fed the rendered QR through a simulated camera. The RPCs and channel observations were live on fnn 0.10.1.

| Direct 1 test CKB hold | Observed |
| --- | --- |
| [Node panel during hold](screenshots/live-nodes.png) | Alice spendable 499 → 498 CKB |
| [Door confirmation](screenshots/live-door.png) | 11 ms to hub confirmation including a 3 ms cancellation RPC |
| [Guest receipt](screenshots/live-receipt.png) | 498 → 499 CKB restored, zero fee |

The 11 ms measures hub confirmation only. The earlier round-four run at 09:34 UTC measured 25 ms including a 12 ms RPC on a different payment.

To repeat only the refund with private testnet nodes, Chrome and FFmpeg, run `npm run browser -- --live-evidence` with simulation and hosted mode unset. This locks and cancels 1 test CKB on Alice’s idle direct channel and replaces the refund media. Keep the node panel free of unrelated activity. It does not settle or pay the fund.
