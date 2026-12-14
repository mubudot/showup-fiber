# Pages release candidate · awaiting operator approval

[Production](https://showup-fiber.pages.dev/) still serves the [earlier release](SHIP1.md). The read-only parity check returned 933,979 bytes, SHA-256 `0af0746fbe9afdb3d5b4275d80ba9b729f3cb8dc00e4ac6774bddc1c9abb2250`. It exited 1 because the hosted bundle lacks the local verifier and attendance report. No release has been made.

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

The [manifest](current.json) pins **937,687 bytes**, SHA-256 `5250ce4d09ba966a4e8bd2a9901e646e5e1573713c815d71a88be8e281aa3a4e`. Staging rebuilds and scans the disk file, requires this exact manifest and writes only `dist/pages/index.html`. Additional files in that directory stop staging. For a deliberate candidate change, review the code and browser results, then run `npm run build:disk && npm run scan:disk && node tests/release.ts --refresh` and review the manifest diff and this note together.

Chrome at 390 and 1280 px ran the five steps and checked the signed A4 report with attendance, attendee returns and the Taipei close time. At `#verify` the public example matched the bundled testnet output. Adding one to the deposit failed the signature and removed the match. Both widths had zero subrequests. The outer HTML, unpacked code, CSS, notices and embedded binaries passed the disk scan. The page retains `default-src 'none'`.

The parity command rebuilds, checks the local manifest, then performs one read-only production GET. It checks the exact bytes and SHA-256 and searches the decompressed JavaScript for each required feature. A difference, redirect, invalid bundle or unavailable host exits nonzero. The production hash identifies the deployed artifact. It does not encode a Git commit count.

## Only after approval

Re-run staging on the reviewed revision. Use a preauthenticated Wrangler installation for the existing project. The directory must contain just the reviewed index file.

```sh
npm run release:stage &&
wrangler pages deploy dist/pages --project-name showup-fiber --branch main
npm run release:check
```

Require `in sync` and check the public verifier and report at both widths. Record production evidence, replace stale hosted-version notices and retain the previous deployment for rollback. Video hosting and publishing the repository are separate decisions.
