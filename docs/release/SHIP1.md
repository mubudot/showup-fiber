# ShowUp release evidence · 14 December 2026

[Current release and parity](SHIP3.md) · **14 December release** · [Guided workshop](https://showup-fiber.pages.dev/) · [Replay](https://showup-fiber.pages.dev/#replay). Production then served 933,979 bytes, SHA-256 `0af0746fbe9afdb3d5b4275d80ba9b729f3cb8dc00e4ac6774bddc1c9abb2250`. Sections A–C preserve the earlier deployments.

## A · One-click demo

[Open ShowUp](https://showup-fiber.pages.dev/) in a current browser. It starts on the workshop dashboard. Simulated wallets, in-memory SQLite and fresh signing material run in the tab. Reload to reset. This first release had no connected nodes. The current Pages build adds a separate **Live testnet run** panel connected to [the capped service](https://showup-fiber.duckdns.org).

- Built with Node 24 and `npm run build:disk`. The first scan found a dependency contact address and an Emscripten virtual home directory. The build omits contact mailboxes while retaining attribution and relocates that virtual directory.
- `npm run scan:disk` inspects the outer HTML, decompressed JS, CSS and notices, checks SQLite WASM and both fonts against the installed packages and scans printable binary strings. Checks cover email, IP literals, local paths, credential patterns, private links, invoices and unexpected 32-byte hex values. The public curve parameters and SQLite source ID were reviewed. Pattern checks cannot prove absence of all sensitive information.
- Uploaded only the scanned file as `index.html` to a new Cloudflare Pages project. No repository integration or VPS changes. [First deployment](https://2da57215.showup-fiber.pages.dev/) · production GET returned HTTP 200 and matched all 925,243 bytes, SHA-256 `c8ab56ec3b5d3cd7bbc0beb23dccfd22dd1f3c63225a919f6cb155577a006900`.
- Chrome ran the full offline workflow at 390 and 1280 px with zero subrequests, including receipt verification and reload. Reproduce with `npm run browser:disk && npm run scan:disk`.

## B · CKB testnet anchor

[Transaction on the testnet explorer](https://pudge.explorer.nervos.org/transaction/0x0e13946373fb82ecf1537cba8bfad030b7a90cda95513059e535238d314a9cc3) · [Machine-readable record](../anchor.json) · [Direct event](../STORY.md)

- A fresh testnet account received 10,000 test CKB from [faucet](https://faucet.nervos.org/) claim 709699. The sole input came from that grant. An external script using CCC core 1.25.0 verified the testnet genesis and returned both outputs to that account. Output 0 holds 100 test CKB and the 32-byte commitment. The network fee was 992 shannons. No mainnet funds, node keys or private snapshot were used.
- The commitment is SHA-256 of UTF-8 `showup:anchor:v1:<event>:2:<head>` using the public event ID and lowercase checkpoint digest from the direct browser run. Only this digest of the commitment input was added as output data. The ledger and receipts remain private.
- Both RPC endpoints reported **committed** at block 23,384,279, transaction index 2, block time 12:16:13.764 UTC. Run `npm run verify:anchor` to recompute the commitment and check genesis, canonical block by height, transaction, funding cell, exact commitment bytes, fee and output locks on both endpoints. The explorer rate-limited our HTTP check (429). The read-only comparison above trusts the RPC responses. It does not verify the private snapshot, attendance, beneficiary or later ledger history.

## C · Offline replay

[Open Testnet replay](https://showup-fiber.pages.dev/#replay) or select **Testnet replay** in the full disk app or local sandbox. Select a run, press Play, pause, step in either direction or jump to an observation. Dashboard returns to the ongoing simulation. The small guided tour is unchanged.

- The player presents 13 observations from seven archived Fiber payments on 14 December. [Direct payout](../STORY.md) follows one wallet through two seats and an external payout with a simulated camera. [Via Bottle](../../E2E.md) groups HTTP results by ticket. [Missed minimum](../QUORUM_E2E.md) shows how payer recovery lagged hub cancellation.
- Playback advances every four seconds. UTC observations and measured HTTP durations come from the reports. It does not reconstruct unobserved timing, contact a node, prove the reports independently or move funds.
- The scan permits only the seven archived payment hashes in the player in addition to the earlier public constants. Rebuilt, rescanned and uploaded one HTML file. [Replay deployment](https://eec41d42.showup-fiber.pages.dev/#replay) · the production URL returned HTTP 200 and matched all 929,187 bytes, SHA-256 `1dcbd89535eb6e372820df1d494fa4d52ce914776293dc3ecaddb337155d1e4c`.
- Chrome loaded the public replay, went offline, showed Bob’s recorded payment and verified a fresh simulated dashboard signature. Only the initial document was requested. Offline runs at 390 and 1280 px covered all steps, controls, reload and an unchanged signed snapshot after replay.

## First release checks

TypeScript and all 86 isolated tests passed. Chrome passed the simulated server flow and both offline files. The 13 short submission answers still fit 300 characters. Only the static HTML went to Pages. The disposable testnet account stays outside the project. No Git push or public submission.

## D · Public mock anchor

[Second transaction](https://pudge.explorer.nervos.org/transaction/0xd74611e20e9e27fc25fc09c48b85bc48f7c41851532006569e852f4c31dc1fb8) · [Evidence under `mock`](../anchor.json) · [Opening](../story/opening.json) · [Closing](../story/anchored.json)

- Both RPCs reported **committed** in CKB testnet block **23,384,827**, transaction index **6**, at **13:23:53.605 UTC** on 14 December 2026. Output 0 contains exactly `0xfb36bac6a10ed6fb5b2f47bab5c5b6d2c6499906e9d458eac41347b579a06465`. The public mock sequence-2 head is `3f9fe741d7146a340e6dd7d1cdd11ca15013c629ccf16cddaccb40ca1da2bdf1`.
- The external signer used CCC core 1.25.0. Both testnet endpoints confirmed genesis, the live change cell from section B and its ownership before signing. That change at index 1 was the sole input. The first commitment remains intact. The new 100 test CKB output and remaining change both returned to the disposable faucet account. Fee **1,000 shannons**. No app wallet or mainnet funds.
- The mock story starts a fresh simulator and verifies both original heads. It signs a public copy with deterministic synthetic identifiers and proofs, preserving outcomes and fixture times. Anyone can reproduce the signer. The chain binds one canonical signed checkpoint. It cannot establish attendance, signer identity, later history or a visitor’s new session.

With Node 24 and dependencies installed, regenerate and compare offline, then check both archived outputs against both public testnet RPCs.

```sh
npm run story -- --mock
npm run verify -- docs/story/opening.json docs/story/anchored.json --anchor-record docs/anchor.json
npm run verify:anchor
```

Add `--online` to the middle command to check just the mock transaction. For each anchor, the verifier reads the committed funding transaction with `get_transaction` and selects the output spent by the sole input. It subtracts the capacities of outputs 0 and 1 from that input and compares the difference with `feeShannons`. Both the commitment and change lock scripts must match the input lock. These read-only checks trust the blocks and transactions returned by each RPC.

Look for one result per endpoint per anchor. If an endpoint is unavailable, the command continues with a warning. The chain check for that endpoint is incomplete and the fee and locks are **informational only**. The current CLI requires at least one confirmation for each anchor. A mismatch or invalid RPC result fails verification.

## E · Guided release checks

- [Pages deployment](https://4e71d610.showup-fiber.pages.dev/) to the existing `showup-fiber` project. Only the scanned `index.html` was uploaded. The deployment URL and production URL returned HTTP 200 with the exact size and digest above after propagation. A Chrome run at 390 px downloaded that document, went offline and completed the five steps, report, signed download and replay without another request.
- The release scan covered main history, author and committer identities, tracked paths and text, printable strings from 16 media files, the lite tour, and the full bundle including decompressed code, notices, styles and embedded binaries. The frontend permits the seven archived payment hashes and two published transaction hashes in addition to the earlier public constants. Pattern scans have limits. The private direct snapshot, faucet credentials and local review notes stay outside the deployment.
- TypeScript and **90/90** isolated tests passed. Chrome passed the simulated server flow, including the 12-invoice one-page A4 report, and both offline suites at 390 and 1280 px. All 13 short answers fit the 300-character limit. No new live Fiber payments, repository push, public submission or video upload.
