# ShowUp demo video · 2 minutes 40 seconds

**[Watch the 2:40 narrated demo](https://youtu.be/jkd3JKXdEl0)** · [Offline MP4](showup-narrated-720p.mp4) · [Silent WebM](demo.webm) · [Six-second check-in](demo.gif) · [Try the hosted guide](https://showup-fiber.pages.dev/)

The existing CKB recording predates the tUSD simulation. [Source digests](release/recut.json) distinguish the recorded UI from the current build. The 720p version uses the same take and voice track.

The [hosted demo](release/SHIP3.md) now includes the EN / 中文 switch, updated replay styling and the live panel’s payment hash display.

## Reproduce the offline recording

Run `npm ci` before going offline. On Linux, install Node 24, Chrome, Xvfb with `xvfb-run` and `xauth`, Liberation Sans, FFmpeg and FFprobe. The tested FFmpeg 8 build includes x11grab, libx264, libass, perspective and libvpx-vp9.

Run `npm run record:pitch` from the repository root. It builds and scans `dist/showup.html`, opens that file offline in Chrome on a private virtual display and captures one continuous Playwright session. All seeded workshops and the browser use `Asia/Taipei`. The script checks the displayed report zone. Event times and signing keys are fresh on each run.

- **Capture** · FFmpeg records a 1920 × 1080 browser content region at 30 fps. Playwright moves along eased curves, checks the target, clicks and types one character at a time. Chrome scrolls smoothly and crossfades chapter changes over 400 ms during the recording.
- **Playback** · The silent VP9 WebM runs for 160 seconds (4,800 frames). The pointer follows the recorded motion timing. A 480 ms ring marks each press. At key actions the camera eases to 1.4× and back over 0.8 seconds each way. The 29 captions below stay in a fixed 168-pixel band. The README GIF follows six continuous seconds from 00:36.7.
- **Checks** · The recorder locates the page before capture to exclude the address bar. It hides QR codes, invoices and private links before interaction. Receipts stay collapsed. Only published payment hashes appear in the replay. A visible mask failure, flagged text, subrequest, console error or page error stops recording. The renderer checks dimensions, duration, frame rate, motion during RSVP, media strings and the GIF size before copying either output. [Digests](pitch.json) cover the UI, recording scripts, caption table and both outputs.

After export, run `node --test tests/pitch-media.ts` to inspect the streams and metadata and look for readable QR codes in two WebM samples per second and every GIF frame. Pixel sampling supplements the mask checks during capture. The recording runs in real time, so avoid competing builds or browser tests on the same machine.

Compression can produce short printable byte runs that look like contact details. A scan failure leaves the previous release files in place. Check the source, decoded frames and metadata before a new export. Keep the same privacy checks on the new files.

The guide uses fresh simulated balances. The verifier uses [a different, public mock checkpoint](story/anchored.json). Its [testnet output](https://pudge.explorer.nervos.org/transaction/0xd74611e20e9e27fc25fc09c48b85bc48f7c41851532006569e852f4c31dc1fb8) can be checked online with `npm run verify:anchor`. The browser compares a bundled record offline.

The closing URL opens the [hosted release](release/SHIP3.md) with the five-step guide, [ledger verifier](https://showup-fiber.pages.dev/#verify), updated report and tUSD simulation. The recorder never opens that URL or contacts a node.

## Captions

| Start | Shot | On-screen caption |
| --- | --- | --- |
| 00:00 | How many guests will show up? | A free RSVP shows interest. A Fiber hold reserves a seat. Follow the five steps with Alice and Bob. |
| 00:06 | Save the opening checkpoint | This signature covers the first ledger. Confirm the signer independently before trusting it. |
| 00:12 | A free RSVP | Visitor joins the list. No wallet or payment is needed to register. |
| 00:17 | Interested | To reserve a chair, Visitor asks for a 1 CKB deposit invoice. |
| 00:22 | Lock a seat | Visitor chooses Alice’s direct demo wallet. The hub receives a payment hash. ShowUp keeps the preimage. |
| 00:28 | One confirmed seat | The hub reports Received before the start. Visitor now has a private door ticket. |
| 00:34 | At the door | Staff can search by alias or scan a ticket. They confirm Visitor’s arrival. |
| 00:39 | Visitor checked in | cancel_invoice releases the hold. No second payment is needed. |
| 00:44 | The balance returns | Alice’s wallet recovers 1 CKB. The payer can see Failed when cancellation succeeds. |
| 00:49 | Alice arrives too | Step 1 of 5 is complete. Only Bob still has a deposit at stake. |
| 00:54 | Advance to the end | Step 2 brings the workshop to its scheduled end. Three guests checked in. Bob did not. |
| 00:59 | Close the event | Step 3 settles Bob’s hold. The hub collects 1 CKB and still owes the workshop fund. |
| 01:06 | Bob → Bottle → hub | Bob forfeits 1 CKB and pays a separate routing fee of 0.001 CKB. |
| 01:13 | Record the payout | Step 4 adds a simulated receipt. On testnet the operator must pay the fund separately. |
| 01:18 | Verify the ledger | Step 5 checks the signature, history and both receipt hashes. This workshop has no on-chain anchor. |
| 01:23 | Give the organiser a copy | Print the close report or download the exact signed snapshot behind these totals. |
| 01:28 | A separate public example | Reproducible mock · CKB testnet block 23,384,827 · output 0 · npm run verify:anchor |
| 01:32 | Change one number | Adding 1 CKB to the signed deposit breaks the signature. The anchor match disappears. |
| 01:36 | A second workshop | Only two guests locked deposits. This session requires three. |
| 01:42 | Nobody forfeits | The minimum was missed. Both holds are cancelled, including the one routed through Bottle. |
| 01:48 | Via Bottle · 14 Dec 2026 | HTTP run at 05:06 UTC. Alice’s direct hold came back in full. |
| 01:53 | The routed hold | Bob’s spendable balance drops from 497.998 to 496.997 CKB, including the routing fee. |
| 01:59 | Follow the payment hash | The same hold settles at close. The hub gains 1 CKB. Bob’s spendable balance stays unchanged. |
| 02:05 | Direct payout · 14 Dec 2026 | A separate browser run used simulated camera input and real Fiber testnet payments. |
| 02:11 | The second guest missed check-in | Both guests used the same direct wallet. The hub collected the second deposit. |
| 02:17 | An operator paid the fund | Alice stood in for the fund. Both balances returned to their starting values. |
| 02:23 | A private checkpoint | Later CKB testnet anchor · block 23,384,279 · output 0. The direct snapshot stays private. |
| 02:27 | What a signature cannot prove | The operator controls settlement. Staff can refuse scans. A signature cannot prove attendance or who owns the fund. |
| 02:33 | showup-fiber.pages.dev | Try the five steps. Check Alice in → Leave Bob unscanned → Verify the ledger → Open Event report. |

## Optional spoken script

### 00:00–00:12 · How many seats are taken?

**Screen** · Start on **Fiber Builders Night**. Keep **Simulated Fiber** on screen. Point to the dashboard seat count. Scroll to **Verify ledger signature**, click once and wait for **First verified head**.

**Narration** · “A full signup list can still leave empty chairs. ShowUp lets a workshop host count confirmed seats. We're using simulated Fiber here. I'll save the opening ledger checkpoint for comparison.”

### 00:12–00:34 · Turn interest into a seat

**Screen** · **RSVP** → enter `Visitor` under **Door alias** → **RSVP for free**. Pause on **Interested**. Click **Get deposit invoice**, then **Alice · direct**. Frame **Locked** and mask the QR. Keep the invoice hidden.

**Narration** · “Visitor can register for free. To reserve a seat, they lock one CKB using the direct demo wallet. ShowUp gives the hub a payment hash and keeps the secret that could settle the invoice. A seat counts once the hub reports Received before the start, with room left.”

### 00:34–00:54 · Release the hold

**Screen** · **Door** → **Find a guest** → type `Visitor` → **Check in** → confirm **Check in**. Wait for **Refunded in**. Open **My ticket** and hold on **1 CKB released** and **Alice spendable**. Use **Go** in the guide, choose **Check in** for Alice and confirm. Leave Bob unchecked.

**Narration** · “At the door, staff can scan a ticket or look up an alias. Watch the demo wallet's balance. Cancelling the invoice frees the original hold. That's why the payer can see Failed even when the release worked. Alice arrived too. Bob hasn't checked in.”

### 00:54–01:13 · Close with one no-show

**Screen** · **Dashboard** → **Advance to event end** → **Close event** → confirm **Close event**. Wait for the workshop fund to show **1 CKB collected on hub** and a payer fee of **0.001 CKB**. Open **Bob** → **1 CKB forfeited**. The caption traces `Bob → Bottle → hub`.

**Narration** · “We'll advance the demo clock. At close, ShowUp supplies the preimage to settle Bob's hold. In this simulation, the hub collects one CKB. Bob also pays one thousandth of a CKB for routing through Bottle. The fund is still owed its payout.”

### 01:13–01:36 · Check what changed

**Screen** · **Dashboard** → **Record payout** → confirm **Record payout**. Use the guide’s last **Go** → **Verify ledger signature** on Dashboard. Pause on **Signature valid**, **Chain extended**, **Receipts verified · 1/1** and **Manual payout preimage verified**. Keep **Unconfirmed signer** visible. Open **Event report** and frame the [print and signed download controls](screenshots/report.png). Choose **Back to dashboard**. Open **Verify a ledger**, load the public example and try changing the deposit by one.

**Narration** · “Record payout adds a simulated receipt. No money moves here. On testnet, the operator pays the fund separately. Now the browser checks a real signature, links this update to our opening checkpoint and checks both receipt hashes. Print the totals and check the signed download against a trusted signer.”

### 01:36–01:48 · What if too few people commit?

**Screen** · **Minimum dashboard** → show two locks against three required → **Advance to event end**. Pause on **Quorum releases 2**. Caption this as a second simulated workshop.

**Narration** · “This workshop needs three confirmed guests. Only two locked deposits before the start. The event closes and both holds are cancelled. Neither guest forfeits.”

### 01:48–02:05 · Show the routed payment record

**Screen** · Open **Testnet replay** and choose **Via Bottle**. Read the archive date and HTTP run time in the caption. Highlight [Bob via Bottle](../E2E.md), his spendable balance of 497.998 → 496.997 CKB and the full **Forfeited** hash beginning `0x713460f8`. Show the direct return first.

**Narration** · “Here are the recorded testnet results. Alice's direct hold came back in full. Bob's payment went through Bottle. The hub gained one CKB, and the difference in Bob's balance includes the routing fee. Both channel ends matched the ticket's payment hash.”

### 02:05–02:27 · Show the direct round trip

**Screen** · Choose **Direct payout** for the separate testnet event with simulated camera input. Step through the [door release, no-show and manual receipt](STORY.md#payment-hashes-and-observations-utc). Follow the return to 499 CKB and scroll to the private checkpoint.

**Narration** · “This separate browser test used one direct wallet for both guests. The camera was simulated. The payments ran on Fiber testnet. After the door release and a no-show settlement, an operator paid Alice as the stand-in fund. The dashboard checked that payment, and both channel balances returned to where they started.”

### 02:27–02:40 · Give the judge the controls

**Screen** · Return to **Dashboard** and review the totals. Invite judges to https://showup-fiber.pages.dev/ for the 5 steps. Click **Verify ledger signature** again. End on the completed checklist and the invitation in the caption band.

**Narration** · “The operator still controls settlement. A signature can't prove who attended or who owns the fund. Try the five steps yourself. Check in Alice, leave Bob unscanned and verify the result.”

## Narrated cut

[docs/narration.json](narration.json) holds the spoken version of the script above, tightened to fit each chapter. Each line carries the shot it should land on. `node tests/pitch-voice.ts` takes one Northbeam Narrator clip per segment from `media/clips/` and splits each clip at its pauses. It places every line on its shot without retiming the video, then normalises the voice to -14 LUFS. It writes `media/showup-narrated.mp4` with the narration as subtitles in the caption band, a soft English track and an SRT copy. The full 1080p master stays untracked. The [local 720p copy](showup-narrated-720p.mp4) preserves the 32 subtitle cues. See [file checks and VIDEO_URL](narrated.json).

## Fallbacks

- **Live node unavailable** · The entire plan works offline once built. Keep the dated [HTTP report](../E2E.md) and [browser report](STORY.md) on screen as archived observations. Never present a replay as a fresh payment.
- **Full disk app unavailable** · Open `file://$PWD/docs/showup.html` as the lite fallback. Use the [one-minute path](release/SUBMISSION.md#how-a-judge-can-try-it-in-one-minute) at a slower pace. Follow Alice and Bob only. Use **Minimum** for the second event. Replace the checkpoint narration with “The tour verifies a real signature over simulated payments.” Omit the camera, chain extension, report and full-app checklist shots.
- **Rehearsal boundary** · Use only the offline commands above. Skip live RPC scripts and live evidence regeneration. No node, payment, publication or upload is needed.

## Shot checklist

- [x] Simulated Fiber badge, starting seat count and first verified checkpoint
- [x] Visitor's free RSVP, invoice request and locked seat
- [x] Door confirmation, Visitor's release and Alice checked in
- [x] Bob alone forfeits, with hub amount and separate routing fee legible
- [x] Simulated payout, signature, history, receipt count and signer status
- [x] Report controls and separate public mock anchor caption
- [x] Second workshop below minimum with two releases
- [x] Archived HTTP route, balances and full payment hash
- [x] Separate direct browser event, camera disclosure and manual payout
- [x] Trust limits and simulation address in the closing captions
- [x] Review the final crop for private data and check runtime against 02:40

### Local viewing copy

From the repository root, transcode the existing master without recording or synthesising speech. Check the result before replacing the digests.

```sh
ffmpeg -i media/showup-narrated.mp4 -map 0:v:0 -map 0:a:0 -map 0:s:0 -map_metadata -1 -vf scale=1280:720:flags=lanczos -c:v libx264 -preset medium -crf 27 -pix_fmt yuv420p -threads 6 -c:a aac -b:a 128k -c:s copy -metadata:s:s:0 language=eng -movflags +faststart docs/showup-narrated-720p.mp4
node tests/pitch-voice-media.ts docs/showup-narrated-720p.mp4
```
