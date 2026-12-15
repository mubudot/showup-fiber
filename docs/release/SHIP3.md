# ShowUp on Cloudflare Pages · 15 December 2026

[Production](https://showup-fiber.pages.dev/) · [Deployment 3a80c9cd](https://3a80c9cd.showup-fiber.pages.dev/) · [Verify a ledger](https://showup-fiber.pages.dev/#verify)

The production parity check returned 940,571 bytes, SHA-256 `48c483ae7adb4adbbfc9708e169afb0db42110d64ac5a7c6617ab9bce5d03494`. `npm run release:check` exited 0 with **in sync**. The HTTP 200 response matched the local disk build and all seven [manifest](current.json) markers for the verifier, report, time zone and simulated tUSD. Only the scanned `index.html` went to the existing `showup-fiber` project on `main`. Payments run in the browser simulator.

The [previous deployment](https://4f019cb5.showup-fiber.pages.dev/) remains available for rollback. Its 940,367-byte build had SHA-256 `960d36672c41e0d7acc46e1b9c61dc61433adc1f570421481fe21eaa1c03f2b1`.

## Local changes since deployment

The manifest describes the deployed file. A subsequent read-only GET matched its bytes, hash and seven markers. The current local build adds direct testnet tUSD replay and v4 verification. It has not been deployed. Expect a digest difference if comparing the new build to this deployment.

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

The full disk suite passed offline in Chrome at 390 and 1280 px with zero subrequests. It covered the five steps, signed A4 reports, CKB and tUSD flows, CSV, minimum cancellation and offline verification. The outer HTML, unpacked code, CSS, notices and embedded binaries passed the privacy scan.

In the production browser the embedded payload matched the local build. The five-step guide completed at 390 px. At both 390 and 1280 px the report fit the viewport and the public example passed eight checks at `#verify`. Increasing its deposit by one caused signature failure and cleared the testnet match.

The parity command rebuilds, checks the local manifest, then performs one read-only production GET. It checks the exact bytes and SHA-256 and searches the decompressed JavaScript for each required feature. A difference, redirect, invalid bundle or unavailable host exits nonzero. The last successful comparison writes the two digests to ignored `dist/parity.json` outside the deploy directory. Run `node --test tests/docs.test.ts` after comparison to catch outdated hosted notices for this build. The production hash identifies the deployed artifact. It does not encode a Git commit count.

## Future deployments after approval

Re-run staging on the reviewed revision. Use a preauthenticated Wrangler installation for the existing project. The directory must contain just the reviewed index file.

```sh
npm run release:stage &&
wrangler pages deploy dist/pages --project-name showup-fiber --branch main &&
npm run release:check
```

Require `in sync` and check the public verifier and report at both widths. Record production evidence here, replace stale hosted-version notices, rerun the docs tests and retain the previous deployment for rollback. Video hosting and publishing the repository are separate decisions.
