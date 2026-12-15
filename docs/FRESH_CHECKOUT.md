# Fresh checkout · 15 December 2026

Source commit `33f2790a132282c94d6b4405ce5043e2c59df704` on the public main branch. A fresh Git clone into a temporary directory started without node_modules. Linux, Node.js 24.22.3, npm 12.2.2 and Chrome 157. No existing database, origin override or simulator environment flag. npm audit and funding messages were disabled.

| Command or action in order | Result | Observation |
| --- | --- | --- |
| `npm ci` | Pass | 25 packages installed from the lockfile. npm blocked the esbuild postinstall. No approval or workaround was needed. |
| `npm run build` | Pass | Bundled the React app, stylesheet and fonts. |
| `npm test` | Pass | 118 passed, zero failed or skipped. |
| `npm run build:disk` | Pass | Created the standalone HTML file. |
| Open `dist/showup.html` in Chrome via `node tests/disk.ts` | Pass | Offline at 390 and 1280 px. No subrequests. Included all four replay runs. |
| `npm run verify -- docs/story/opening.json docs/story/anchored.json` | Pass | Signatures verified and sequence 1 extended to 2. No independent signer pin supplied. |
| `npm run verify:anchor` | Pass | Both public RPCs agreed on output 0 at blocks 23,384,279 and 23,384,827. |
| `npm run demo:mock` | Pass | The demo returned Alice’s hold, settled Bob’s simulated no-show and exited. |
| Default port check | Blocked | Port 4173 was already in use. Left the existing process alone and set `PORT` to 35977 for the next command. |
| `FIBER_HUB_URL=http://localhost:18227 npm start` | Pass with port override | Own testnet nodes required. The root returned HTTP 200 and the panel listed three fnn 0.10.1 nodes and the tUSD channel. Stopped the server after the read-only check. |

The [direct xUDT run](UDT_E2E.md) was a separate opt-in test. Installing the application does not provision channels or distribute tokens. The [tester guide](../TESTING.md) also passed against the downloaded production file in offline Chrome.
