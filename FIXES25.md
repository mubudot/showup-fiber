# Round 25 · Live panel and replay styling

**Pages candidate pending deployment.** [Manifest](docs/release/current.json) · 951,646 bytes · SHA-256 `bd292e55d3fab6f35db022483a363765d9e5de00cb94855d36d9c5878a79e7da`. The [release notes](docs/release/SHIP3.md) retain the previous production digest.

## What changed

- **Action hierarchy.** Both the inactive replay link and the live button used the same lime fill. The live variant now gives the inactive replay link a neutral surface, dark text and an inset outline. The live button keeps its lime fill. Keyboard focus stays visible on both controls. Labels, navigation, selected state and the offline simulation are unchanged.
- **Payment hashes.** The reported horizontal line could not be reproduced in Chrome. Both widths showed two lines of text with a clear gap, no text decoration, border or generated content. The original code block was transparent inside an opaque modal. With the liquidity bar aligned behind the first line, hiding the bar produced byte-identical hash screenshots at 390 × 844, 390 × 720, 1280 × 800 and 1280 × 720. The cause remains unconfirmed.
- **Preventive change.** Deposit and return hashes now have an isolated stacking context, opaque white background, padding, 1.65 line height and explicit decoration reset. Existing wrap-anywhere and selection behavior remain intact. The only runtime file changed is [live/style.css](live/style.css). No backend, worker, payment, rate limit or API changes.

## Browser evidence

Playwright ran Chrome against the saved production build and the staged candidate. Requests were intercepted locally. The repeating hash is synthetic. No testnet transaction was submitted.

| Area | Before | After |
| --- | --- | --- |
| Header at 390 px | [Before](docs/screenshots/ui25/header-before-390.png) | [After](docs/screenshots/ui25/header-after-390.png) |
| Header at 1280 px | [Before](docs/screenshots/ui25/header-before-1280.png) | [After](docs/screenshots/ui25/header-after-1280.png) |
| Panel at 390 px | [Before](docs/screenshots/ui25/panel-before-390.png) | [After](docs/screenshots/ui25/panel-after-390.png) |
| Panel at 1280 px | [Before](docs/screenshots/ui25/panel-before-1280.png) | [After](docs/screenshots/ui25/panel-after-1280.png) |

## Checks and release files

- [Browser tests](tests/public-browser.ts) passed at both widths with isolated RPCs. They now check button fills and focus rings, opaque hash backgrounds, stacking, line spacing and non-overlapping wrapped text. The existing copy checks still pass.
- [Documentation tests](tests/docs.test.ts) check the pending notice in [README](README.md), [video notes](docs/DEMO_VIDEO.md) and the Pages release notes. The submission retains its production verifier link and is checked independently. The initial notice exceeded the README size limit. Shortening it restored the existing limit check.
- TypeScript and both builds passed. Full suite 159/159, docs 13/13 and privacy 3/3. Both disk variants and all eight screenshots passed the privacy scan. Manifest refresh and release staging produced only `dist/pages/index.html` in the Pages directory. No deployment was performed.
