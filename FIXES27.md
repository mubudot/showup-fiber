# Round 27 · Chinese typography

## Baseline and decisions before editing

Chrome 157 on Linux, DPR 1, 390 × 844 and 1280 × 844 CSS pixels, English and Simplified Chinese. I rendered the seeded dashboard and its five-step guide, the idle live dialog with mock health data, RSVP, door, verification before and after loading the sample, replay and the standalone tour. The clock and time zone were fixed. No node was contacted.

I measured ink with Canvas TextMetrics using each element's computed font, with H for capitals, x for x-height and 国, 嘉 and 测 for CJK. I measured line widths with DOM ranges and controls with their bounding rectangles. These are local measurements. System CJK fonts vary.

- At 28.8px/700 the live title measured 21px for H, 15px for x and 27–28px for the Chinese glyphs. The Chinese line was actually shorter (200 vs 205px), but its line box was 41 vs 36px high.
- At 22px/700 the guest and ledger heading style measured 15/11/22px for H/x/国. The guest heading occupied 149px in Chinese and 151px in English. The 20px metric titles measured 14/10/19px. The tour's 23px headings measured 17/13/23px.
- At 16px the dialog body measured 11/8/15–17px. At 390px the first two Chinese lines used 323 and 320 of 325px, leaving little breathing room. The paragraph used three lines in Chinese and four in English at both widths. The 650-weight quota message took two lines in Chinese at both widths vs three and two in English.
- On mobile the same Latin event name wrapped after “Builders” only in Chinese. The Chinese tracking rule widened the 38px title from 322px to about 353px in a 351px column. This affected the dashboard, RSVP and door. On desktop it measured 529 vs 484px. Verify and replay used 32/46px headings with 31/43px Chinese ink vs 22/33px capitals.
- The role links occupied two Chinese rows vs three English rows at 390px and one each at 1280px. Links were 39px high. The live entry measured 111 × 44 and 142 × 44px in Chinese vs 120 × 44 and 152 × 44px in English. The mobile primary dialog action measured 325 × 44px in both. No horizontal overflow. Keep the control geometry.
- The seeded fund appeared in English on the dashboard and in RSVP terms. Other seeded examples include a Taipei venue, a minimum group and simulated stable deposit titles. Translate the display labels only. Preserve the event name Fiber Builders Night, user data, signatures, aliases, identifiers and raw RPC values.

## Chosen scale

All sizes are CSS pixels. Keep the root at 16px and use only installed CJK fonts after the existing Latin faces.

| Role | Chinese target |
| --- | --- |
| h1 | 34–50 at 4.5vw, 650/1.2. Verify, replay and tour 28–40 at 3.5vw (tour 6vw). Keep compact dialog and print variants distinct. |
| h2, legend | 19px, 600/1.3, normal tracking. Metrics and door count 18px, live title 24px, tour headings 20px. Retain the larger ticket title. |
| h3 | No h3 rendered in the sampled views. Leave unchanged. |
| Body and guide | 15px/1.6, paragraphs 1.65. Keep the 14px phone guide, use 15px on desktop. Use 500 for the dialog quota message. |
| Small | Keep 13px, allow 1.6 line height for notes. Keep compact header text and 16px form inputs. |
| Actions | Keep 13–14px navigation and regular controls. Use 500 for secondary labels and 600 for primary actions. Set large primary labels to 15px, retain the compact phone live entry. Keep existing minimum heights. |
| Eyebrow, mono, numbers | Keep 11px and existing tracking for the main labels, soften the stat label weight to 500. Preserve amount sizes, units, hashes and the tour's 13px stat labels. |

## Results

- Chinese headings now use local fallbacks after the Latin faces. At 390px the event name fits on one line at 315px. At 1280px it spans 464px. The dialog title measures 23px of ink for 国 and its 31.2px line height leaves space above and below the glyphs. The guest and ledger headings measure 19px for 国. The tour uses 20px section headings.
- The dialog introduction now wraps to three lines measuring 258, 255 and 255px at each width. Balanced wrapping also keeps the seat count together and removes a single-character last line from the verification instructions. Chinese navigation remains at two rows on mobile and one on desktop. Both live controls retain their 44px minimum height. All 32 language, width and view combinations fit without horizontal scrolling.
- “Workshop fund” displays as “工作坊基金” on the seeded workshops. The same display helper covers terms, confirmations, receipts and report headings. Sample minimum and stable deposit names and the Taipei venue also switch languages. The labels are selected using the four initial workshop IDs. New events with identical text keep their original names. The signed ledger, export data and archived payments are unchanged.
- In a first comparison the dimmed background of the 390px English dialog differed at seven pixels. Both builds were then rendered in Chrome with `--disable-gpu --num-raster-threads=1` to control compositing. All 16 English viewport PNG pairs were byte-identical, with no masks or tolerance. The comparison covered the dashboard with guide, live panel, RSVP, door, verification input and sample result, replay and tour at both widths. All 1,778 rendered element records matched by tag, class, parent and computed family, size, weight, line height, tracking and color. Ledger entries were compared without assuming the order of random payment hashes.
- [Browser regression](tests/i18n-browser.ts) pins 15 English computed styles per width, including after switching back from Chinese. It also checks the Chinese fund heading, title line count and navigation rows. [Locale tests](tests/i18n.test.ts) protect user-entered names. All four sample workshops were checked at both widths, including switching the stable minimum back to English.
- `npm run check`, `npm run build`, `npm run build:disk`, `npm test` (166/166), `npm run scan:disk`, `node tests/i18n-browser.ts` and `node tests/tour.ts` passed. The offline tour made zero subrequests. The updated tour was generated with `npm run build:tour`. The release metadata tracks the new candidate separately from the original recording.
- The HTML privacy scan matched a random address-like sequence in compressed base64 at gzip levels 9 and 8. The decoded script, CSS and notices passed separately. Level 7 passes both scans with the original rules and adds no font assets. The [staged Pages candidate](docs/release/current.json) is 1,003,985 bytes (+1,713), pending deployment. No backend, rate limit or payment changes.

## Screenshots

[All PNGs](docs/screenshots/r27/) use 844px viewport height. The fund images are element crops. All 24 files passed the media scan and contain no text metadata.

| View | Language | Width | Before | After |
| --- | --- | ---: | --- | --- |
| Dashboard | zh | 390 | [before](docs/screenshots/r27/before-dashboard-zh-390.png) | [after](docs/screenshots/r27/after-dashboard-zh-390.png) |
| Dashboard | zh | 1280 | [before](docs/screenshots/r27/before-dashboard-zh-1280.png) | [after](docs/screenshots/r27/after-dashboard-zh-1280.png) |
| Dashboard | en | 390 | [before](docs/screenshots/r27/before-dashboard-en-390.png) | [after](docs/screenshots/r27/after-dashboard-en-390.png) |
| Dashboard | en | 1280 | [before](docs/screenshots/r27/before-dashboard-en-1280.png) | [after](docs/screenshots/r27/after-dashboard-en-1280.png) |
| Live | zh | 390 | [before](docs/screenshots/r27/before-live-zh-390.png) | [after](docs/screenshots/r27/after-live-zh-390.png) |
| Live | zh | 1280 | [before](docs/screenshots/r27/before-live-zh-1280.png) | [after](docs/screenshots/r27/after-live-zh-1280.png) |
| Live | en | 390 | [before](docs/screenshots/r27/before-live-en-390.png) | [after](docs/screenshots/r27/after-live-en-390.png) |
| Live | en | 1280 | [before](docs/screenshots/r27/before-live-en-1280.png) | [after](docs/screenshots/r27/after-live-en-1280.png) |
| Fund | zh | 390 | [before](docs/screenshots/r27/before-fund-zh-390.png) | [after](docs/screenshots/r27/after-fund-zh-390.png) |
| Fund | zh | 1280 | [before](docs/screenshots/r27/before-fund-zh-1280.png) | [after](docs/screenshots/r27/after-fund-zh-1280.png) |
| Tour | zh | 390 | [before](docs/screenshots/r27/before-tour-zh-390.png) | [after](docs/screenshots/r27/after-tour-zh-390.png) |
| Tour | zh | 1280 | [before](docs/screenshots/r27/before-tour-zh-1280.png) | [after](docs/screenshots/r27/after-tour-zh-1280.png) |
