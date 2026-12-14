# ShowUp on Cloudflare Pages · 15 December 2026

[Production](https://showup-fiber.pages.dev/) · [Deployment 4f019cb5](https://4f019cb5.showup-fiber.pages.dev/) · [Verify a ledger](https://showup-fiber.pages.dev/#verify)

The production parity check returned 940,367 bytes, SHA-256 `960d36672c41e0d7acc46e1b9c61dc61433adc1f570421481fe21eaa1c03f2b1`. `npm run release:check` exited 0 with **in sync**. The HTTP 200 response matched the local disk build and all seven [manifest](current.json) markers for the verifier, report, time zone and simulated tUSD. Only the scanned `index.html` went to the existing `showup-fiber` project on `main`. Payments run in the browser simulator.

The [previous deployment](https://4e71d610.showup-fiber.pages.dev/) remains available for rollback. The [earlier release](SHIP1.md) was 933,979 bytes, SHA-256 `0af0746fbe9afdb3d5b4275d80ba9b729f3cb8dc00e4ac6774bddc1c9abb2250`. Before publication, the comparison exited 1 with all seven markers missing.

## Reproduce the release

Use Node 24 with the locked dependencies and installed Chrome. From the repository root run the following.

```sh
npm ci
npm run check
npm test
npm run browser:disk
npm run release:stage
npm run release:check
```

Staging rebuilds and scans the disk file, requires the pinned manifest and writes only `dist/pages/index.html`. Additional files in that directory stop staging. For a deliberate candidate change, review the code and browser results, then run `npm run build:disk && npm run scan:disk && node tests/release.ts --refresh` and review the manifest diff and this note together.

The disk suite passed in Chrome at 390 and 1280 px. A second run used the production URL with only document GETs allowed. At each width, both runs completed the five steps and checked the signed A4 report with attendance, attendee returns and the Taipei close time. At `#verify` the public example matched the bundled testnet output. Adding one to the deposit failed the signature and removed the match. Both widths also exercised a 5 tUSD lock, door release, routed forfeit, simulated payout, minimum cancellation, CSV, signed v4 report, offline verification and custom event creation. Both widths had zero subrequests. The outer HTML, unpacked code, CSS, notices and embedded binaries passed the disk scan. The page retains `default-src 'none'`.

The parity command rebuilds, checks the local manifest, then performs one read-only production GET. It checks the exact bytes and SHA-256 and searches the decompressed JavaScript for each required feature. A difference, redirect, invalid bundle or unavailable host exits nonzero. The last successful comparison writes the two digests to ignored `dist/parity.json` outside the deploy directory. Run `node --test tests/docs.test.ts` after comparison to catch outdated hosted notices for this build. The production hash identifies the deployed artifact. It does not encode a Git commit count.

## Future deployments after approval

Re-run staging on the reviewed revision. Use a preauthenticated Wrangler installation for the existing project. The directory must contain just the reviewed index file.

```sh
npm run release:stage &&
wrangler pages deploy dist/pages --project-name showup-fiber --branch main &&
npm run release:check
```

Require `in sync` and check the public verifier and report at both widths. Record production evidence here, replace stale hosted-version notices, rerun the docs tests and retain the previous deployment for rollback. Video hosting and publishing the repository are separate decisions.
