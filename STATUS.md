# Local build log

- Read the decision, both reviews and the hold-invoice spike. Checked all three local nodes and ready channels.
- Wrote the pitch, operating rules and trust boundaries. Using Node 24, TypeScript and SQLite. The hub retains settled forfeits for manual payout.
- Implemented the SQLite engine, per-ticket reconciliation, private links, ledger and filtered node API. Verified a live hash-only invoice opened and cancellation completed. Type checking passed.
- Built all six screens, including the invoice QR, CLI command, scanner fallback and private dashboard. Inspected desktop and phone layouts in local Chrome. Browser wallet needs an already connected fiber-js instance.
- Six unit tests passed. Live HTTP test verified both channel legs, payer outcomes, hub balances and the public ledger. Alice refunded, Bob settled via Bottle. See E2E.md.
- W3 passed at 27h and 75h including grace. Both reached Received and were immediately cancelled, with Bob’s balance restored. Results in the sibling spike/LONG_HOLD.md.
- Fixed seat accounting after withdrawal and guarded the watcher against querying a demo payment during send. Nine unit tests and TypeScript passed.
- Chrome exercised all six screens at 390 px with an actual ticket rendered into a simulated camera stream. A live direct hold refunded. Physical camera and funded browser wallet remain untested.
- Verified fnn-cli on Alice with the engine stopped. Reopening the database recovered Received, and a second restart completed a pending check-in refund. All three nodes finished with zero active TLCs.
