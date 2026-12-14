# ShowUp · CKBoost submission

**[Watch the 2:40 narrated demo](../showup-narrated-720p.mp4)** · Local MP4 · upload pending. Add the public link to `VIDEO_URL` in [the video record](../narrated.json) after approval and upload.

For “Share your project details”, choose one version per field. The short answers fit 300 characters each. Share the repository URL once with the judges. All file paths start at the repository root.

## Project name

**Short**

ShowUp

**Long**

ShowUp · Refundable RSVPs on Fiber

## One-line pitch

**Short**

Reserve a workshop seat with a Fiber deposit. Check in and the hold is released. Miss the event and the organiser's node can collect the deposit.

**Long**

ShowUp lets guests RSVP for free, confirm a seat with a Fiber hold invoice and have the deposit released at check-in without waiting for the organiser to send a refund.

## Problem

**Short**

A full signup list can still leave empty seats. Organisers need a reliable headcount while there is time to adjust a meal order or offer someone else a place.

**Long**

A workshop can fill its signup list days before the organiser needs a reliable headcount. Someone who changes plans has little reason to update a free RSVP. Collecting a deposit from everyone would leave the host with a refund to arrange for every attendee.

ShowUp separates interest from confirmation. Guests can withdraw before the start. Only confirmed seats count towards the minimum needed to run a workshop. The pilot proposed in docs/PITCH.md would test whether this reduces empty seats.

## Target users

**Short**

Start with CKB meetup organisers, workshop hosts and hackathon teams whose guests already have funded Fiber channels. Door staff can admit a guest by QR or alias.

**Long**

The first users are organisers of limited-seat CKB workshops who need to decide whether to run a session. Their guests can register early and lock a deposit closer to the event. Staff get a separate door link to check people in. The organiser can see how many seats are locked, how many guests arrived and how much is due to the workshop fund. In the full offline build, judges can choose between two simulated wallets. Alice pays directly and Bob pays through the routing node Bottle.

## How Fiber is used

**Short**

The organiser's node issues a hold invoice with a payment_hash. Guests pay directly or through a routing node called Bottle. Check-in cancels the hold. A timely close can settle a no-show with the preimage. Both routes ran on testnet. The offline demos simulate Fiber.

**Long**

ShowUp generates a random preimage and seals it locally (runtime.ts). It sends the SHA-256 digest as payment_hash to new_invoice. A payer calls send_payment with the invoice. Alice has a direct channel to the hub. Bob reaches it through a routing node called Bottle. The same hash links the ticket, channel transfers, hub invoice and payer session.

The event engine (engine.ts) polls get_invoice. It awards a seat only when it sees Received before the start with capacity available. Check-in, early withdrawal or a missed minimum triggers cancel_invoice by hash. That releases the original hold. The payer can see Failed after cancellation, so check the restored balance too. At a timely close, settle_invoice supplies the hash and preimage for an eligible no-show. The hub receives the deposit.

The testnet runs below used real fnn nodes. The browser test supplied simulated camera frames. Both offline demos simulate payments and payout receipts while running real signature checks.

## Architecture

**Short**

A React UI gives guests, door staff and organisers separate views. A Node.js and TypeScript service stores tickets in SQLite, watches Fiber RPCs and signs ledger snapshots. The full offline build runs the engine in a browser with simulated nodes.

**Long**

The HTTP service (server.ts) routes guest, staff and organiser actions to one event engine (engine.ts) per SQLite database. Separate private links limit each role. A watcher reconciles stored decisions with Fiber RPCs (fiber.ts) across restarts. It clears the stored settlement secret when it commits a release and records settlement dispatch before sending the preimage.

For a fund payout, the operator pays a separate invoice outside ShowUp. The local dashboard reads the hub's payment result and records the receipt. ShowUp has no endpoint to send funds from the hub. The full disk build (tests/build-disk.ts) runs the same engine with in-memory SQLite and simulated RPCs. The smaller guided tour (docs/showup.html) models the workflow and shares the ledger verifier.

## Verified testnet evidence

**Short**

E2E.md records a no-show payment routed through Bottle for 1 test CKB plus a 0.001 CKB routing fee. The payment hash was 0x713460f80bedfd25e9ce4f17bac3b335492117c5b9a2950d61dde0965cb2d739. docs/STORY.md logs a separate direct check-in, no-show and manual payout.

**Long**

Open https://showup-fiber.pages.dev/#replay to step through the recorded direct payout, Bottle route and missed minimum (docs/QUORUM_E2E.md). Playback is read-only and works offline in the full disk build.

The two runs detailed below took place on 14 December 2026 and used fnn 0.10.1 and 1 test CKB per ticket. Times below are UTC. These are off-chain Fiber payment hashes. Neither report lists a CKB transaction ID.

In the three-node HTTP run (05:06:36.631 UTC, E2E.md), both channel ends matched each ticket's hash and expiry.

- Alice direct, check-in · 0xb5b2e54b3ac6f07b4c16115fd1697a8edd0285d9cd8e3e8b0fc87235eaaa0a89. Hub Cancelled, payer Failed. Spendable balance went from 498 to 497 and back to 498 CKB.
- Bob via Bottle, no-show · 0x713460f80bedfd25e9ce4f17bac3b335492117c5b9a2950d61dde0965cb2d739. Hub Paid, payer Success. Bob's spendable balance fell from 497.998 to 496.997 CKB. The hub gained 1 CKB and routing cost Bob 0.001 CKB.

In the separate browser run (10:15–10:18 UTC, docs/STORY.md, build 783c500), both guests used the same direct wallet. The camera was simulated.

- Door · 0xae8d0d8e0d695c9e06b886ebb85003b077defd0ea4f8859194241ebc1ab596db. The hub reported Cancelled at 10:15:46.024. Alice's balance returned to 499 CKB (docs/screenshots/live-receipt.png).
- No-show · 0xdf1f86ab24202d3a26899e752f71fbe532a84df92892fe20884e3488a48ef97d. Close committed at 10:18:00.626. The hub reported Paid at 10:18:00.747.
- Manual payout · 0x75f3a92e806ac6d5ee3e6b468e3bd872a1ad3d0b064dcc7f9a87a7bbd1912ea0. An operator paid Alice as the stand-in fund from the hub. Both balances returned to their starting values by 10:18:02.335. The dashboard accepted the receipt at 10:18:02.526 (docs/screenshots/live-story.png).

## Ledger verifiability

**Short**

Run npm run verify:anchor to check the public mock’s signed checkpoints and receipts. Online it checks both CKB testnet commitments, fees and output locks. Download the report and signed snapshot after close. A valid ledger cannot prove attendance or identify the beneficiary.

**Long**

The public ledger omits aliases. Each v3 snapshot signs the event terms, simulation flag, ticket outcomes, timelines, any payout record and the previous snapshot's hash. The verifier (verify-ledger.ts) checks signatures, history and the SHA-256 match for supplied receipts. Save consecutive downloads as old.json and new.json and run “npm run verify -- old.json new.json”. Use an independently trusted signer pin and compare a payment with the sending node's get_payment result.

In the direct browser run (docs/STORY.md), the pinned checks passed from sequence 1 to 2. Changing the payout fee by one shannon in a copy caused rejection. The repo preserves hashes and a screenshot. The original snapshot is private. A separate CKB testnet transaction anchored the sequence-2 commitment in output 0 at block 23,384,279. Check 0x0e13946373fb82ecf1537cba8bfad030b7a90cda95513059e535238d314a9cc3 with npm run verify:anchor (docs/anchor.json). A consistent ledger alone cannot prove attendance, completeness, actual payment amount or beneficiary identity.

A second faucet-funded transaction, 0xd74611e20e9e27fc25fc09c48b85bc48f7c41851532006569e852f4c31dc1fb8, anchors the public mock at CKB testnet block 23,384,827, output 0. Run npm run story -- --mock to reproduce the fixture. Then run npm run verify -- docs/story/opening.json docs/story/anchored.json --anchor-record docs/anchor.json to compare the signatures, receipt hashes, chain and commitment offline. Add --online to check the mock transaction through two public testnet RPCs. For each anchor, npm run verify:anchor checks that both outputs use the input lock and that the difference in capacity matches the recorded fee (992 shannons for the direct run and 1,000 for the mock). A single unavailable endpoint triggers a partial warning. Zero confirmations or an invalid response fails the check. Anyone can reproduce the fixture’s signer. Each visitor starts a separate, unanchored simulation.

In the current full local build, open #verify and choose Load public mock example. Change the deposit by one to see the signature fail. Try your own v3 CKB or simulated v4 tUSD files with an independent signer pin. V4 also signs the asset, six decimal places and synthetic type script. The browser checks the bundled record offline. To query CKB testnet for any v3 checkpoint, run npm run verify -- snapshot.json --ckb-tx <hash> with optional --ckb-rpc <url>. This trusts the RPC and reports the matching output and block.

A closed dashboard offers Event report (docs/screenshots/report.png). Print one A4 sheet with attendance, outcomes, amounts in the event asset and its base units, fund payout and checkpoint. Download the same verified snapshot and run the command printed on the sheet. The local report shows the close time in the event zone (UTC fallback), the percentage of invoiced guests checked in and the deposits released to them. Compare the commitment with an independently published copy. The title, display time zone and aggregate payer fees are unsigned. Keep the dashboard URL out of print headers.

## Limitations

**Short**

Live payments use testnet CKB only. UDT deposits are simulated. The operator controls preimages, staff can refuse check-in and the fund relies on manual payout. Holds tie up liquidity. A queued scan must reach the server before close. No attendance improvement has been measured.

**Long**

Guests risk the deposit plus routing fees. A dishonest operator could settle holds or refuse scans. A door scan queued offline can be lost if the tab closes, and a scan delivered after close cannot protect a guest. A signed ledger cannot fix those trust limits (THREAT_MODEL.md).

The prototype needs funded channels. In one direct test with ShowUp stopped and both nodes online, the payment failed after about four hours. The next balance check showed Alice had her full balance back while the hub invoice still read Received (docs/FAILSAFE.md). Offline-hub recovery remains untested. The long holds were cancelled immediately after acceptance (docs/LONG_HOLD.md). Physical camera use and the custom browser wallet remain untested. There is no hosted testnet service or measured reduction in no-shows. UDT deposits are simulated only. No live Fiber UDT integration or UDT tests on fnn 0.10.1.

## Roadmap

**Short**

Pilot comparable workshops with and without deposits. Track drop-off, attendance and support time. Test mobile wallets and real door conditions, then address operator custody and independent evidence of check-in and payout.

**Long**

Start with the proposed two-meetup CKB pilot in docs/PITCH.md. Count everyone who registers, including guests who leave before locking a deposit. Compare attendance, timely withdrawals, refilled seats, payment failures and staff time across similar sessions. A higher attendance rate among wallet users can hide lost participation.

Test a mobile wallet with visible fee and expiry limits, physical QR scanning and recovery during outages. Before considering real funds, work on independent check-in evidence, verifiable beneficiary receipts and reducing operator control over settlement. The tUSD simulator lets organisers try a stable deposit amount. Live Fiber UDT channels and signed guest presence receipts remain roadmap work.

## Team

**Short**

mubudot · solo builder

**Long**

I built ShowUp as a solo project under the handle mubudot.

## AI tools disclosure

**Short**

I used Codex and other coding assistants to build ShowUp. Claude and Antigravity reviewed it. ElevenLabs generated the English voiceover with Northbeam Narrator and eleven_multilingual_v2 (docs/DEMO_VIDEO.md).

**Long**

I used AI coding assistants to build ShowUp. Claude and Antigravity reviewed the code. The review notes in docs/reviews/FIXES.md show how I handled findings on late payments and seat limits, with regression tests for each. Claude also reviewed the submission, and Codex helped revise the answers and demo script (docs/release/FIXES_submission.md) and implemented the guided demo, report and anchor checks (docs/release/FIXES_ship2.md). See [the local verifier](FIXES12.md) and [continuous recording](FIXES13.md). ElevenLabs generated the English voiceover using Northbeam Narrator and eleven_multilingual_v2. [Round 14](../DEMO_VIDEO.md#narrated-cut) documents mixing and subtitle timing.

## How a judge can try it in one minute

**Short**

Start with docs/showup-narrated-720p.mp4 (2:40, local, upload pending). Try https://showup-fiber.pages.dev/ and follow Go. Check Alice in, advance, close, record payout and verify the ledger. Payments are simulated. Reload to reset.

**Long**

Watch the [narrated walkthrough](../showup-narrated-720p.mp4) or [silent 1080p version](../demo.webm). The [video notes](../DEMO_VIDEO.md) cover reproduction. The hosted guide predates the local file verifier, report updates and tUSD demo.

For the current offline candidate, use Node 24, run `npm ci && npm run build:disk` and open `dist/showup.html`. Choose **tUSD demo**, check Alice in to return 5 tUSD, leave Bob unscanned, advance, close and record the simulated payout. Verify the signed report or try **tUSD minimum** to see both deposits returned. This demo issues no token and moves no funds. See the [release status](SHIP3.md).

Open https://showup-fiber.pages.dev/ for the deployed CKB simulation (deployment checks in docs/release/SHIP1.md). For the shorter offline tour, download docs/showup.html and open it locally in Chrome. No installation, wallet or node is needed. Keep the same tab open.

1. 0–15 seconds · Follow Go in the guide to Alice’s Check in button and confirm. Open Alice to see 1 CKB released at zero fee. Leave Bob unchecked.
2. 15–30 seconds · Return to Dashboard. Click Advance to event end, then Close event. Bob forfeits 1 CKB and pays a simulated 0.001 CKB routing fee.
3. 30–45 seconds · Click Record payout, then Verify ledger signature. Look for a valid signature, one forfeiture receipt and a verified payout preimage. The signature is real and the payments are simulated.
4. 45–60 seconds · From the green checklist, open Event report, download the signed snapshot and return to the dashboard. Choose Replay for dated testnet observations. Reload to start again.
