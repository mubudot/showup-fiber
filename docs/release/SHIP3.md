# Pages release candidate · awaiting operator approval

[Production](https://showup-fiber.pages.dev/) still serves the [earlier release](SHIP1.md). The read-only parity check returned 933,979 bytes, SHA-256 `0af0746fbe9afdb3d5b4275d80ba9b729f3cb8dc00e4ac6774bddc1c9abb2250`. It exited 1 because the hosted bundle lacks all seven markers, including the local verifier, attendance report and simulated tUSD demo. No release has been made.

## Reproduce the candidate

Use Node 24 with the locked dependencies and installed Chrome. From the repository root run the following.

```sh
npm ci
npm run check
npm test
npm run browser:disk
npm run release:stage
npm run release:check
```

The [manifest](current.json) pins **940,087 bytes**, SHA-256 `11ec8278127ec6ca978eb3a346c2543c0e9d07572c7a3e57e80aa0bbfbaaf46f`. Staging rebuilds and scans the disk file, requires this exact manifest and writes only `dist/pages/index.html`. Additional files in that directory stop staging. For a deliberate candidate change, review the code and browser results, then run `npm run build:disk && npm run scan:disk && node tests/release.ts --refresh` and review the manifest diff and this note together.

Chrome at 390 and 1280 px ran the five steps and checked the signed A4 report with attendance, attendee returns and the Taipei close time. At `#verify` the public example matched the bundled testnet output. Adding one to the deposit failed the signature and removed the match. Both widths also exercised a 5 tUSD lock, door release, routed forfeit, simulated payout, minimum cancellation, CSV, signed v4 report, offline verification and custom event creation. Both widths had zero subrequests. The outer HTML, unpacked code, CSS, notices and embedded binaries passed the disk scan. The page retains `default-src 'none'`.

The parity command rebuilds, checks the local manifest, then performs one read-only production GET. It checks the exact bytes and SHA-256 and searches the decompressed JavaScript for each required feature. A difference, redirect, invalid bundle or unavailable host exits nonzero. The last successful comparison writes the two digests to ignored `dist/parity.json` outside the deploy directory. Run `node --test tests/docs.test.ts` after comparison to catch outdated hosted notices for this build. The production hash identifies the deployed artifact. It does not encode a Git commit count.

## Only after approval

Re-run staging on the reviewed revision. Use a preauthenticated Wrangler installation for the existing project. The directory must contain just the reviewed index file.

```sh
npm run release:stage &&
wrangler pages deploy dist/pages --project-name showup-fiber --branch main
npm run release:check
```

Require `in sync` and check the public verifier and report at both widths. Record production evidence here, replace stale hosted-version notices, rerun the docs tests and retain the previous deployment for rollback. Video hosting and publishing the repository are separate decisions.
