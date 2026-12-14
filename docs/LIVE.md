# Browser check-in · live Fiber testnet

On 2026-12-14 at 09:34 UTC, Chrome drove the local UI against fnn 0.10.1. The test fed the rendered ticket QR through a simulated camera. Fiber RPCs, balances, timestamps and the scan response were live. The [12-second WebM](live.webm) and [GIF](live.gif) show three stills held for readability.

| Direct 1 test CKB hold | Observed |
| --- | --- |
| [Node panel during hold](screenshots/live-nodes.png) | Alice spendable 499 → 498 CKB |
| [Door confirmation](screenshots/live-door.png) | 25 ms to hub confirmation including a 12 ms cancellation RPC |
| [Guest receipt](screenshots/live-receipt.png) | 498 → 499 CKB restored, zero fee |

Payment hash `0xa7fcca0ffa284b82609e8d42b7f52c03a7ddbab3195e46bedafa20452541c579`. The watcher observed Received and locked the seat at 09:34:38.115 UTC. It logged cancellation dispatch at 09:34:42.703 and Cancelled at 09:34:42.718. It observed Failed at the payer at 09:34:42.924. A separate RPC check confirmed both terminal statuses and the restored channel by 09:34:46.686. The 25 ms figure measures hub confirmation only.

This run also verified the v3 signature in Chrome and the CLI. It did not exercise settlement or payout. The [earlier three-node HTTP run](../E2E.md) and [external CLI quorum check](QUORUM_E2E.md) used separate invoices.

To repeat with private testnet nodes, Chrome and FFmpeg, run `npm run browser -- --live-evidence` with simulation and hosted mode unset. This locks and cancels 1 test CKB on Alice’s idle direct channel and replaces the live media. Keep the node panel free of unrelated activity.
