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
- Both RPC endpoints reported **committed** at block 23,384,279, transaction index 2, block time 12:16:13.764 UTC. Run `npm run verify:anchor` to recompute the commitment and check genesis, canonical block by height, transaction, funding reference and exact output data on both endpoints. This read-only comparison trusts the RPC responses. It does not verify the private snapshot, attendance, beneficiary or later ledger history.
