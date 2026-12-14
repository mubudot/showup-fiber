# Who can do what?

> worst an organiser can do is keep one deposit; if we vanish, everyone is refunded automatically.

**Scope.** One deposit per ticket, plus any routing fee on a successful payment. The fail-safe concerns unsettled holds whose secrets have never been released. A dead app cannot initiate settlement. Expiry returns the funds through Fiber's normal channel resolution. Keep nodes online and monitored. An offline node can mean a force-close, chain fees and a delay. A completed settlement cannot be reversed this way.

**Door staff.** The organiser can refuse to scan, or check someone in who stayed home. Software cannot prove physical attendance. The engine accepts scans until close, and only permits close from the scheduled end. The immutable forfeit designation is visible before RSVP. The hub receives all forfeits and must be trusted to pay the named fund manually.

**Engine.** ShowUp holds the preimages, never the organiser. For each invoice the engine generates 32 random bytes and gives the hub only their SHA-256 hash. Only settlement releases the secret to the hub. The engine and hub share an operator in this demo. A malicious operator or a compromised host could settle any live hold. AES-256-GCM protects preimages against a database-only leak. Keep the local encryption key separate from database backups. Losing it prevents settlement. Preserve both across restarts.

**Clocks.** RSVP is free. The confirm window opens 24h before start by default (maximum 72h). At invoice creation use the larger of 160 minutes and the time remaining until event end + 2h, rounded up to seconds. Set expiry in seconds and final_expiry_delta in milliseconds. The latter is relative to payment, so the actual TLC deadline can differ. An invoice can expire before a TLC. No new settlements should start after the hold deadline. Long routes can fail or lock scarce third-party liquidity.

**Links and privacy.** Treat private links as bearer credentials. A stolen organiser link grants door and close access. A stolen guest link permits withdrawal before start. The door QR is separate from the guest credential. Ledger payment_hash, status and check-in time can be correlated with wallet records. The ledger is an operator assertion, not an independent proof. Do not enter personal information. Use aliases and keep links out of shared screenshots.

**Local testnet only.** Keep RPC private. Anyone with local app access can create events, use the shared demo funds and inspect channel totals. Free RSVPs can exhaust seats. This prototype assumes trusted local users and a single engine process. It lacks production abuse controls, account recovery and a separate payout service.
