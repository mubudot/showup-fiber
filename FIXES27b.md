# Round 27b · Chinese line breaks

The Pages candidate is staged locally and pending deployment. The changes affect the frontend only. All browser runs used the simulator, offline tour or mocked API responses.

## Chinese layout

Balanced paragraphs made three similarly short lines even when another word fit. Chinese prose now uses pretty wrapping and strict punctuation rules. Short phrases, dates and amounts use nonbreaking spans so the text stays intact when copied. This keeps 本次运行, IP 网段 and 24 小时 together without making whole sentences unbreakable.

Chrome measured the left and right edges of each rendered line with DOM ranges, rounded to CSS pixels. The height was 844px, device scale 1. The ready state used four starts out of 200, with three per hour and six per day on the same network.

| Viewport | Available | Block | Before | After |
| --- | ---: | --- | --- | --- |
| 390 | 325 | Introduction | 258 / 255 / 255 | 303 / 270 / 195 |
| 390 | 325 | Quota | 271 / 265 | 286 / 250 |
| 390 | 325 | Instructions | 284 / 302 / 293 | 297 / 285 / 293 |
| 1280 | 344 | Introduction | 258 / 255 / 255 | 333 / 330 / 105 |
| 1280 | 344 | Quota | 271 / 265 | 331 / 205 |
| 1280 | 344 | Instructions | 284 / 302 / 293 | 342 / 332 / 208 |

[390px dialog](docs/screenshots/r27b/live-zh-390.png) · [1280px dialog](docs/screenshots/r27b/live-zh-1280.png). Both PNGs contain only IHDR, IDAT and IEND chunks.

At both widths I checked the live dialog, verifier and sample result, CKB and tUSD RSVP terms with hold details, guide, tour, and all 17 replay steps across four recordings. This first inspection missed the ticket splits documented in the follow-up below. At 390px the first replay sidebar now ends with “使用 Alice 直连钱包。” Font choice and dynamic text can change wrap positions on other devices.

The Chinese activity rows use a 1.45 line height and the English font stack for the method and arrow. The space from the last visible method text rectangle to the bottom of the scroll area went from −3.2 to 5.6px on mobile and from 1.8 to 9.1px on desktop, matching English.

Tickets and the offline tour display 已开具账单 for Invoice issued. The underlying outcomes, including Received and Locked, signed data, CSV and verifier are unchanged. The tour and create placeholder use Fiber Builders Night in both languages.

## English comparison

Compared against the Round 27 candidate at `c7807cf` using Chrome 157, a fixed clock and repeatable simulator data with `--disable-gpu --num-raster-threads=1`. At each width the 17 views covered dashboard with guide, live panel, verifier input and result, replay, door, RSVP, Alice, Bob, Nova, nodes, minimum, tUSD dashboard, tUSD minimum, tUSD RSVP, tour and tour ticket.

All 4,284 visible element records matched by parent, tag, class, font family, size, weight, line height, tracking, color and text transform. All 30 app PNG pairs were identical on three passes. With the tour in the same browser process as the app, the sticky tour ticket header intermittently differed by 35 pixels on mobile or seven on desktop. A fresh tab alone did not remove that variability.

I ran the tour separately in a fresh Chrome process for each build, waited 400ms after fonts loaded and checked both widths. All four tour pairs matched with a pointer click and again with a DOM click. The independent app and tour comparisons covered all 34 viewport PNG pairs byte for byte, without masks or tolerance.

## Checks and candidate

- Both repositories passed `npm run check`, `npm run build`, `npm run build:tour`, `npm run build:disk`, `npm test` (166/166), `npm run scan:disk`, the documentation and privacy tests, `node tests/i18n-browser.ts` and `node tests/tour.ts`.
- With the configured live API origin, both disk builds passed the privacy scan. The manifest refresh and `npm run release:stage` produced the same `dist/pages/index.html` in both repositories.
- [Pending Pages candidate](docs/release/current.json) · 1,006,029 bytes · SHA-256 `5a259c95facc9680d3cff41c2061ec6630ade345285cddfa2d90eb31b7b864b4`.

## Files

- Live panel — `live/client.js`, `live/style.css`.
- App — `web/style.css`, `web/ui.tsx`, `web/i18n.ts`, `web/guest.tsx`, `web/host.tsx`, `web/replay.tsx`, `web/verify.tsx`.
- Tour — `web/tour.ts`, `web/tour.html`, generated `docs/showup.html`.
- Checks — `tests/i18n-browser.ts`, `tests/i18n.test.ts`.
- Release — `docs/release/SHIP3.md`, `docs/release/current.json`, `docs/release/recut.json` (candidate source only), this report and the two screenshots above.

## Follow-up · word segmentation

Review of the first 27b commits found new splits in the Chinese ticket and RSVP terms (在|线, 手|续费, 枢|纽) and older splits in dashboard, quorum and RSVP notes (可用额|度, 周|五, 840|分钟, 0|tUSD).

- `prose()` (`web/ui.tsx`) and `keepUnits` (`live/client.js`) now segment Chinese with `Intl.Segmenter('zh', { granularity: 'word' })` and keep each multi-character Han word on one line. Compounds ICU splits (在线, 手续费, 额度), dates and number + unit pairs are protected first. Browsers without `Intl.Segmenter` fall back to the previous phrase list. The spans add no characters to copied text and do not alter underlying data.
- A `Note` wrapper applies the same treatment to Chinese `<small>` notes on the dashboard, liquidity, timeline, RSVP and verifier, and the quorum paragraphs use `prose()`.
- Stray Latin spaces were removed from the Chinese copy (归入工作坊基金, sentence joins in the hold details).
- At 390px and 1280px, `tests/i18n-browser.ts` checks line breaks against the full paragraph text, independently of the spans. It covers both asset dashboards, quorum, the mocked live dialog, expanded Alice, Bob and Nova tickets, RSVP, verification and all 17 replay steps. It also checks the fallback with `Intl.Segmenter` disabled.
- Both [390px](docs/screenshots/r27b/live-zh-390.png) and [1280px](docs/screenshots/r27b/live-zh-1280.png) screenshots were refreshed. The Chinese introduction now measures 303 / 270 / 195px on mobile and 333 / 330 / 105px on desktop.
- English matched `c7807cf` across 76 view comparisons and 8,492 computed-style records. The first PNG pass differed at seven pixels in the mobile live panel and 37 in the desktop verification result. Paired Chrome captures with fixed simulator data, a 400ms wait after font readiness and `--disable-gpu --num-raster-threads=1 --disable-partial-raster` matched all 42 PNG pairs byte for byte without masks or tolerance.
- Both repositories passed `npm run check`, `npm run build`, `npm run build:tour`, `npm test` (166/166), `node --test tests/docs.test.ts` (13/13), `node tests/i18n-browser.ts`, `node tests/tour.ts`, and the default and live-origin disk builds and privacy scans. Both local Pages staging runs produced the same file.
- [Pending Pages candidate](docs/release/current.json) · 1,006,953 bytes · SHA-256 `05aa2e581593d249dcc30f812fff092f17b196b13a755c0217dad719077201a3`.

## Follow-up 2 · summary copy and layout

The Chinese hold-details summary now renders one translated string. The previous word spans became separate flex items, adding gaps and two newlines to the selection. At 390px and 1280px, the browser checks the rendered and selected text against `Fiber 冻结详情` on Alice, Bob, Nova and both RSVP pages. It also rejects any `.phrase` with a flex or grid parent. Both Chinese word lists now protect 链上. The table above reflects the measured 1280px introduction.

English matched `c7807cf` across 8,492 style records and 42 byte-identical viewport PNG pairs. Both trees passed 166/166 tests, type checking, builds, browser checks and privacy scans. The offline tour stayed unchanged.

[Pending Pages candidate](docs/release/current.json) · 1,006,988 bytes · SHA-256 `b9c24d2637d9fe35c647b178986abbc532b5e4c77aefb49906a2fbdc42342536`.
