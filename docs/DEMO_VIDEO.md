# ShowUp demo video · 2 minutes 40 seconds

Follow one guest from a free RSVP to a released deposit, then follow the money for the guest who never arrived. Use the full offline app for the actions. Cut to two dated testnet records for evidence. All narration below is ready to read aloud.

**One-click demo** · [Open the full simulation](https://showup-fiber.pages.dev/). The hosted file passed the [privacy and byte checks](../SHIP1.md). Use this link on the closing card. Keep the local files for an offline take.

## Screen-recording plan

**Frame.** Capture the browser content at 1920 × 1080, 30 fps, 16:9. Use a 1280 × 720 CSS viewport at 150% zoom. Crop to the active panel for close-ups. Leave the mode label visible, hold each result for two seconds and place captions clear of the amounts. Hide the address bar, link previews, desktop, notifications and terminal prompt. Keep private links, QR contents, raw invoices, full signer keys and preimages out of frame.

**Prepare off camera.** Use Node 24 and current Chrome. From the repository root, run `npm ci` if dependencies are missing. Then run these commands in order.

```sh
npm run browser:tour
npm run browser:disk
git show HEAD:E2E.md
git show HEAD:docs/STORY.md | sed '/^## Reproducible simulation/,$d'
```

The browser checks exercise both files offline. The disk check rebuilds the full app. Prepare the two report excerpts in separate panes with line wrap enabled. The last command stops before the simulated table. Enlarge the matching balance rows and payment hashes. The only terminal commands to show in the edit are the two `git show` lines above.

**Open the shots.** These shell commands use local file URLs from the same repository root. Open each off camera and switch by tab. Keep the app in one tab for the entire take. Reloading it resets the workshop and signer.

```sh
google-chrome --new-window "file://$PWD/dist/showup.html"
google-chrome "file://$PWD/docs/screenshots/live-receipt.png"
google-chrome "file://$PWD/docs/screenshots/live-story.png"
```

**Capture order.** First take the interactive sequence through 01:48 in one pass. Start on the seeded Dashboard. Comet has already checked in, Alice and Bob have locked seats and Nova has a free RSVP. Add just one new guest, Visitor. Then capture the report excerpts and stills. Finish with a fresh take of the [full hosted app](https://showup-fiber.pages.dev/) and its five-step guide.

**Replay cutaways** · At 01:48, choose **Testnet replay** in the full disk app, then **Via Bottle** → **Bob locked via Bottle** → **Next step**. At 02:05, choose **Direct payout** and jump to **Manual payout recorded**. Keep the **Archived testnet** badge visible. Cut to the corresponding report or still in each segment. [The hosted replay](https://showup-fiber.pages.dev/#replay) uses the same observations. Four seconds per step is the playback pace. The HTTP times are measured durations.

**Anchor insert** · During the payout still at 02:24, add a caption reading “Later CKB testnet anchor · block 23,384,279 · output 0”. The [transaction record](anchor.json) binds the private direct run’s sequence-2 commitment. During the earlier checklist shot, caption the separate [public mock](story/anchored.json) “Reproducible mock · CKB testnet block 23,384,827 · output 0 · npm run verify:anchor”. Its [transaction](https://pudge.explorer.nervos.org/transaction/0xd74611e20e9e27fc25fc09c48b85bc48f7c41851532006569e852f4c31dc1fb8) covers the fixture alone. The on-screen workshop starts with fresh keys. Keep this distinct from the three off-chain Fiber payment hashes. Show the command as a caption during the offline take. Viewers can run it online to check both commitments, fees and output locks. Only show a verified result if both RPCs confirm it.

## Timed script

### 00:00–00:12 · How many seats are taken?

**Screen** · Title over **Fiber Builders Night**. Keep **Simulated Fiber** on screen. Point to the dashboard seat count. Scroll to **Verify ledger signature**, click once and wait for **First verified head**.

**Narration** · “A full signup list can still leave empty chairs. ShowUp lets a workshop host count confirmed seats. We're using simulated Fiber here. I'll save the opening ledger checkpoint for comparison.”

### 00:12–00:34 · Turn interest into a seat

**Screen** · **RSVP** → enter `Visitor` under **Door alias** → **RSVP for free**. Pause on **Interested**. Click **Get deposit invoice**, then **Alice · direct**. Frame **Locked** and mask the QR. Overlay `preimage → SHA-256 → payment_hash`.

**Narration** · “Visitor can register for free. To reserve a seat, they lock one CKB using the direct demo wallet. ShowUp gives the hub a payment hash and keeps the secret that could settle the invoice. A seat counts once the hub reports Received before the start, with room left.”

### 00:34–00:54 · Release the hold

**Screen** · **Door** → **Find a guest** → type `Visitor` → **Check in** → confirm **Check in**. Wait for **Refunded in**. Open **My ticket** and hold on **1 CKB released** and **Alice spendable**. Return to **Door**, search for `Alice` and repeat the check-in. Leave Bob unchecked.

**Narration** · “At the door, staff can scan a ticket or look up an alias. Watch the demo wallet's balance. Cancelling the invoice frees the original hold. That's why the payer can see Failed even when the release worked. Alice arrived too. Bob hasn't checked in.”

### 00:54–01:13 · Close with one no-show

**Screen** · **Dashboard** → **Advance to event end** → **Close event** → confirm **Close event**. Wait for the workshop fund to show **1 CKB collected on hub** and a payer fee of **0.001 CKB**. Cut to **Bob** → **1 CKB forfeited**. Overlay `Bob → Bottle → hub`.

**Narration** · “We'll advance the demo clock. At close, ShowUp supplies the preimage to settle Bob's hold. In this simulation, the hub collects one CKB. Bob also pays one thousandth of a CKB for routing through Bottle. The fund is still owed its payout.”

### 01:13–01:36 · Check what changed

**Screen** · **Dashboard** → **Record payout** → confirm **Record payout**. Use the guide’s last **Go** → **Verify ledger signature** on Dashboard. Pause on **Signature valid**, **Chain extended**, **Receipts verified · 1/1** and **Manual payout preimage verified**. Keep **Unconfirmed signer** visible. Open **Event report** and frame the [print and signed download controls](screenshots/report.png). Choose **Back to dashboard**.

**Narration** · “Record payout adds a simulated receipt. No money moves here. On testnet, the operator pays the fund separately. Now the browser checks a real signature, links this update to our opening checkpoint and checks both receipt hashes. Print the totals and check the signed download against a trusted signer.”

### 01:36–01:48 · What if too few people commit?

**Screen** · **Minimum dashboard** → show two locks against three required → **Advance to event end**. Pause on **Quorum releases 2**. Caption this as a second simulated workshop.

**Narration** · “This workshop needs three confirmed guests. Only two locked deposits before the start. The event closes and both holds are cancelled. Neither guest forfeits.”

### 01:48–02:05 · Show the routed payment record

**Screen** · Replace the simulation badge with **Archived testnet · HTTP · 14 Dec 2026 · 05:06 UTC**. Show `git show HEAD:E2E.md`. Highlight [Bob via Bottle](../E2E.md), his spendable balance of 497.998 → 496.997 CKB and the full **Forfeited** hash beginning `0x713460f8`. Keep the direct return visible above it.

**Narration** · “Here are the recorded testnet results. Alice's direct hold came back in full. Bob's payment went through Bottle. The hub gained one CKB, and the difference in Bob's balance includes the routing fee. Both channel ends matched the ticket's payment hash.”

### 02:05–02:27 · Show the direct round trip

**Screen** · Label **Separate testnet event · 10:15–10:18 UTC · simulated camera**. Show the filtered [story log](STORY.md#payment-hashes-and-observations-utc) from the second command. Cut to the [guest receipt](screenshots/live-receipt.png) and [payout verification](screenshots/live-story.png). Highlight the return to 499 CKB and the log's payout acceptance at 10:18:02.526 UTC.

**Narration** · “This separate browser test used one direct wallet for both guests. The camera was simulated. The payments ran on Fiber testnet. After the door release and a no-show settlement, an operator paid Alice as the stand-in fund. The dashboard checked that payment, and both channel balances returned to where they started.”

### 02:27–02:40 · Give the judge the controls

**Screen** · Open [showup-fiber.pages.dev](https://showup-fiber.pages.dev/) off camera. Show **Simulated Fiber**, **1 minute · 5 steps** and **Go**. End card reads **showup-fiber.pages.dev · Check Alice in → Verify ledger → Event report**.

**Narration** · “The operator still controls settlement. A signature can't prove who attended or who owns the fund. Try the five steps yourself. Check in Alice, leave Bob unscanned and verify the result.”

## Fallbacks

- **Live node unavailable** · The entire plan works offline once built. Keep the dated [HTTP report](../E2E.md) and [browser report](STORY.md) on screen as archived observations. The [12-second clip](live.webm) contains three stills of the direct check-in with a simulated camera. It can replace the receipt shot. Never present a replay as a fresh payment.
- **Full disk app unavailable** · Open `file://$PWD/docs/showup.html` as the lite fallback. Use the [one-minute path](../SUBMISSION.md#how-a-judge-can-try-it-in-one-minute) at a slower pace. Follow Alice and Bob only. Use **Minimum** for the second event. Replace the checkpoint narration with “The tour verifies a real signature over simulated payments.” Omit the camera, chain extension, report and full-app checklist shots.
- **Rehearsal boundary** · Use only the offline commands above. Skip live RPC scripts, evidence regeneration and automatic recording. No node, payment, publication or upload is needed.

## Shot checklist

- [ ] Simulated Fiber badge, starting seat count and first verified checkpoint
- [ ] Visitor's free RSVP, invoice request and locked seat
- [ ] Door confirmation, Visitor's release and Alice checked in
- [ ] Bob alone forfeits, with hub amount and separate routing fee legible
- [ ] Simulated payout, signature, history, receipt count and signer status
- [ ] Report controls and separate public mock anchor caption
- [ ] Second workshop below minimum with two releases
- [ ] Archived HTTP route, balances and full payment hash
- [ ] Separate direct browser event, camera disclosure and manual payout
- [ ] Trust limits and one-click simulation link on the closing card
- [ ] Review the final crop for private data and check runtime against 02:40
