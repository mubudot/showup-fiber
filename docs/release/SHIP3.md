# ShowUp on Cloudflare Pages · 16 December 2026

[Production](https://showup-fiber.pages.dev/) · [Live testnet backend](https://showup-fiber.duckdns.org) · [Verify a ledger](https://showup-fiber.pages.dev/#verify)

**Pending deployment.** The hosted page predates the local UI update. The [staged candidate](current.json) adds an English / Simplified Chinese (`EN / 中文`) frontend toggle across the simulation, Live testnet run panel, verifier, replay and offline tour, builds the live panel’s per-network quota text dynamically from `/api/health`, keeps English as the default and preserves the Round 25 replay/hash styling. The candidate refines Chinese typography and line breaks, localizes sample workshop and ticket labels, and keeps the event name consistent across languages. It is 1,006,029 bytes, SHA-256 `5a259c95facc9680d3cff41c2061ec6630ade345285cddfa2d90eb31b7b864b4`.

The [backend update](../../FIXES25.md#daily-live-run-cap) raises the daily site limit to 200 starts. The separate stop at 20 settlement attempts per UTC day remains. The panel reads the installed limit from `/api/health`. Staging Pages alone does not change it.

The Pages build with the optional **Live testnet run** button is deployed. The last production parity check returned 951,156 bytes, SHA-256 `f2d9412abeafd96cb30187d829dae26147e680c2c3a8f56d86c1de92e6c70b5a`. With the API origin exported, `npm run release:check` reported **in sync**. HTTP 200, the full digest and all seven feature markers matched the previous build. This read-only check covers the Pages file. It does not contact the payment service.

The [previous deployment](https://3a80c9cd.showup-fiber.pages.dev/) served 940,571 bytes, SHA-256 `48c483ae7adb4adbbfc9708e169afb0db42110d64ac5a7c6617ab9bce5d03494`. The [earlier build](https://4f019cb5.showup-fiber.pages.dev/) served 940,367 bytes.

## Pages build with optional live testnet run

[Pages](https://showup-fiber.pages.dev/) opens in simulation. **Live testnet run** opens a separate panel that calls [the public backend](https://showup-fiber.duckdns.org). The operator runs the payer and hub and controls settlement. No guest wallet is connected. Deposits in the panel use testnet CKB only. The tUSD demo stays simulated. Replay includes a recorded direct testnet tUSD run.

With Node 24, locked dependencies and Chrome installed, check the default offline build first.

```sh
unset SHOWUP_API_ORIGIN
npm ci
npm run check
npm test
npm run browser:disk
export SHOWUP_API_ORIGIN=https://showup-fiber.duckdns.org
npm run build:disk
npm run scan:disk
npm run release:stage
```

Only the configured origin is allowed by `connect-src`. The simulation needs no live connection. For the offline file or backend bundle, unset `SHOWUP_API_ORIGIN` and rebuild.

## Previous production checks

The full disk suite passed offline in Chrome at 390 and 1280 px with zero subrequests. It covered the five steps, signed A4 reports, CKB and tUSD flows, CSV, minimum cancellation and offline verification. The outer HTML, unpacked code, CSS, notices and embedded binaries passed the privacy scan.

In the production browser the embedded payload matched the local build. The five-step guide completed at 390 px. At both 390 and 1280 px the report fit the viewport and the public example passed eight checks at `#verify`. Increasing its deposit by one caused signature failure and cleared the testnet match.

The parity command rebuilds, checks the local manifest, then performs one read-only production GET. It checks the exact bytes and SHA-256 and searches the decompressed JavaScript for each required feature. A difference, redirect, invalid bundle or unavailable host exits nonzero. The last successful comparison writes the two digests to ignored `dist/parity.json` outside the deploy directory. Run `node --test tests/docs.test.ts` after comparison to catch outdated hosted notices for this build. The production hash identifies the deployed artifact. It does not encode a Git commit count.

## Future deployments after approval

For an approved candidate change, build and scan as above. With the same origin exported, run `node tests/release.ts --refresh` to update the manifest and stage the file. Review the manifest diff and confirm the directory contains only `dist/pages/index.html`. Staging and parity both rebuild the page, so keep the origin exported for both. Use a preauthenticated Wrangler installation for the existing project.

```sh
export SHOWUP_API_ORIGIN=https://showup-fiber.duckdns.org
npm run release:stage &&
wrangler pages deploy dist/pages --project-name showup-fiber --branch main &&
npm run release:check
```

Require `in sync` and check the public verifier and report at both widths. Record production evidence here, replace stale hosted-version notices, rerun the docs tests and retain the previous deployment for rollback.
