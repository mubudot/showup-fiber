# Round 26 · English / Simplified Chinese (`zh-CN`) bilingual frontend

**Pages candidate pending deployment.** [Manifest](docs/release/current.json) · 1,002,272 bytes · SHA-256 `fa43fcbbf331765c7ad085dd0206cc8dbe4ddcbbc9786478f5cb8fd427e106d5`. The [release notes](docs/release/SHIP3.md) retain the previous production digest.

## Backend and non-frontend scope statement

No backend, engine, payment, ledger, live-worker, rate-limit, HTTP server, route or page-structure file was changed. `server.ts`, `engine.ts`, `dispatch.ts`, `fiber.ts`, `payment.ts`, `ledger.ts`, `checkpoint.ts`, `assets.ts`, `runtime.ts`, `verify-ledger.ts`, `live/http.ts`, `live/run.ts`, `live/start.ts`, `live/resolve.ts` and `live/page.ts` are untouched. All backend error and rate-limit messages are translated in the frontend with fallback to the original string for unknown messages.

## i18n architecture

- **Zero-dependency typed layer** in [web/i18n.ts](web/i18n.ts): exports `en` (`as const`), `zh` (`Record<keyof typeof en, string>`), `t(key, params, lang)`, `useLang()`, `useI18n()`, `setLang()`, `resolveLang()`, `translateBackendMessage()`, and role/status/release/money label helpers.
- **Language resolution precedence**: URL query (`?lang=zh` / `?lang=en`, case-insensitive, supports `zh-*` / `en-*`) > `localStorage.getItem("showup.lang")` > `navigator.languages` / `navigator.language` (first matching `zh*` → `zh`, `en*` → `en`) > default `en`.
- **In-place switching**: `useSyncExternalStore` re-renders React views synchronously without reloading, losing in-progress simulation state, or changing `location.hash`. `applyDocumentLang()` updates `<html lang="en">` / `<html lang="zh-CN">`, `document.title`, and the disk build's third-party notices summary. When an explicit `?lang=` query parameter is present, switching updates it via `history.replaceState` while preserving `location.hash` so a subsequent reload keeps the user's choice. `localStorage` is accessed only inside `try` via a `store()` helper (both in `web/i18n.ts` and `web/tour.ts`) so blocked storage (`SecurityError`) never crashes module init on `file://` or `https://`.
- **Header toggle**: compact `EN / 中文` toggle in `<nav>` ([web/main.tsx](web/main.tsx), [web/style.css](web/style.css)).
- **Live testnet run panel** ([live/client.js](live/client.js)): standalone IIFE injected by `live/page.ts` resolves the same precedence (`?lang=` > `localStorage` > `navigator` > `en`), keeps its own parity-tested `DICT` and `BACKEND_ZH` tables, stores structured run/health/error state, and listens for the `showup-lang-change` window event so the banner and open modal switch immediately without interrupting an active run.
- **Offline guided tour** ([web/tour.html](web/tour.html), [web/tour.ts](web/tour.ts), rebuilt [docs/showup.html](docs/showup.html)): keeps `tests/build-tour.ts`'s three-input metafile budget untouched by carrying self-contained `tourEn` and `tourZh` dictionaries and an `EN / 中文` switch in the tour header.

## Chinese terminology glossary

| English | Simplified Chinese (`zh-CN`) |
| --- | --- |
| deposit | 押金 |
| check in / check-in | 签到 |
| no-show | 缺席 |
| settle / settlement | 结算 |
| release / refund | 退回 |
| forfeit | 扣除 |
| ledger | 账本 |
| Live testnet run | 实时测试网运行 |
| Testnet replay | 测试网回放 |
| Verify a ledger | 验证账本 |
| organiser / host | 主办方 |
| guest | 嘉宾 |
| door / door scanner | 签到台 / 签到扫码台 |
| channel | 通道 |
| node | 节点 |
| hub | 枢纽 |
| quorum / minimum seats | 成团人数 / 最低人数 |
| hold | 冻结（动作：锁定） |
| invoice | 账单 |
| preimage | 原像 |
| commitment | 承诺值 |
| checkpoint | 检查点 |
| payout | 拨付 |
| no-show fund | 缺席基金 |
| routing fee / payer fee | 路由费 / 付款方手续费 |
| spendable | 可用余额 |
| inbound liquidity | 入站流动性 |

## Intentionally untranslated items

- **Proper nouns**: `ShowUp`, `Fiber`, `CKB`, `tUSD`, `fnn`, `xUDT`, `Ed25519`, `SHA-256`, `QR`, `CSV`, `PDF`, `UTC`, and demo participant/router names (`Alice`, `Bob`, `Comet`, `Nova`, `Luna`, `Orbit`, `Bottle`) remain unchanged.
- **Technical values**: payment hashes, preimages, addresses, CKB/tUSD numeric amounts, node IDs, transaction hashes, Fiber RPC method/status tokens (`cancel_invoice`, `settle_invoice`, `Received`, `Paid`, `Failed`, `Success`, `Cancelled`, `Expired`), CLI commands (`fnn-cli ...`, `npm run verify -- showup-ledger.json`, `--dry-run true`), anchor prefix (`showup:anchor:v1`), and signed JSON ledger payloads.
- **Machine-readable data exports**: CSV columns/raw statuses in [web/csv.ts](web/csv.ts) stay in stable English for spreadsheet/script compatibility, while UI display translates ticket statuses and release reasons.
- **User-supplied / seeded event titles and fund names**: event names, venues and fund names created by the organiser (or seeded in simulated workshops) render as stored.

## Backend message mapping

All known API, rate-limit (HTTP 429), engine, Fiber RPC, verifier and live-panel messages are mapped in `backendZh` ([web/i18n.ts](web/i18n.ts)) and `BACKEND_ZH` ([live/client.js](live/client.js)); unknown strings fall back to the original text unchanged.

| Source | Example backend message | Simplified Chinese (`zh-CN`) |
| --- | --- | --- |
| `live/http.ts` (429) | `Too many requests. Wait a minute.` | 请求过于频繁，请等待一分钟后再试。 |
| `live/run.ts` (429) | `Three runs per hour per network. Try again later.` | 你所在的 IP 网段每小时最多运行 3 次，请稍后再试。 |
| `live/run.ts` (429) | `Six runs per network in 24 hours. Try again later.` | 你所在的 IP 网段 24 小时内最多运行 6 次，请稍后再试。 |
| `live/run.ts` (429, dynamic) | `{n} run(s) per hour per network. Try again later.` | 你所在的 IP 网段每小时最多运行 {n} 次，请稍后再试。 |
| `live/run.ts` (429, dynamic) | `{n} run(s) per network in 24 hours. Try again later.` | 你所在的 IP 网段 24 小时内最多运行 {n} 次，请稍后再试。 |
| `live/run.ts` (429) | `Daily limit reached. Try after midnight UTC.` | 今日全站运行次数已达上限，请于 UTC 零点后再试。 |
| `live/run.ts` (429) | `Another live run is active. Try again shortly.` | 当前已有另一场实时测试网运行进行中，请稍后再试。 |
| `live/run.ts` (503) | `Direct testnet channel unavailable or busy.` | 测试网直连通道暂不可用或正忙。 |
| `live/run.ts` (503) | `Payer reserve reached. At least 11 test CKB required.` | 付款方储备余额不足，至少需要 11 测试网 CKB。 |
| `live/run.ts` (pause) | `Return unconfirmed. Operator review required.` | 退回尚未确认，需运营方核查。 |
| `server.ts` (429) | `Demo rate limit reached. Try again next minute.` | 演示接口请求频率已达上限，请下一分钟再试。 |
| `server.ts` (503) | `Operation interrupted. Check local nodes and refresh.` | 操作已中断，请检查本地节点并刷新页面。 |
| `engine.ts` | `All seats are taken. Try again if a guest withdraws.` | 名额已满，如有嘉宾退出可再次尝试。 |
| `engine.ts` | `Enter a positive whole {asset} deposit.` | 请输入正整数 {asset} 押金金额。 |
| `fiber.ts` | `Insufficient channel balance.` | 通道可用余额不足。 |
| `fiber.ts` | `No path found.` | 未找到可用支付路由。 |
| `verify-ledger.ts` | `Unexpected signer.` | 签名公钥与预期不符。 |
| `verify-ledger.ts` | `Chain extended (seq {from} → {to})` | 历史链已延续（序号 {from} → {to}） |

## Per-network quota text

- **Dynamic `/api/health` rendering** in [live/client.js](live/client.js): removed all hardcoded `3` / `6` per-network quota numbers from the panel copy. The ready status line reads `limits.perDay`, `limits.perHour` and `limits.perClientDay` directly from `GET /api/health` (same field names on `main` and `ratelimit-env`).
  - With `perHour = 120, perClientDay = 200`: renders `Ready · {runs} of {perDay} daily runs used. Per network, up to 120 per hour and 200 in 24 hours.` (en) and `已就绪 · 今日已用 {runs} / {perDay} 次。同一 IP 网段每小时最多 120 次，24 小时最多 200 次。` (zh).
  - With `perHour = 3, perClientDay = 6`: preserves today’s English wording (`Per network, up to 3 per hour and 6 in 24 hours.`).
  - Singular handling: `1` renders as `1 run` in English (`1 次` in Chinese).
  - Defensive fallback: if either `limits.perHour` or `limits.perClientDay` is missing, non-integer, zero, negative, or if health failed, the per-network sentence is omitted cleanly while preserving the rest of the status line.
- **Fixed and dynamic 429 refusal mapping** in both [live/client.js](live/client.js) and [web/i18n.ts](web/i18n.ts): retains exact mappings for `main`’s fixed strings (`Three runs per hour...` / `Six runs per network in 24 hours...`) and adds regex matchers for `ratelimit-env`’s dynamic forms (`{n} run(s) per hour per network. Try again later.` and `{n} run(s) per network in 24 hours. Try again later.`, including `n = 1` singular). Unknown messages still fall back to the original string unchanged. No backend files were modified and `ratelimit-env` was not merged or cherry-picked.

## Files touched

- **i18n & frontend**: [web/i18n.ts](web/i18n.ts) (new), [web/main.tsx](web/main.tsx), [web/ui.tsx](web/ui.tsx), [web/guest.tsx](web/guest.tsx), [web/host.tsx](web/host.tsx), [web/verify.tsx](web/verify.tsx), [web/replay.tsx](web/replay.tsx), [web/report.tsx](web/report.tsx), [web/anchor.tsx](web/anchor.tsx), [web/events.tsx](web/events.tsx), [web/guide.tsx](web/guide.tsx), [web/door.ts](web/door.ts), [web/continuity.ts](web/continuity.ts), [web/format.ts](web/format.ts), [web/recordings.ts](web/recordings.ts), [web/calendar.ts](web/calendar.ts), [web/disk.ts](web/disk.ts), [web/style.css](web/style.css), [web/tour.html](web/tour.html), [web/tour.ts](web/tour.ts), [docs/showup.html](docs/showup.html)
- **Live panel**: [live/client.js](live/client.js), [live/style.css](live/style.css)
- **Build & tests**: [tests/i18n.test.ts](tests/i18n.test.ts) (new), [tests/i18n-browser.ts](tests/i18n-browser.ts) (new), [tests/build-disk.ts](tests/build-disk.ts), [tests/browser.ts](tests/browser.ts), [tests/disk.ts](tests/disk.ts), [tests/door-browser.ts](tests/door-browser.ts), [tests/public-browser.ts](tests/public-browser.ts), [tests/tour.ts](tests/tour.ts)
- **Release metadata & docs**: [docs/release/current.json](docs/release/current.json), [docs/release/SHIP3.md](docs/release/SHIP3.md), [docs/release/recut.json](docs/release/recut.json), [STATUS.md](STATUS.md), [FIXES26.md](FIXES26.md)

## Tests and visual checks

- Added 6 isolated unit/static tests in [tests/i18n.test.ts](tests/i18n.test.ts) (suite grew from 159 to **165** passing tests) covering dictionary key/placeholder parity across `web/i18n.ts`, `web/tour.ts` and `live/client.js`, an esbuild-powered hardcoded-English scan (JSX/DOM/UI attrs/prompt/alert/confirm/Error plus a multi-word fallback rule over string literals outside `NON_UI_CALLS` and explicitly documented `INTERNAL_KEYS`, verified by a 14-probe negative self-check), resolver precedence (`URL > localStorage > navigator > en`), backend/429 mapping + unknown fallback, dynamic per-network quota text (`120/200`, `3/6`, `1/1`, missing/invalid omission) + fixed/dynamic 429 mapping, `?lang=` `history.replaceState` sync, blocked-`localStorage` `SecurityError` safety, and DOM `<html lang>` + event dispatch.
- Added Playwright Chrome bilingual verification in [tests/i18n-browser.ts](tests/i18n-browser.ts) at 390 px and 1280 px (home/guide, mocked Live testnet run `3/6`, `120/200`, missing limits, fixed + dynamic + singular 429s, payment hash, Verify a ledger, Testnet replay, URL override + `?lang=` `replaceState` reload persistence, persistence, in-place switching, offline `file://` `zh-CN` auto-detection on disk and tour builds, and a blocked-`localStorage` regression across disk, tour, and Pages builds).
- Visually verified 19 Playwright Chrome screenshots at 390 px and 1280 px across `en` and `zh` (home, live idle `3/6`, live idle `120/200`, live payment hash, mocked 429 rate-limit error, verify, replay, guide step 1) with mocked local API routes and no real testnet traffic.
- **Narrow-width layout notes ([web/style.css](web/style.css))**: `.runs` 2×2 wrap at `≤540 px` is scoped strictly to `:lang(zh)`, keeping English’s original single-row four-button bar unchanged. The minimal `≤440 px` header compacting (`gap: 5px`, `.brand` `17px`, `.net` / `nav small` `10px`) applies to both languages because at 390 px (367 px available nav width) the pre-Round 26 English header already used 359 px; without compacting, the 71 px `EN / 中文` switch wrapped onto a second line (56 px → 86 px `<nav>` height), whereas with compacting all five items stay on one 56 px row (366 px total).
- **Review follow-up fixes**: guarded all `localStorage` access inside `try` via `store()` / `tourStore()` in `web/i18n.ts` and `web/tour.ts`, restored explicit mock wording in `anchor.publicMock` (`独立公开模拟示例 · docs/story/anchored.json`), refined live-panel and glossary zh wording (`直连通道 · 手续费上限为 0`, `同一 IP 网段...` / `你所在的 IP 网段...`, `forfeit → 扣除`, `已扣除押金`, `扣除押金对应的付款手续费 {fees}`, `共 {total} 笔账单 · 退回 {released} 笔 · 扣除 {forfeited} 笔`, `扣除押金（归枢纽）总额`), removed stray spaces after CJK full stops in composed Chinese sentences (English spacing unchanged), and synced `?lang=` via `history.replaceState` on toggle.
- Verified: `npm run check`, `npm test` (165/165 including `tests/docs.test.ts`), `npm run build`, offline `npm run build:disk` + `npm run scan:disk`, `SHOWUP_API_ORIGIN=https://showup-fiber.duckdns.org npm run release:stage` (1,002,272 bytes, SHA-256 `fa43fcbbf331765c7ad085dd0206cc8dbe4ddcbbc9786478f5cb8fd427e106d5`, staged locally in `dist/pages/index.html`, not deployed), and Chrome browser suites.
