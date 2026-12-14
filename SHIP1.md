# ShowUp release evidence · 14 December 2026

## A · One-click demo

[Open ShowUp](https://showup-fiber.pages.dev/) in a current browser. It starts on the workshop dashboard. Simulated wallets, in-memory SQLite and fresh signing material run in the tab. Reload to reset. No hosted node, payment API or live wallet access.

- Built with Node 24 and `npm run build:disk`. The first scan found a dependency contact address and an Emscripten virtual home directory. The build omits contact mailboxes while retaining attribution and relocates that virtual directory.
- `npm run scan:disk` inspects the outer HTML, decompressed JS, CSS and notices, checks SQLite WASM and both fonts against the installed packages and scans printable binary strings. Checks cover email, IP literals, local paths, credential patterns, private links, invoices and unexpected 32-byte hex values. The public curve parameters and SQLite source ID were reviewed. Pattern checks cannot prove absence of all sensitive information.
- Uploaded only the scanned file as `index.html` to a new Cloudflare Pages project. No repository integration or VPS changes. [First deployment](https://2da57215.showup-fiber.pages.dev/) · production GET returned HTTP 200 and matched all 925,243 bytes, SHA-256 `c8ab56ec3b5d3cd7bbc0beb23dccfd22dd1f3c63225a919f6cb155577a006900`.
- Chrome ran the full offline workflow at 390 and 1280 px with zero subrequests, including receipt verification and reload. Reproduce with `npm run browser:disk && npm run scan:disk`.

## B · CKB testnet anchor

[Transaction on the testnet explorer](https://pudge.explorer.nervos.org/transaction/0x0e13946373fb82ecf1537cba8bfad030b7a90cda95513059e535238d314a9cc3) · [Machine-readable record](docs/anchor.json) · [Direct event](docs/STORY.md)

- A fresh testnet account received 10,000 test CKB from [faucet](https://faucet.nervos.org/) claim 709699. The sole input came from that grant. An external script using CCC core 1.25.0 verified the testnet genesis and returned both outputs to that account. Output 0 holds 100 test CKB and the 32-byte commitment. The network fee was 992 shannons. No mainnet funds, node keys or private snapshot were used.
- The commitment is SHA-256 of UTF-8 `showup:anchor:v1:<event>:2:<head>` using the public event ID and lowercase checkpoint digest from the direct browser run. Only this digest of the commitment input was added as output data. The ledger and receipts remain private.
- Both RPC endpoints reported **committed** at block 23,384,279, transaction index 2, block time 12:16:13.764 UTC. Run `npm run verify:anchor` to recompute the commitment and check genesis, canonical block by height, transaction, funding reference and exact output data on both endpoints. The explorer rate-limited our HTTP check (429). The read-only comparison above trusts the RPC responses. It does not verify the private snapshot, attendance, beneficiary or later ledger history.

## C · Offline replay

[Open Testnet replay](https://showup-fiber.pages.dev/#replay) or select **Testnet replay** in the full disk app or local sandbox. Select a run, press Play, pause, step in either direction or jump to an observation. Dashboard returns to the ongoing simulation. The small guided tour is unchanged.

- The player presents 13 observations from seven archived Fiber payments on 14 December. [Direct payout](docs/STORY.md) follows one wallet through two seats and an external payout with a simulated camera. [Via Bottle](E2E.md) groups HTTP results by ticket. [Missed minimum](docs/QUORUM_E2E.md) shows how payer recovery lagged hub cancellation.
- Playback advances every four seconds. UTC observations and measured HTTP durations come from the reports. It does not reconstruct unobserved timing, contact a node, prove the reports independently or move funds.
- The scan permits only the seven archived payment hashes in the player in addition to the earlier public constants. Rebuilt, rescanned and uploaded one HTML file. [Replay deployment](https://eec41d42.showup-fiber.pages.dev/#replay) · the production URL returned HTTP 200 and matched all 929,187 bytes, SHA-256 `1dcbd89535eb6e372820df1d494fa4d52ce914776293dc3ecaddb337155d1e4c`.
- Chrome loaded the public replay, went offline, showed Bob’s recorded payment and verified a fresh simulated dashboard signature. Only the initial document was requested. Offline runs at 390 and 1280 px covered all steps, controls, reload and an unchanged signed snapshot after replay.

## Release checks

TypeScript and all 86 isolated tests passed. Chrome passed the simulated server flow and both offline files. The 13 short submission answers still fit 300 characters. Only the static HTML went to Pages. The disposable testnet account stays outside the project. No Git push or public submission.

The privacy review covers the release branch and uploaded artifact. Existing local review notes and orchestration checkpoints are outside the release and must stay private.
