import { useSyncExternalStore } from "react";

export type Lang = "en" | "zh";
export const STORAGE_KEY = "showup.lang";
export const LANG_EVENT = "showup-lang-change";

/*
 * Chinese terminology glossary (zh-CN) — used consistently across web/, live/, tour:
 *   deposit            -> 押金
 *   check in / check-in-> 签到
 *   no-show            -> 缺席
 *   settle / settlement-> 结算
 *   release / refund   -> 退回
 *   forfeit            -> 扣除
 *   ledger             -> 账本
 *   Live testnet run   -> 实时测试网运行
 *   Testnet replay     -> 测试网回放
 *   Verify a ledger    -> 验证账本
 *   organiser / host   -> 主办方
 *   guest              -> 嘉宾
 *   door / scanner     -> 签到台 / 签到扫码
 *   channel            -> 通道
 *   node               -> 节点
 *   hub                -> 枢纽
 *   quorum / minimum   -> 成团人数 / 最低人数
 *   hold               -> 冻结（锁押金动作：锁定）
 *   invoice            -> 账单
 *   preimage           -> 原像
 *   commitment         -> 承诺值
 *   checkpoint         -> 检查点
 *   payout             -> 拨付
 *   no-show fund       -> 缺席基金
 *   routing / payer fee-> 路由费 / 付款方手续费
 *   spendable          -> 可用余额
 *   inbound liquidity  -> 入站流动性
 *   Proper nouns kept as-is: Fiber, CKB, ShowUp, tUSD, fnn, xUDT, Ed25519, SHA-256,
 *   QR, CSV, PDF, UTC, Alice, Bob, Comet, Nova, Luna, Orbit, Bottle.
 */

export const en = {
  // Document / shell / navigation
  "doc.titleSimulated": "ShowUp · Simulated Fiber",
  "doc.titleTestnet": "ShowUp · Fiber testnet",
  "doc.thirdPartyNotices": "Third-party notices",
  "doc.diskStartError":
    "Could not start the simulated sandbox. Open this file in a current browser with JavaScript and WebAssembly enabled.",
  "nav.offlineVerification": "Offline verification",
  "nav.archivedTestnet": "Archived testnet",
  "nav.testnetDemo": "Testnet demo",
  "nav.simulatedFiber": "Simulated Fiber",
  "nav.fiberTestnet": "Fiber testnet",
  "nav.createEvent": "Create event",
  "nav.nodePanel": "Node panel",
  "nav.reloadToReset": "Reload to reset",
  "nav.demoRoles": "Demo roles",
  "demo.fund": "Workshop fund",
  "demo.minimum": "Minimum of three",
  "demo.stableMinimum": "Stable minimum (simulated)",
  "demo.stableDeposit": "Stable deposit (simulated)",
  "nav.testnetReplay": "Testnet replay",
  "nav.verifyLedger": "Verify a ledger",
  "nav.language": "Language",
  "footer.poweredBy": "Powered by Fiber",
  "footer.filesLocal": "Files stay on this device",
  "footer.readOnly": "Read only",

  // Demo role tabs
  "role.Dashboard": "Dashboard",
  "role.Door": "Door",
  "role.RSVP": "RSVP",
  "role.Nodes": "Nodes",
  "role.Minimum dashboard": "Minimum dashboard",
  "role.My ticket": "My ticket",
  "role.My event": "My event",
  "role.tUSD demo": "tUSD demo",
  "role.tUSD Door": "tUSD Door",
  "role.tUSD RSVP": "tUSD RSVP",
  "role.tUSD minimum": "tUSD minimum",
  "role.tUSD ticket": "tUSD ticket",

  // Common UI
  "common.loading": "Loading…",
  "common.copy": "Copy",
  "common.copied": "Copied",
  "common.copyPrompt": "Copy this text",
  "common.keepAsIs": "Keep as is",
  "common.confirmHeading": "{label}?",
  "common.close": "Close",
  "common.done": "Done",
  "common.timeToCome": "Time to come",
  "common.yourEvent": "Your event",
  "common.venueToCome": "Venue to come",
  "common.admitOne": "ADMIT ONE",
  "common.returnableDeposit": "RETURNABLE DEPOSIT",
  "common.unknown": "Unknown",
  "common.ok": "OK",
  "common.error": "Error",
  "common.diskSimOnly": "Disk simulation only.",

  // Ticket / ledger statuses & release reasons
  "status.All": "All",
  "status.Pending": "Pending",
  "status.Checked in": "Checked in",
  "status.Registered": "Registered",
  "status.Open": "Open",
  "status.Issuing": "Issuing",
  "status.Locked": "Locked",
  "status.Refunding": "Refunding",
  "status.Settling": "Settling",
  "status.Refunded": "Refunded",
  "status.Forfeited": "Forfeited",
  "status.Withdrawn": "Withdrawn",
  "status.Expired": "Expired",
  "pill.Registered": "Interested",
  "pill.Open": "Awaiting deposit",
  "pill.Issuing": "Preparing",
  "pill.Refunding": "Releasing",
  "release.Door": "Door",
  "release.Withdrawal": "Withdrawal",
  "release.Quorum": "Quorum",
  "release.Other": "Other",
  "money.Held": "Held",
  "money.Released": "Released",
  "money.Forfeited": "Forfeited",
  "money.Pending": "Pending",

  // Limitations dialog
  "limitations.title": "Limitations",
  "limitations.simulated":
    "Payments and payouts are simulated. No funds move. tUSD has no fiat value. This demo uses no live UDT channel.",
  "limitations.testnet":
    "Testnet CKB and tUSD only. tUSD has no fiat value. A no-show can cost the deposit plus routing fees.",
  "limitations.operator":
    "The operator controls settlement and pays the fund separately. Staff can refuse a scan. Queued scans must arrive before close.",
  "limitations.signature":
    "A signature verifies the ledger. It cannot prove attendance, payment or beneficiary identity.",

  // Create event page
  "create.tag": "Organiser",
  "create.title": "Create event",
  "create.subtitle":
    "Free to attend. Guests get their deposit back at check-in.",
  "create.myEvents": "My events in this tab",
  "create.sectionDetails": "Event details",
  "create.eventName": "Event name",
  "create.eventNamePlaceholder": "Fiber Builders Night",
  "create.venue": "Venue or meeting place",
  "create.venuePlaceholder": "Studio 3, Taipei",
  "create.starts": "Starts",
  "create.ends": "Ends",
  "create.localTime": "Local time · {tz}",
  "create.cappedDemo":
    "Capped demo · 5 CKB maximum per ticket. Events must end within 24 hours.",
  "create.sectionDeposit": "Seat & deposit",
  "create.depositAsset": "Deposit asset",
  "create.tusdSimulated": "tUSD · simulated only",
  "create.tusdTestnet": "tUSD · testnet xUDT",
  "create.capacity": "Capacity",
  "create.depositPerGuest": "Deposit per guest",
  "create.hintTusdTestnet": "Whole testnet tUSD · six decimals · no fiat value",
  "create.hintTusdSimulated":
    "Whole tUSD · six decimals · simulated only, no live UDT or fiat value",
  "create.hintCkbValid": "Whole test CKB · no fiat value",
  "create.hintCkbInvalid": "Enter a whole CKB amount",
  "create.quorum": "Minimum seats to run",
  "create.quorumHint":
    "Zero disables the minimum. Otherwise check-in waits until start. If too few seats are locked, every hold goes to cancellation and the event closes.",
  "create.confirmationOpens": "Confirmation opens",
  "create.hourBefore": "{n} hour before",
  "create.hoursBefore": "{n} hours before",
  "create.noShowFund": "No-show fund",
  "create.defaultFund": "Community workshop fund",
  "create.closePolicy": "Close policy",
  "create.autoClose": "Auto-close 1 hour after end",
  "create.manualOnly": "Manual only",
  "create.closeHint":
    "Close from the scheduled end to collect no-shows. After 1 h 45 min, unresolved holds without a settlement attempt are released.",
  "create.fundHint":
    "Guests see this fund before they RSVP. The hub holds forfeits for manual payout.",
  "create.submit": "Create event",
  "create.ticketPreview": "TICKET PREVIEW",
  "create.seatsCount": "{n} SEATS",
  "create.howDepositsWork": "How deposits work",
  "create.howDepositsBody":
    "RSVP is free. Guests lock {asset} within {window} hours of the event. A door scan releases it. Close after the event ends to collect deposits from no-shows for {fund}.",
  "create.yourFund": "your fund",

  // Guide banner
  "guide.ariaLabel": "Guided demo",
  "guide.stepsStable": "tUSD · 5 steps",
  "guide.stepsNative": "1 minute · 5 steps",
  "guide.step0": "Check Alice in",
  "guide.step1": "Advance to the end",
  "guide.step2": "Close the event",
  "guide.step3": "Record fund payout",
  "guide.step4": "Verify the ledger",
  "guide.stepDone": "{name} complete",
  "guide.restart": "Restart to follow the guide.",
  "guide.verifySaved": "Verify a saved ledger",
  "guide.replayRuns": "Replay testnet runs",
  "guide.go": "Go",
  "guide.dismiss": "Dismiss guide",

  // Quorum box
  "quorum.missed": "Cancelled · Quorum not met",
  "quorum.met": "Quorum met",
  "quorum.minimum": "Minimum seats to run",
  "quorum.progressLabel": "Confirmed seats toward minimum",
  "quorum.progressText": "{seats} confirmed · {quorum} required",
  "quorum.missedBody":
    "All holds go to cancellation. No forfeits. Check your ticket and wallet for release.",
  "quorum.pendingBody":
    "Only holds the watcher confirms before start count. Pay early. If the minimum is missed, the event closes and the watcher requests cancellation.",
  "quorum.deciding": "Deciding quorum…",
  "quorum.checkIn": "Quorum check in {time}",

  // Timeline, Receipt, Payout, Commitment, Ledger, Liquidity
  "receipt.checking": "Checking SHA-256…",
  "receipt.matches": "SHA-256 matches",
  "receipt.mismatch": "SHA-256 mismatch",
  "receipt.unavailable": "SHA-256 unavailable",
  "receipt.hint":
    "Revealed preimage. A match confirms the hash only. Check your wallet for settlement.",
  "timeline.title": "Fiber timeline",
  "timeline.issued": "Invoice issued",
  "timeline.observed": "· Operator-observed",
  "timeline.payerPrefix": "Payer · ",
  "timeline.hubPrefix": "Hub · ",
  "timeline.attemptPrefix": "Attempt · ",
  "timeline.sidePayer": "Payer",
  "timeline.sideHub": "Hub",
  "timeline.expiry": "{side} TLC expiry · {when}",
  "timeline.notRefundDeadline": " · Not a refund deadline",
  "payout.simulated": "Simulated payout",
  "payout.manual": "Manual payout record",
  "payout.invoiceFee": "Invoice {amount} · fee {fee}",
  "payout.recorded": "Recorded {when}",
  "payout.confirmWithFund":
    " · The operator reports hub success. Confirm the amount and invoice hash with the fund.",
  "commitment.summary": "Checkpoint commitment · seq {seq}",
  "commitment.body":
    "Compare this value with an independent publication for the same event and sequence. ShowUp does not publish it.",
  "commitment.copy": "Copy commitment",
  "commitment.label": "Published commitment",
  "commitment.placeholder": "64 hex digits",
  "commitment.enter64": "Enter 64 hex digits",
  "commitment.matches": "Commitment matches",
  "commitment.mismatch": "Commitment mismatch",
  "ledger.title": "Public ledger",
  "ledger.download": "Download signed snapshot",
  "ledger.pinSummary": "Pin expected signer key",
  "ledger.pinLabel": "Trusted public key (base64)",
  "ledger.pinHint":
    "Confirm the key independently. A valid signature can be replayed.",
  "ledger.copyVerifyCmd": "Copy verification command",
  "ledger.verifyBtn": "Verify ledger signature",
  "ledger.verifyFailed": "✗ Verification failed · {reason}",
  "ledger.sigValid": "✓ Signature valid · {network}",
  "ledger.pinnedSigner": "Pinned signer verified · SHA-256 {fp}…",
  "ledger.unconfirmedSigner": "Unconfirmed signer · SHA-256 {fp}…",
  "ledger.receiptsVerified":
    "Receipts verified · {receipts}/{forfeits} forfeitures",
  "ledger.payoutVerified": "✓ Manual payout preimage verified",
  "ledger.noPayout": "– No payout recorded",
  "ledger.commitmentCalculated":
    "✓ Commitment calculated · compare independently below",
  "ledger.tusdDecimals": "✓ tUSD · 6 decimals",
  "ledger.differs":
    "Ledger differs from the verified snapshot. Refresh and verify again.",
  "ledger.findHash": "Find your payment hash",
  "ledger.findHashPlaceholder": "At least 6 hex digits, with or without 0x",
  "ledger.counts":
    "{total} invoices · {released} released · {forfeited} forfeited",
  "ledger.noMatch": "No matching payment hash.",
  "ledger.noInvoices": "No invoices yet.",
  "ledger.checkedIn": "Checked in",
  "ledger.historyWarning":
    "Ledger history warning · {detail} Saved head unchanged.",
  "ledger.ed25519Unavailable":
    "Ed25519 unavailable. Download the snapshot and use npm run verify.",
  "ledger.failPinnedDiffers": "Pinned signer differs",
  "ledger.failPayoutInvalid": "Payout attestation invalid",
  "ledger.failPayoutDiffers": "Payout differs from the displayed record",
  "ledger.failReceiptInvalid": "Invalid forfeiture receipt",
  "ledger.failCheckSignature": "Check the event, signer and signature",
  "liquidity.unavailable": "Hub liquidity · unavailable",
  "liquidity.inbound": "Hub liquidity · ≈ {inbound} {asset} inbound",
  "liquidity.needed":
    "{seats} remaining × {deposit} {asset} = {need} {asset} needed",
  "liquidity.progressLabel": "Estimated inbound coverage",
  "liquidity.low": "Low inbound liquidity for the remaining seats.",
  "liquidity.hint":
    "Ready {asset} channels combined. Individual routes may have less.",

  // Continuity messages
  "continuity.storageUnavailable": "Storage unavailable · continuity unchecked",
  "continuity.legacySnapshot": "Legacy snapshot · no chain",
  "continuity.unchecked":
    "Continuity unchecked · {detail} Saved head unchanged.",
  "continuity.unverifiedHistory":
    "Saved head or intermediate history could not be verified.",
  "continuity.firstHead": "First verified head · seq {seq}",
  "continuity.headNotSaved": "{message} · Head could not be saved",
  "continuity.sameHead": "Same verified head · seq {seq}",
  "continuity.extended": "Chain extended (seq {from} → {to})",

  // AnchorRow
  "anchor.directRun": "Direct run · private snapshot",
  "anchor.publicMock": "Separate public mock · docs/story/anchored.json",
  "anchor.anchored": "Sequence 2 anchored on CKB testnet · block {block}",
  "anchor.unanchored": "This session is unanchored.",

  // Guest RSVP & Pass
  "terms.scanToRelease": "Scan in to release {deposit} {asset}.",
  "terms.withdrawBefore": "Withdraw before {when} for the same refund.",
  "terms.tusdSimulated": "Simulated tUSD only. No live UDT or fiat value. ",
  "terms.tusdTestnet": "Testnet xUDT. No fiat value. ",
  "terms.missCheckinBefore":
    "If you miss check-in, the hub collects your deposit for ",
  "terms.missCheckinAfter": " at close. Payout is manual.",
  "terms.channelExpiry": "Your channel lists expiry at {when}. ",
  "terms.keepOnline":
    "Keep your node online. One direct test hold returned early after ShowUp stopped. Recovery can take longer and incur on-chain fees.",
  "terms.holdDetails": "Fiber hold details",
  "terms.checkinEnd": "Check-in can end from {end}.",
  "terms.autoCloseAt": "Auto-close at {when}.",
  "terms.manualCloseOnly": "Manual close only.",
  "terms.watcherCancel":
    "The watcher requests cancellation after {cutoff} if still open.",
  "terms.otherWallets":
    "Other wallets may lock funds for up to 14 days from payment. Check your sending channel for its actual expiry.",
  "terms.finalDelta": "Requested final delta from payment is {seconds} seconds.",
  "terms.hubTlcExpires": " Hub TLC expires {when}.",
  "terms.payerTlcExpires": " Payer TLC expires {when}.",
  "rsvp.tag": "Free RSVP",
  "rsvp.ended": "Registration ended",
  "rsvp.seatsLeft": "{left} of {capacity} seats left",
  "rsvp.counts": "{count} confirmed · {interested} interested",
  "rsvp.alias": "Door alias",
  "rsvp.aliasPlaceholder": "What should we call you?",
  "rsvp.waitlist": "Join the waitlist. All seats are taken.",
  "rsvp.interestOnly":
    "Free RSVP records interest only. The first confirmed deposits get seats.",
  "rsvp.comeBack": "Come back to lock your deposit from {when}",
  "rsvp.lockBeforeStart": "Lock your deposit before the start to confirm.",
  "rsvp.submit": "RSVP for free",
  "pay.title": "Lock {deposit} {asset}",
  "pay.costsTitle": "What this costs you",
  "pay.costsBody":
    "Scan in at the door or withdraw before start to release {deposit} {asset}. A no-show risks the deposit plus fees (demo cap 0.01 {asset}).",
  "pay.browserCheck": "Check your wallet’s expiry and fee before sending.",
  "pay.holdLimits": "Hold limits if paid now",
  "pay.directPrefix": "Direct · ",
  "pay.oneRouterPrefix": "One router · ",
  "pay.expiryFootnote":
    "Channel expiry limits aren’t refund deadlines. Recovery can take longer and cost fees.",
  "pay.tabDemo": "Demo wallet",
  "pay.tabNode": "Fiber node",
  "pay.tabBrowser": "Browser (experimental)",
  "pay.submitted": "Submitted · Waiting for the hub…",
  "pay.simulatedBalances": "Simulated balances · no real funds",
  "pay.custodialWallets": "Custodial testnet wallets · shared funds",
  "pay.retryOrSwitch": "Retry or switch wallets.",
  "pay.checkingPayment": "Checking payment status…",
  "pay.waitingHub": "Waiting for the hub to receive your deposit…",
  "pay.aliceDirect": "Alice · direct",
  "pay.bobBottle": "Bob · via Bottle",
  "pay.previewOnly":
    "Preview only. This invoice works only with the simulated demo wallets.",
  "pay.chooseCommand":
    "Choose one command for your route. Both cap fees at 0.01 {asset}. Other routers may require a longer expiry.",
  "pay.qrTitle": "Fiber payment invoice",
  "pay.testnetInvoice": "Testnet invoice",
  "pay.copyInvoice": "Copy invoice",
  "pay.checkBeforePaying": "Check before paying",
  "pay.preflightOk":
    "Invoice open and space available at {checked}. This does not reserve a seat. Only your node can check its route.",
  "pay.dryRunBefore": "On your own fnn node, append ",
  "pay.dryRunAfter":
    " to preview the route and fee before sending. The expiry limit does not force a route.",
  "pay.routeDirect": "Direct (+4 h)",
  "pay.routeOneRouter": "One router (+8 h)",
  "pay.labelDirect": "Direct channel to hub",
  "pay.labelRouted": "Via one router",
  "pay.copyDirectCmd": "Copy direct command",
  "pay.copyRoutedCmd": "Copy routed command",
  "pay.browserExperimental":
    "Experimental only. Requires a custom window.fiber.sendPayment adapter and a funded testnet node. Keep the node online.",
  "pay.browserCheckResult": "Check your browser wallet for the payment result.",
  "pay.payWithAdapter": "Pay with connected adapter",
  "pay.noWalletConnected":
    "No wallet connected. Use the Fiber node tab to copy the invoice into your browser wallet.",
  "pay.payOnce":
    "Pay once. A held payment stays in flight until release or settlement.",
  "pass.tag": "{name} / Private ticket",
  "pass.toEventEnd": "{time} TO EVENT END",
  "pass.checkInBeforeClose": "Check in before close",
  "pass.toConfirm": "{time} TO CONFIRM",
  "pass.confirmationClosed":
    "Confirmation closed. Late payments will be cancelled.",
  "pass.noteRegisteredBefore": "Return to confirm from {when}",
  "pass.noteRegisteredOpen": "Lock your deposit to get a door QR.",
  "pass.noteIssuing": "Preparing your invoice with the hub…",
  "pass.noteOpen": "Invoice ready. Waiting for payment.",
  "pass.noteLockedQuorum": "Wait for quorum confirmation before check-in.",
  "pass.noteLockedReady": "Show this QR at the door.",
  "pass.noteRefunding": "Releasing your deposit…",
  "pass.noteSettling": "Event closed. Waiting for settlement.",
  "pass.noteRefunded":
    "The hub cancelled the hold. Your wallet may label the payment Failed. This is expected.",
  "pass.noteForfeited": "The hub collected your deposit for {fund}.",
  "pass.noteExpired":
    "This reservation expired. Check your wallet for any outstanding channel release.",
  "pass.noteWithdrawn": "Your reservation was withdrawn.",
  "pass.outcomeReleased": "{deposit} {asset} released",
  "pass.outcomeForfeited": "{deposit} {asset} forfeited",
  "pass.routingFee": "{fee} routing fee",
  "pass.refundedIn": "Refunded in {ms} ms · Hub confirmation",
  "pass.spendableChange": "{wallet} spendable · {before} → {after}",
  "pass.channelObsSim":
    "Simulated channel observations. Other payments can affect balances.",
  "pass.channelObsShared":
    "Shared channel observations. Other payments can affect balances.",
  "pass.checkNodeRefunded":
    "Check your node for Failed and restored spendable funds.",
  "pass.checkNodeForfeited":
    "Check your node for Success and the routing fee.",
  "pass.copyGetPayment": "Copy get_payment command",
  "pass.waitlisted": "Waitlisted · Check back for a seat before the start.",
  "pass.getInvoice": "Get deposit invoice",
  "pass.allSeatsTaken": "All seats taken. Wait for an opening before paying.",
  "pass.savePrivateLink": "Save private link",
  "pass.addToCalendar": "Add to calendar",
  "pass.keepLinkHint": "Keep this link to return to your ticket.",
  "pass.verifyYourself": "Verify yourself",
  "pass.verifyYourselfHint":
    "Run on the sending node. Shared demo wallets need operator access. Failed is expected for a released hold.",
  "pass.copyPaymentHash": "Copy payment hash",
  "pass.cantMakeIt": "Can’t make it",
  "pass.cantMakeItDetail":
    "Give up your seat and release any active hold. This ticket won’t work at the door.",
  "pass.enlargeQr": "Enlarge ticket QR",
  "pass.checkinTicketTitle": "Check-in ticket",
  "pass.tapToEnlarge": "Tap QR to enlarge",
  "pass.fullScreenTicket": "Full screen ticket",
  "pass.enlargedQrTitle": "Enlarged ticket QR",
  "calendar.alarmDescription":
    "ShowUp confirmation opens. Use your private ticket to lock a seat.",

  // Host Dashboard, Door, Nodes
  "share.doorQr": "Door QR",
  "share.rsvpQr": "RSVP QR",
  "share.staffDesc":
    "Staff only. Anyone with this link can view the roster and check guests in.",
  "share.guestDesc": "Share this code with guests to collect free RSVPs.",
  "share.copyDoorLink": "Copy door link",
  "share.copyRsvpLink": "Copy RSVP link",
  "guests.title": "Guest list · {shown} / {total}",
  "guests.exportCsv": "Export CSV",
  "guests.search": "Search roster",
  "guests.searchPlaceholder": "Find an alias",
  "guests.status": "Ticket status",
  "guests.none": "No matching guests.",
  "guests.lockedAt": "Locked {when}",
  "guests.checkedAt": "Checked in {when}",
  "guests.finishedAt": "Finished {when}",
  "dash.tagClosed": "Event closed",
  "dash.tagOpen": "Organiser dashboard",
  "dash.meta": "{when} {tz} · {venue} · {capacity} seats",
  "dash.metaTusdSim": " · Simulated tUSD · 6 decimals",
  "dash.metaTusdLive": " · Testnet xUDT · 6 decimals",
  "dash.releasedBreakdown": "Door {door} · Withdrawal {withdrawal}",
  "dash.releasedQuorum": " · Quorum {quorum}",
  "dash.releasedOther": " · Other {other}",
  "dash.seatsUsed": "Seats used · {count} / {capacity}",
  "dash.seats": "Seats · {count} / {capacity}",
  "dash.seatsSummary":
    "{tickets} tickets · {interested} interested · {locked} locked",
  "dash.checkedInHeading": "Checked in · {checked} / {count}",
  "dash.releasesSummary":
    "Released at door {door} · Withdrawals {withdrawal} · Other releases {other}",
  "dash.quorumReleases": " · Quorum releases {quorum}",
  "dash.outcomes": "Outcomes",
  "dash.outcomesSummary":
    "{forfeited} forfeited · {withdrawn} withdrawn unpaid · {expired} expired · {pending} pending",
  "dash.fiberActivity": "Fiber activity",
  "dash.activityHint": "Recent calls since restart · newest first",
  "dash.activityEmpty": "Waiting for a ticket request.",
  "dash.simTag": "sim",
  "dash.msTag": "{ms} ms",
  "dash.payerFee": " · {fee} payer fee",
  "dash.showLatestFive": "Show latest five",
  "dash.showAll": "Show all {n}",
  "dash.doorScanner": "Door scanner",
  "dash.rsvpPage": "RSVP page",
  "dash.privateLink": "Private dashboard link",
  "dash.staffAccess": "Staff access",
  "dash.rotateDoor": "Rotate door link",
  "dash.rotateDoorDetail":
    "Revoke the current link for all staff immediately. Share the new Door QR with trusted staff. Existing check-ins stay recorded.",
  "dash.privacyHint":
    "Keep the dashboard private. Send staff the door link and guests the RSVP link.",
  "dash.collectedOnHub": "{amount} {asset} collected on hub",
  "dash.payoutRecorded": "Payout recorded",
  "dash.owedAmount": "Owed {amount} {asset}",
  "dash.nothingOwed": "Nothing owed",
  "dash.noShowSingular": "{count} no-show",
  "dash.noShowPlural": "{count} no-shows",
  "dash.forfeitBreakdown":
    "{noShows} × {deposit} {asset} · Payer fees on forfeits {fees}",
  "dash.feesUnknown": "unknown (external or unconfirmed)",
  "dash.payManually": "Pay the fund manually.",
  "dash.beneficiaryInvoice": "Paid beneficiary invoice",
  "dash.beneficiaryHint":
    "Use the fund’s original signed SHA-256 testnet invoice for at least {amount} {asset} paid from the hub.",
  "dash.recordPayout": "Record payout",
  "dash.recordPayoutSim":
    "Add a simulated payout receipt to the ledger? No funds move.",
  "dash.recordPayoutLive":
    "Permanently publish the payment hash, preimage, amount and fee? Confirm disclosure approval first. This sends no funds.",
  "dash.closeInfo":
    "Close from {end}. {policy} Close before {cutoff} or unclaimed deposits are released. {minutes} min until {untilKind}.",
  "dash.untilAutoClose": "auto-close",
  "dash.untilCutoff": "cutoff",
  "dash.advanceEnd": "Advance to event end",
  "dash.closeEvent": "Close event",
  "dash.closeEventDetail":
    "End check-in and settle {locked} outstanding holds for {fund}. This is final.",
  "dash.statusCancelled": "Cancelled",
  "dash.statusClosedCutoff": "Closed after cutoff · No new forfeits",
  "dash.statusClosed": "Closed",
  "camera.unavailable": "Camera unavailable. Search by alias below.",
  "camera.ariaLabel": "Ticket camera",
  "camera.stop": "Stop camera",
  "door.accessDenied":
    "Door access denied. Ask the organiser for a new staff link.",
  "door.revokedQueued":
    "Rejected · link revoked ({count} queued). Confirm attendance with the organiser for {names}.",
  "door.queueUnavailable": "Queue storage unavailable.",
  "door.waitingRoster": "{net} · Waiting for the door roster. {count} queued.",
  "door.retryNow": "Retry now",
  "door.tag": "Door scanner",
  "door.checkedInCount": "Checked in {checked} / {count}",
  "door.queuedSuffix": " · {count} queued",
  "door.enableSound": "Enable sound",
  "door.mute": "Mute",
  "door.onDevice": "On device",
  "door.netConnecting": "Connecting",
  "door.netOnline": "Online",
  "door.netDegraded": "Degraded",
  "door.netOffline": "Offline",
  "door.scansNotSaved": " · scans not saved",
  "door.attendanceLabel": "Attendance",
  "door.storageBlocked":
    "Tab storage unavailable. Scanning paused. Restore storage and reload this door link.",
  "door.queuedTitle": "Queued · not yet released",
  "door.queuedHint":
    "Keep this tab open. Reconnect before close and confirm each release.",
  "door.unknownTicket": "Unknown ticket",
  "door.unknownTicketPrefix": "Unknown ticket · {prefix}",
  "door.checkinEnded": "Check-in has ended.",
  "door.quorumWaiting": "{time} · Check-in opens if the minimum is met.",
  "door.scanTicket": "Scan a ticket",
  "door.scanAgain": "Scan again",
  "door.ticketRead": "Ticket read",
  "door.alreadyCheckedIn": "Already checked in",
  "door.refundedIn": "Refunded in {ms} ms · {deposit} {asset}",
  "door.releasePending": "Release pending",
  "door.keepTabSync": "Keep this tab open until the scan syncs.",
  "door.lastScans": "Last 10 scans · {count}",
  "door.lastScansEmpty": "Completed scans appear here.",
  "door.msToDecision": "{ms} ms to decision",
  "door.findGuest": "Find a guest",
  "door.findGuestPlaceholder": "Search by alias",
  "door.checkIn": "Check in",
  "door.checkInDetail":
    "Check in {name} without scanning? This releases {deposit} {asset}. Confirm the guest’s identity first.",
  "door.errInvoiceQr": "Payment invoice. Scan the door ticket instead.",
  "door.errScanNotSaved": "Scan not saved · restore tab storage and rescan",
  "door.errUnknownTicket": "Rejected · unknown ticket",
  "door.errEventClosed": "Rejected · event closed",
  "door.errLinkRevoked": "Rejected · link revoked",
  "door.errRejected": "Rejected · {detail}",
  "nodes.title": "Node panel",
  "nodes.subtitleSim":
    "Simulated CKB and tUSD channels · Spendable balance excludes outgoing holds.",
  "nodes.subtitleLive":
    "Testnet CKB and tUSD channels · Spendable balance excludes outgoing holds.",
  "nodes.versionPeers": "fnn {version} · {peers} peers",
  "nodes.offline": "Offline or incompatible",
  "nodes.channelHeader": "CH {n} · {state}",
  "nodes.spendable": "spendable",
  "nodes.localRemote": "Local {local} · Remote {remote}",
  "nodes.holds": "Incoming holds {incoming} {asset} · Outgoing holds {outgoing} {asset}",
  "nodes.recentRpc": "Recent RPC actions",
  "nodes.recentRpcHint": "Local process · newest first · read calls omitted",
  "nodes.noActions": "No actions yet.",

  // My events (tab bookmarks)
  "events.summary": "My events",
  "events.saveDesc":
    "This tab can remember private dashboard links. Anyone with access can close events. Use only on a trusted device.",
  "events.storageUnavailableSave":
    "Storage unavailable. Keep your private link separately.",
  "events.forgetThis": "Forget this event",
  "events.saveInTab": "Save in this tab",
  "events.viewCount": "View my events ({n})",
  "events.listDesc":
    "Private to this tab. Totals reflect available dashboards when you open this list.",
  "events.storageUnavailableList":
    "Storage unavailable. Keep private dashboard links separately.",
  "events.empty": "Open a dashboard and choose My events to save a link.",
  "events.checkedInTotal": "{n} checked in",
  "events.forfeitedTotal": " · {total} {asset} forfeited",
  "events.stateMinimumMissed": "Minimum missed",
  "events.statePayoutPending": "Payout pending",
  "events.stateClosed": "Closed",
  "events.stateCloseDue": "Close due",
  "events.stateOpen": "Open",
  "events.cardSummary":
    "{count} / {capacity} seats · {held} held · {released} released · {forfeited} forfeited ({asset})",
  "events.itemFallback": "Event {n} · {state}",
  "events.unavailable": "Unavailable",
  "events.forget": "Forget",
  "events.createAnother": "Create another event",

  // Verify a ledger page
  "verify.title": "Verify a ledger",
  "verify.intro":
    "Choose a v3 CKB or v4 tUSD snapshot, or consecutive checkpoints. Files stay in this tab. We check them in sequence order. A signature alone cannot establish who signed or attended.",
  "verify.loadMock": "Load public mock example",
  "verify.tamperDeposit": "Try changing the deposit +1",
  "verify.exampleHint":
    "The example uses its bundled signer pin. For your files, get the public key independently.",
  "verify.signerPinLabel": "Signer public key (optional)",
  "verify.signerPinPlaceholder": "Base64 Ed25519 key",
  "verify.snapshotsLabel": "Signed snapshots",
  "verify.checking": "Checking…",
  "verify.check.Signer pin": "Signer pin",
  "verify.check.Metadata": "Metadata",
  "verify.check.Signature": "Signature",
  "verify.check.Receipts": "Receipts",
  "verify.check.Arithmetic": "Arithmetic",
  "verify.check.Payout preimage": "Payout preimage",
  "verify.check.History link": "History link",
  "verify.check.Commitment": "Commitment",
  "verify.failed": "Failed",
  "verify.notChecked": "Not checked",
  "verify.signerSha": "Signer SHA-256 · {fp}",
  "verify.matchesOutputBefore": "Matches CKB testnet output 0 of ",
  "verify.matchesOutputAfter":
    " (block {block}). Bundled record only. Check chain inclusion on the explorer.",
  "verify.passPin": "Public key matches",
  "verify.passMetaV4Sim": "v4 · tUSD · 6 decimals · simulation only",
  "verify.passMetaV4Live": "v4 · tUSD · 6 decimals · testnet xUDT",
  "verify.passMetaV3": "v3 · CKB",
  "verify.passSig": "Ed25519 valid",
  "verify.passReceipts": "{receipts}/{forfeits} supplied proofs verified",
  "verify.passArithmetic": "Payout covers forfeits",
  "verify.passPayoutPreimage": "Hash matches",
  "verify.passCheckpoints": "{n} consecutive checkpoints",
  "verify.summary": "{net} · sequence {seq}{anchor}{missing}",
  "verify.summaryMock": " · public mock",
  "verify.summaryNoAnchor": ", no anchor record",
  "verify.summaryMissingReceipts":
    " · Missing receipts ({receipts}/{forfeits} verified)",
  "verify.errChooseVersion": "Choose v3 or v4 ledger snapshots.",
  "verify.errDuplicateCheckpoint": "Duplicate checkpoint.",
  "verify.errUnavailable":
    "Verification unavailable. Check the files and browser support for Ed25519.",
  "verify.errBadJson": "Could not read snapshot JSON.",

  // Event report
  "report.button": "Event report",
  "report.back": "Back to dashboard",
  "report.print": "Print / PDF",
  "report.printHint":
    "Disable print headers and footers to keep your dashboard URL private.",
  "report.headerTitle": "ShowUp / Event report",
  "report.netTusdSim": "Simulated tUSD · 6 decimals",
  "report.netTusdLive": "Testnet tUSD · 6 decimals",
  "report.closedPrefix": "Closed ",
  "report.eventId": "{iso} · Event ID {id}",
  "report.attendanceHeading": "Attendance & outcomes",
  "report.attendanceRate": "Attendance rate · {rate}",
  "report.ofInvoices": " of {total} invoices · {checked} checked in",
  "report.releasedForfeited": "{refunded} released · {forfeited} forfeited",
  "report.otherOutcomes":
    "{expired} expired · {withdrawn} withdrawn · {pending} pending",
  "report.interim":
    "Interim totals · reopen after pending invoices resolve.",
  "report.settlementHeading": "Settlement · {fund}",
  "report.rowDeposit": "Deposit per seat",
  "report.rowReleasedAll": "Released across all invoices",
  "report.rowReturnedAttendees": "Deposits returned to attendees",
  "report.rowForfeited": "Forfeited to hub",
  "report.rowPayerFees": "Payer fees on forfeits¹",
  "report.rowManualPayout": "Manual payout",
  "report.rowPayoutFee": "Payout fee",
  "report.payoutRecorded": "Recorded · {amount}",
  "report.payoutOwed": "Owed · {amount}",
  "report.payoutNone": "None due",
  "report.shannons": "{formatted} · {raw} shannons",
  "report.baseUnits": "{formatted} · {raw} base units",
  "report.payoutHash": "Payout hash ",
  "report.checkpointHeading":
    "Signed checkpoint · v{version} · sequence {seq}",
  "report.checkpointSummary":
    "Signature valid · {receipts}/{forfeited} forfeiture receipts verified",
  "report.checkpointPayout": " · payout preimage verified",
  "report.headSha": "Head SHA-256 ",
  "report.commitmentLabel": "showup:anchor:v1 commitment ",
  "report.footnote":
    "¹ Title, time zone and payer fees are unsigned. Attendee returns count checked-in refunds only. Check the signer and commitment independently. Signatures cannot prove attendance or identify the beneficiary.",
  "report.errChanged": "Ledger changed. Refresh the dashboard and try again.",

  // Testnet replay & recordings
  "replay.eyebrow": "Fiber testnet · {date} · fnn 0.10.1",
  "replay.dateDec14": "14 Dec 2026",
  "replay.dateDec15": "15 Dec 2026",
  "replay.title": "Testnet replay",
  "replay.subtitle": "Read-only archive · 4 seconds per step · No payments",
  "replay.runsLabel": "Recorded runs",
  "replay.stepCounter": "Step {n} / {total}",
  "replay.walletHub": "Hub",
  "replay.balanceLocal": "{wallet} local · test {asset}",
  "replay.balanceSpendable": "{wallet} spendable · test {asset}",
  "replay.to": "to",
  "replay.prevStep": "Previous step",
  "replay.nextStep": "Next step",
  "replay.playAgain": "Play again",
  "replay.pause": "Pause",
  "replay.play": "Play",
  "replay.paymentHash": "Fiber payment hash",
  "replay.stepsLabel": "Replay steps",
  "replay.source": "Source · {source}",
  "replay.run.0.name": "Direct payout",
  "replay.run.0.context":
    "Browser · Simulated camera · Both guests used Alice’s direct wallet.",
  "replay.run.0.step.0.title": "First seat locked",
  "replay.run.0.step.0.detail":
    "The hub received the first hold. One test CKB left Alice’s spendable balance. The hub’s local balance stayed at 51 CKB.",
  "replay.run.0.step.1.title": "Check-in released the hold",
  "replay.run.0.step.1.detail":
    "The hub cancelled the invoice. The payer reported Failed and the full deposit came back. Fee paid 0 CKB.",
  "replay.run.0.step.2.title": "Second seat locked",
  "replay.run.0.step.2.detail":
    "The second guest locked a fresh invoice for 1 CKB from the same wallet. This ticket never reached the door.",
  "replay.run.0.step.3.title": "No-show settled",
  "replay.run.0.step.3.detail":
    "At close the hub reported Paid and Alice reported Success. Alice had 498 CKB left to spend. The workshop fund was still owed 1 CKB.",
  "replay.run.0.step.4.title": "Manual payout recorded",
  "replay.run.0.step.4.detail":
    "An operator paid Alice as the stand-in fund outside ShowUp. The hub returned to 51 CKB. The dashboard accepted the receipt at zero fee.",
  "replay.run.1.name": "Direct tUSD",
  "replay.run.1.context":
    "ShowUp engine · Direct testnet xUDT channel · Both tickets used Alice’s wallet.",
  "replay.run.1.step.0.title": "Door deposit held",
  "replay.run.1.step.0.detail":
    "The hub saw Received. Alice had 5 tUSD pending on the direct channel.",
  "replay.run.1.step.1.title": "Check-in cancelled the invoice",
  "replay.run.1.step.1.detail":
    "Alice’s payment ended Failed. All 5 tUSD became spendable again.",
  "replay.run.1.step.2.title": "Second deposit held",
  "replay.run.1.step.2.detail":
    "A new invoice held 5 tUSD. The hub’s local balance was still 5 tUSD.",
  "replay.run.1.step.3.title": "No-show paid at close",
  "replay.run.1.step.3.detail":
    "The hub saw Paid and Alice saw Success. The direct payment cost zero routing fees.",
  "replay.run.2.name": "Via Bottle",
  "replay.run.2.context":
    "HTTP · 05:06 UTC · Grouped by ticket. Times are observation bounds.",
  "replay.run.2.step.0.title": "Alice locked directly",
  "replay.run.2.step.0.observed": "642 ms to lock",
  "replay.run.2.step.0.detail":
    "The hub received a direct hold. Alice’s starting balance already excluded 1 CKB in a separate timeout test.",
  "replay.run.2.step.1.title": "Door refund",
  "replay.run.2.step.1.observed": "121 ms to balance",
  "replay.run.2.step.1.detail":
    "A QR token check-in cancelled Alice’s invoice. The payer reported Failed and her balance recovered in full.",
  "replay.run.2.step.2.title": "Bob locked via Bottle",
  "replay.run.2.step.2.observed": "1777 ms to lock",
  "replay.run.2.step.2.detail":
    "Bob’s route through Bottle reserved the 1 CKB deposit plus a 0.001 CKB routing fee.",
  "replay.run.2.step.3.title": "Bob forfeited at close",
  "replay.run.2.step.3.observed": "1043 ms to balance",
  "replay.run.2.step.3.detail":
    "No spendable change · Hub +1 CKB. Bob’s payment succeeded. The 0.001 CKB fee was held at lock.",
  "replay.run.3.name": "Missed minimum",
  "replay.run.3.context":
    "CLI · Two seats locked against a minimum of three. Both holds cancelled.",
  "replay.run.3.step.0.title": "Direct seat locked",
  "replay.run.3.step.0.detail":
    "Alice’s direct hold was in flight. Both ends of the channel showed the same payment hash.",
  "replay.run.3.step.1.title": "Routed seat locked",
  "replay.run.3.step.1.detail":
    "Bob’s hold through Bottle was also in flight. Only two guests had committed when the event started.",
  "replay.run.3.step.2.title": "Alice’s balance restored",
  "replay.run.3.step.2.detail":
    "The engine closed the event below minimum and cancelled both invoices. Alice recovered her deposit first.",
  "replay.run.3.step.3.title": "Bob’s balance restored",
  "replay.run.3.step.3.detail":
    "Bob’s payment stayed in flight briefly after cancellation. His deposit and reserved routing fee both came back. Neither guest paid a fee.",
} as const;

export type DictKey = keyof typeof en;

export const zh: Record<DictKey, string> = {
  // 文档 / 壳层 / 导航
  "doc.titleSimulated": "ShowUp · 模拟 Fiber",
  "doc.titleTestnet": "ShowUp · Fiber 测试网",
  "doc.thirdPartyNotices": "第三方开源声明",
  "doc.diskStartError":
    "无法启动模拟沙盒。请使用支持 JavaScript 和 WebAssembly 的现代浏览器打开此文件。",
  "nav.offlineVerification": "离线验证",
  "nav.archivedTestnet": "测试网归档",
  "nav.testnetDemo": "测试网演示",
  "nav.simulatedFiber": "模拟 Fiber",
  "nav.fiberTestnet": "Fiber 测试网",
  "nav.createEvent": "创建活动",
  "nav.nodePanel": "节点面板",
  "nav.reloadToReset": "刷新可重置",
  "nav.demoRoles": "演示角色",
  "demo.fund": "工作坊基金",
  "demo.minimum": "最低 3 人成团",
  "demo.stableMinimum": "稳定币成团（模拟）",
  "demo.stableDeposit": "稳定币押金（模拟）",
  "nav.testnetReplay": "测试网回放",
  "nav.verifyLedger": "验证账本",
  "nav.language": "语言切换",
  "footer.poweredBy": "基于 Fiber 构建",
  "footer.filesLocal": "文件仅在本地处理",
  "footer.readOnly": "只读归档",

  // 演示角色导航
  "role.Dashboard": "控制台",
  "role.Door": "签到台",
  "role.RSVP": "报名页",
  "role.Nodes": "节点",
  "role.Minimum dashboard": "成团控制台",
  "role.My ticket": "我的门票",
  "role.My event": "我的活动",
  "role.tUSD demo": "tUSD 演示",
  "role.tUSD Door": "tUSD 签到台",
  "role.tUSD RSVP": "tUSD 报名页",
  "role.tUSD minimum": "tUSD 成团",
  "role.tUSD ticket": "tUSD 门票",

  // 通用 UI
  "common.loading": "加载中…",
  "common.copy": "复制",
  "common.copied": "已复制",
  "common.copyPrompt": "复制以下内容",
  "common.keepAsIs": "取消",
  "common.confirmHeading": "确认{label}？",
  "common.close": "关闭",
  "common.done": "完成",
  "common.timeToCome": "时间待定",
  "common.yourEvent": "你的活动",
  "common.venueToCome": "地点待定",
  "common.admitOne": "单人入场券",
  "common.returnableDeposit": "可退押金",
  "common.unknown": "未知",
  "common.ok": "正常",
  "common.error": "错误",
  "common.diskSimOnly": "仅支持离线模拟模式。",

  // 门票 / 账本状态与退回原因
  "status.All": "全部",
  "status.Pending": "待签到",
  "status.Checked in": "已签到",
  "status.Registered": "已报名",
  "status.Open": "待付押金",
  "status.Issuing": "开单中",
  "status.Locked": "已锁定",
  "status.Refunding": "退回中",
  "status.Settling": "结算中",
  "status.Refunded": "已退回",
  "status.Forfeited": "已扣除",
  "status.Withdrawn": "已退出",
  "status.Expired": "已过期",
  "pill.Registered": "已登记意向",
  "pill.Open": "待锁定押金",
  "pill.Issuing": "准备账单中",
  "pill.Refunding": "正在退回押金",
  "release.Door": "签到退回",
  "release.Withdrawal": "主动退出",
  "release.Quorum": "未成团退回",
  "release.Other": "其他退回",
  "money.Held": "冻结中",
  "money.Released": "已退回",
  "money.Forfeited": "已扣除",
  "money.Pending": "处理中",

  // 局限性说明弹窗
  "limitations.title": "使用说明与限制",
  "limitations.simulated":
    "当前所有支付与拨付均为本地模拟，不发生真实资金流转。tUSD 无法币价值，此演示不连接实时 UDT 通道。",
  "limitations.testnet":
    "仅限测试网 CKB 与 tUSD，tUSD 无法币价值。缺席将损失押金及相关路由费。",
  "limitations.operator":
    "运营方控制结算流程，并需另行向基金拨付。现场工作人员有权拒绝扫码，离线排队的签到记录必须在结算前同步。",
  "limitations.signature":
    "数字签名仅用于验证账本未被篡改，无法证明实际到场情况、真实支付或收款方身份。",

  // 创建活动页
  "create.tag": "主办方",
  "create.title": "创建活动",
  "create.subtitle": "免费参与，嘉宾现场签到后押金全额退回。",
  "create.myEvents": "当前标签页的我的活动",
  "create.sectionDetails": "活动信息",
  "create.eventName": "活动名称",
  "create.eventNamePlaceholder": "Fiber Builders Night",
  "create.venue": "活动地点",
  "create.venuePlaceholder": "台北 Studio 3",
  "create.starts": "开始时间",
  "create.ends": "结束时间",
  "create.localTime": "本地时间 · {tz}",
  "create.cappedDemo":
    "受限演示 · 单票最高 5 CKB，且活动必须在 24 小时内结束。",
  "create.sectionDeposit": "名额与押金",
  "create.depositAsset": "押金资产",
  "create.tusdSimulated": "tUSD · 仅模拟",
  "create.tusdTestnet": "tUSD · 测试网 xUDT",
  "create.capacity": "名额上限",
  "create.depositPerGuest": "每位嘉宾押金",
  "create.hintTusdTestnet": "整数测试网 tUSD · 6 位小数 · 无法币价值",
  "create.hintTusdSimulated":
    "整数 tUSD · 6 位小数 · 仅本地模拟，无实时 UDT 或法币价值",
  "create.hintCkbValid": "整数测试网 CKB · 无法币价值",
  "create.hintCkbInvalid": "请输入正整数 CKB 金额",
  "create.quorum": "最低成团人数",
  "create.quorumHint":
    "填 0 表示不设最低人数。否则需等到活动开始时核验成团；若锁定人数不足，所有冻结押金将自动取消并关闭活动。",
  "create.confirmationOpens": "开放锁定押金时间",
  "create.hourBefore": "开始前 {n} 小时",
  "create.hoursBefore": "开始前 {n} 小时",
  "create.noShowFund": "缺席基金",
  "create.defaultFund": "社区工作坊基金",
  "create.closePolicy": "结束结算方式",
  "create.autoClose": "活动结束 1 小时后自动结算",
  "create.manualOnly": "仅手动结算",
  "create.closeHint":
    "活动到达预定结束时间后即可关闭并结算缺席押金。若超过 1 小时 45 分钟仍未发起结算，未处理的冻结将自动退回。",
  "create.fundHint":
    "嘉宾报名时会看到此基金名称。缺席押金由枢纽暂存，随后手动拨付。",
  "create.submit": "创建活动",
  "create.ticketPreview": "门票预览",
  "create.seatsCount": "{n} 个名额",
  "create.howDepositsWork": "押金如何运作",
  "create.howDepositsBody":
    "报名免费。嘉宾需在活动开始前 {window} 小时内锁定 {asset} 押金，现场签到扫码即刻退回。活动结束后关闭活动，缺席者押金将归入「{fund}」。",
  "create.yourFund": "指定基金",

  // 新手引导条
  "guide.ariaLabel": "互动演示引导",
  "guide.stepsStable": "tUSD · 5 步体验",
  "guide.stepsNative": "1 分钟 · 5 步体验",
  "guide.step0": "为 Alice 签到",
  "guide.step1": "快进至活动结束",
  "guide.step2": "关闭并结算活动",
  "guide.step3": "登记基金拨付",
  "guide.step4": "验证账本签名",
  "guide.stepDone": "{name}（已完成）",
  "guide.restart": "请刷新页面以重新开始引导。",
  "guide.verifySaved": "验证已保存的账本",
  "guide.replayRuns": "查看测试网回放",
  "guide.go": "前往",
  "guide.dismiss": "关闭引导",

  // 成团进度条
  "quorum.missed": "已取消 · 未达最低成团人数",
  "quorum.met": "已成团",
  "quorum.minimum": "最低成团人数",
  "quorum.progressLabel": "已确认席位占最低成团人数进度",
  "quorum.progressText": "已确认 {seats} 人 · 需 {quorum} 人",
  "quorum.missedBody":
    "所有冻结押金均会取消，不会扣除。请在门票和钱包中查看退回状态。",
  "quorum.pendingBody":
    "仅计入活动开始前经监听服务确认的冻结押金，请尽早支付。若未达最低人数，活动将关闭并自动发起取消。",
  "quorum.deciding": "正在核验成团状态…",
  "quorum.checkIn": "距离成团核验还剩 {time}",

  // 时间线 / 收据 / 拨付 / 承诺值 / 账本 / 流动性
  "receipt.checking": "正在校验 SHA-256…",
  "receipt.matches": "SHA-256 校验通过",
  "receipt.mismatch": "SHA-256 不匹配",
  "receipt.unavailable": "无法校验 SHA-256",
  "receipt.hint": "已披露的支付原像。匹配仅证明哈希一致，实际结算请以钱包为准。",
  "timeline.title": "Fiber 支付时间线",
  "timeline.issued": "已开具账单",
  "timeline.observed": "· 运营方观测记录",
  "timeline.payerPrefix": "付款方 · ",
  "timeline.hubPrefix": "枢纽 · ",
  "timeline.attemptPrefix": "调用 · ",
  "timeline.sidePayer": "付款方",
  "timeline.sideHub": "枢纽",
  "timeline.expiry": "{side} TLC 到期时间 · {when}",
  "timeline.notRefundDeadline": " · 非退款截止时间",
  "payout.simulated": "模拟拨付记录",
  "payout.manual": "手动拨付记录",
  "payout.invoiceFee": "账单金额 {amount} · 手续费 {fee}",
  "payout.recorded": "登记于 {when}",
  "payout.confirmWithFund":
    " · 运营方已报告枢纽支付成功，请向基金方核实金额与账单哈希。",
  "commitment.summary": "检查点承诺值 · 序号 {seq}",
  "commitment.body":
    "请将该值与独立渠道发布的同活动同序号承诺值比对。ShowUp 不会主动公布该值。",
  "commitment.copy": "复制承诺值",
  "commitment.label": "外部公布的承诺值",
  "commitment.placeholder": "64 位十六进制字符",
  "commitment.enter64": "请输入 64 位十六进制字符",
  "commitment.matches": "承诺值匹配",
  "commitment.mismatch": "承诺值不匹配",
  "ledger.title": "公开账本",
  "ledger.download": "下载签名快照",
  "ledger.pinSummary": "固定预期签名公钥",
  "ledger.pinLabel": "受信任公钥（Base64）",
  "ledger.pinHint": "请通过独立渠道确认公钥，有效签名本身存在被重放的可能。",
  "ledger.copyVerifyCmd": "复制验证命令",
  "ledger.verifyBtn": "验证账本签名",
  "ledger.verifyFailed": "✗ 验证失败 · {reason}",
  "ledger.sigValid": "✓ 签名有效 · {network}",
  "ledger.pinnedSigner": "已验证固定签名方 · SHA-256 {fp}…",
  "ledger.unconfirmedSigner": "未固定签名方 · SHA-256 {fp}…",
  "ledger.receiptsVerified": "扣除收据已验 · {receipts}/{forfeits} 笔",
  "ledger.payoutVerified": "✓ 手动拨付原像已验证",
  "ledger.noPayout": "– 尚未登记拨付",
  "ledger.commitmentCalculated": "✓ 已计算承诺值 · 请在下方独立核对",
  "ledger.tusdDecimals": "✓ tUSD · 6 位小数",
  "ledger.differs": "当前账本与已验证快照不一致，请刷新后重新验证。",
  "ledger.findHash": "查找你的支付哈希",
  "ledger.findHashPlaceholder": "至少 6 位十六进制（可含 0x）",
  "ledger.counts": "共 {total} 笔账单 · 退回 {released} 笔 · 扣除 {forfeited} 笔",
  "ledger.noMatch": "未找到匹配的支付哈希。",
  "ledger.noInvoices": "暂无账单记录。",
  "ledger.checkedIn": "已签到",
  "ledger.historyWarning": "账本历史告警 · {detail}已保存的快照头未更改。",
  "ledger.ed25519Unavailable":
    "当前浏览器不支持 Ed25519。请下载快照并使用 npm run verify 验证。",
  "ledger.failPinnedDiffers": "与固定的签名公钥不一致",
  "ledger.failPayoutInvalid": "拨付证明无效",
  "ledger.failPayoutDiffers": "拨付信息与页面展示记录不一致",
  "ledger.failReceiptInvalid": "扣除收据无效",
  "ledger.failCheckSignature": "请检查活动 ID、签名公钥与签名内容",
  "liquidity.unavailable": "枢纽流动性 · 暂不可用",
  "liquidity.inbound": "枢纽流动性 · 约 {inbound} {asset} 入站容量",
  "liquidity.needed":
    "剩余 {seats} 名额 × {deposit} {asset} = 需 {need} {asset}",
  "liquidity.progressLabel": "预计入站流动性覆盖率",
  "liquidity.low": "剩余名额的入站流动性不足。",
  "liquidity.hint": "以上为所有就绪 {asset} 通道合计容量，单条路由可用额度可能更低。",

  // 账本连续性提示
  "continuity.storageUnavailable": "本地存储不可用 · 未检查历史连续性",
  "continuity.legacySnapshot": "旧版快照 · 无链式记录",
  "continuity.unchecked": "未检查连续性 · {detail}已保存的快照头未更改。",
  "continuity.unverifiedHistory": "已保存的快照头或中间历史记录无法验证。",
  "continuity.firstHead": "首次验证的快照头 · 序号 {seq}",
  "continuity.headNotSaved": "{message} · 快照头未能保存",
  "continuity.sameHead": "与已验证快照头一致 · 序号 {seq}",
  "continuity.extended": "历史链已延续（序号 {from} → {to}）",

  // 链上锚定行
  "anchor.directRun": "直连实测 · 私有快照",
  "anchor.publicMock": "独立公开模拟示例 · docs/story/anchored.json",
  "anchor.anchored": "序号 2 已锚定至 CKB 测试网 · 区块 {block}",
  "anchor.unanchored": "当前会话尚未上链锚定。",

  // 嘉宾报名与门票页
  "terms.scanToRelease": "现场扫码签到即可退回 {deposit} {asset}。",
  "terms.withdrawBefore": "在 {when} 前主动退出同样全额退回。",
  "terms.tusdSimulated": "仅模拟 tUSD，无实时 UDT 或法币价值。",
  "terms.tusdTestnet": "测试网 xUDT，无法币价值。",
  "terms.missCheckinBefore": "若缺席未签到，活动关闭时枢纽将扣除押金并归入 ",
  "terms.missCheckinAfter": "，随后手动拨付。",
  "terms.channelExpiry": "你的通道显示到期时间为 {when}。",
  "terms.keepOnline":
    "请保持节点在线。此前一次直连测试中，在 ShowUp 停止后冻结资金曾提前退回；异常恢复可能耗时更久并产生链上手续费。",
  "terms.holdDetails": "Fiber 冻结详情",
  "terms.checkinEnd": "签到最早可于 {end} 截止。",
  "terms.autoCloseAt": "将于 {when} 自动结算。",
  "terms.manualCloseOnly": "仅支持主办方手动结算。",
  "terms.watcherCancel": "若到 {cutoff} 仍未结算，监听服务将发起取消退回。",
  "terms.otherWallets":
    "其他钱包最长可能锁定资金 14 天，请在发起通道中查看实际到期时间。",
  "terms.finalDelta": "支付要求的最终时间差（final delta）为 {seconds} 秒。",
  "terms.hubTlcExpires": " 枢纽 TLC 到期于 {when}。",
  "terms.payerTlcExpires": " 付款方 TLC 到期于 {when}。",
  "rsvp.tag": "免费报名",
  "rsvp.ended": "报名已截止",
  "rsvp.seatsLeft": "剩余 {left} / {capacity} 个名额",
  "rsvp.counts": "已确认 {count} 人 · 登记意向 {interested} 人",
  "rsvp.alias": "签到昵称",
  "rsvp.aliasPlaceholder": "现场如何称呼你？",
  "rsvp.waitlist": "名额已满，可加入候补名单。",
  "rsvp.interestOnly": "免费报名仅登记意向，名额按率先锁定押金的顺序确认。",
  "rsvp.comeBack": "请于 {when} 开放后回来锁定押金",
  "rsvp.lockBeforeStart": "请在活动开始前锁定押金以确认席位。",
  "rsvp.submit": "免费报名",
  "pay.title": "锁定 {deposit} {asset} 押金",
  "pay.costsTitle": "费用与风险说明",
  "pay.costsBody":
    "现场扫码签到或在活动开始前退出，即可退回 {deposit} {asset}。缺席可能损失押金及手续费（演示上限 0.01 {asset}）。",
  "pay.browserCheck": "发起支付前，请先核对钱包中的到期时间与手续费。",
  "pay.holdLimits": "若现在支付，最长冻结期限",
  "pay.directPrefix": "直连通道 · ",
  "pay.oneRouterPrefix": "经单跳路由 · ",
  "pay.expiryFootnote":
    "通道到期上限并非退款截止时间。异常恢复可能耗时更长并产生链上费用。",
  "pay.tabDemo": "演示钱包",
  "pay.tabNode": "Fiber 节点",
  "pay.tabBrowser": "浏览器钱包（实验）",
  "pay.submitted": "已提交 · 等待枢纽确认…",
  "pay.simulatedBalances": "模拟余额 · 无真实资金",
  "pay.custodialWallets": "托管测试网钱包 · 共享测试资金",
  "pay.retryOrSwitch": "请重试或切换钱包。",
  "pay.checkingPayment": "正在查询支付状态…",
  "pay.waitingHub": "正在等待枢纽接收你的押金…",
  "pay.aliceDirect": "Alice · 直连",
  "pay.bobBottle": "Bob · 经由 Bottle",
  "pay.previewOnly": "仅供预览，此账单仅适用于本地模拟演示钱包。",
  "pay.chooseCommand":
    "按你的路由选择对应命令，两者手续费上限均为 0.01 {asset}。其他路由节点可能需要更长到期时间。",
  "pay.qrTitle": "Fiber 支付账单",
  "pay.testnetInvoice": "测试网账单",
  "pay.copyInvoice": "复制账单",
  "pay.checkBeforePaying": "支付前检查状态",
  "pay.preflightOk":
    "截至 {checked}，账单有效且仍有余位。此检查不会预留名额，路由可用性需由你的节点自行检测。",
  "pay.dryRunBefore": "在你自己的 fnn 节点上，可追加 ",
  "pay.dryRunAfter": " 预先探测路由和手续费；到期上限参数不会强制指定路由。",
  "pay.routeDirect": "直连（+4 小时）",
  "pay.routeOneRouter": "单跳路由（+8 小时）",
  "pay.labelDirect": "直连枢纽通道",
  "pay.labelRouted": "经由一个路由节点",
  "pay.copyDirectCmd": "复制直连命令",
  "pay.copyRoutedCmd": "复制路由命令",
  "pay.browserExperimental":
    "仅限实验性使用，需要自定义 window.fiber.sendPayment 适配器及已注资的测试网节点，并请保持节点在线。",
  "pay.browserCheckResult": "请在浏览器钱包中查看支付结果。",
  "pay.payWithAdapter": "使用已连接适配器支付",
  "pay.noWalletConnected":
    "未检测到已连接钱包，请切换到「Fiber 节点」标签页复制账单到你的钱包中支付。",
  "pay.payOnce": "请勿重复支付。押金冻结期间支付将保持在途，直至退回或结算。",
  "pass.tag": "{name} / 个人门票",
  "pass.toEventEnd": "距活动结束 {time}",
  "pass.checkInBeforeClose": "请在活动关闭前签到",
  "pass.toConfirm": "距确认截止 {time}",
  "pass.confirmationClosed": "确认已截止，逾期支付将被自动取消。",
  "pass.noteRegisteredBefore": "请于 {when} 开放后回来确认席位",
  "pass.noteRegisteredOpen": "锁定押金即可获取入场签到码。",
  "pass.noteIssuing": "正在向枢纽申请押金账单…",
  "pass.noteOpen": "账单已生成，等待支付。",
  "pass.noteLockedQuorum": "请等待成团确认后再进行签到。",
  "pass.noteLockedReady": "入场时请向工作人员出示此二维码。",
  "pass.noteRefunding": "正在退回你的押金…",
  "pass.noteSettling": "活动已关闭，正在等待结算。",
  "pass.noteRefunded":
    "枢纽已取消押金冻结。你的钱包可能会将该笔支付标记为 Failed，这是正常现象。",
  "pass.noteForfeited": "押金已扣除，归入「{fund}」。",
  "pass.noteExpired": "此预约已过期，请在钱包中检查通道资金是否已释放。",
  "pass.noteWithdrawn": "你已退出本次报名。",
  "pass.outcomeReleased": "已退回 {deposit} {asset}",
  "pass.outcomeForfeited": "已扣除 {deposit} {asset}",
  "pass.routingFee": "路由费 {fee}",
  "pass.refundedIn": "{ms} ms 内退回 · 枢纽已确认",
  "pass.spendableChange": "{wallet} 可用余额 · {before} → {after}",
  "pass.channelObsSim": "模拟通道观测数据，其他支付可能影响余额显示。",
  "pass.channelObsShared": "共享通道观测数据，其他支付可能影响余额显示。",
  "pass.checkNodeRefunded": "请在你的节点中确认状态为 Failed 且可用余额已恢复。",
  "pass.checkNodeForfeited": "请在你的节点中确认状态为 Success 及实际路由费。",
  "pass.copyGetPayment": "复制 get_payment 命令",
  "pass.waitlisted": "候补中 · 活动开始前可随时回来查看是否有空位。",
  "pass.getInvoice": "获取押金账单",
  "pass.allSeatsTaken": "名额已满，请等待空位释放后再支付。",
  "pass.savePrivateLink": "保存个人门票链接",
  "pass.addToCalendar": "添加到日历",
  "pass.keepLinkHint": "请妥善保存此链接，以便随时回到你的门票。",
  "pass.verifyYourself": "自行验证支付",
  "pass.verifyYourselfHint":
    "请在付款节点上运行此命令。共享演示钱包需要运营方权限；押金退回时状态显示 Failed 属于正常现象。",
  "pass.copyPaymentHash": "复制支付哈希",
  "pass.cantMakeIt": "无法参加",
  "pass.cantMakeItDetail":
    "放弃席位并退回当前冻结的押金。退出后此门票将无法用于现场签到。",
  "pass.enlargeQr": "放大门票二维码",
  "pass.checkinTicketTitle": "入场签到码",
  "pass.tapToEnlarge": "点击二维码放大",
  "pass.fullScreenTicket": "全屏门票二维码",
  "pass.enlargedQrTitle": "放大的门票二维码",
  "calendar.alarmDescription":
    "ShowUp 押金确认已开放，请打开个人门票链接锁定席位。",

  // 主办方控制台 / 签到台 / 节点面板
  "share.doorQr": "签到台二维码",
  "share.rsvpQr": "报名二维码",
  "share.staffDesc": "仅限工作人员使用，持有此链接者均可查看名单并核验签到。",
  "share.guestDesc": "将此二维码分享给嘉宾即可免费报名。",
  "share.copyDoorLink": "复制签到台链接",
  "share.copyRsvpLink": "复制报名链接",
  "guests.title": "嘉宾名单 · {shown} / {total}",
  "guests.exportCsv": "导出 CSV",
  "guests.search": "搜索名单",
  "guests.searchPlaceholder": "输入昵称查找",
  "guests.status": "门票状态",
  "guests.none": "没有符合条件的嘉宾。",
  "guests.lockedAt": "锁定于 {when}",
  "guests.checkedAt": "签到于 {when}",
  "guests.finishedAt": "完成于 {when}",
  "dash.tagClosed": "活动已关闭",
  "dash.tagOpen": "主办方控制台",
  "dash.meta": "{when} {tz} · {venue} · {capacity} 个名额",
  "dash.metaTusdSim": " · 模拟 tUSD · 6 位小数",
  "dash.metaTusdLive": " · 测试网 xUDT · 6 位小数",
  "dash.releasedBreakdown": "签到退回 {door} · 退出退回 {withdrawal}",
  "dash.releasedQuorum": " · 未成团退回 {quorum}",
  "dash.releasedOther": " · 其他退回 {other}",
  "dash.seatsUsed": "已用名额 · {count} / {capacity}",
  "dash.seats": "名额 · {count} / {capacity}",
  "dash.seatsSummary":
    "共 {tickets} 张票 · 意向 {interested} · 已锁定 {locked}",
  "dash.checkedInHeading": "已签到 · {checked} / {count}",
  "dash.releasesSummary":
    "签到退回 {door} · 退出退回 {withdrawal} · 其他退回 {other}",
  "dash.quorumReleases": " · 未成团退回 {quorum}",
  "dash.outcomes": "结算结果",
  "dash.outcomesSummary":
    "扣除 {forfeited} · 未付退出 {withdrawn} · 过期 {expired} · 处理中 {pending}",
  "dash.fiberActivity": "Fiber 调用记录",
  "dash.activityHint": "重启以来的近期调用 · 按时间倒序",
  "dash.activityEmpty": "等待门票请求。",
  "dash.simTag": "模拟",
  "dash.msTag": "{ms} ms",
  "dash.payerFee": " · 付款方手续费 {fee}",
  "dash.showLatestFive": "仅显示最近 5 条",
  "dash.showAll": "显示全部 {n} 条",
  "dash.doorScanner": "签到扫码台",
  "dash.rsvpPage": "报名页",
  "dash.privateLink": "复制控制台私密链接",
  "dash.staffAccess": "工作人员权限",
  "dash.rotateDoor": "重置签到台链接",
  "dash.rotateDoorDetail":
    "立即吊销当前所有工作人员的签到链接，并将新签到台二维码分享给受信任人员。已完成签到记录不受影响。",
  "dash.privacyHint":
    "请妥善保管控制台链接，不要外泄；将签到台链接发给工作人员，报名链接发给嘉宾。",
  "dash.collectedOnHub": "枢纽已收取 {amount} {asset}",
  "dash.payoutRecorded": "已登记拨付",
  "dash.owedAmount": "待拨付 {amount} {asset}",
  "dash.nothingOwed": "无需拨付",
  "dash.noShowSingular": "{count} 人缺席",
  "dash.noShowPlural": "{count} 人缺席",
  "dash.forfeitBreakdown":
    "{noShows} × {deposit} {asset} · 扣除押金对应的付款手续费 {fees}",
  "dash.feesUnknown": "未知（外部钱包或尚未确认）",
  "dash.payManually": "请手动向基金完成打款。",
  "dash.beneficiaryInvoice": "已支付的收款方账单",
  "dash.beneficiaryHint":
    "请粘贴基金方原始签名 SHA-256 测试网账单，金额不少于 {amount} {asset} 且已由枢纽支付。",
  "dash.recordPayout": "登记拨付",
  "dash.recordPayoutSim": "是否向账本添加一条模拟拨付收据？此操作不转移真实资金。",
  "dash.recordPayoutLive":
    "确认永久公开该笔拨付的支付哈希、原像、金额和手续费？请先确认对方同意披露。此操作不会发起转账。",
  "dash.closeInfo":
    "可于 {end} 后关闭活动。{policy}请在 {cutoff} 前关闭，否则未结算押金将自动退回。距离{untilKind}还有 {minutes} 分钟。",
  "dash.untilAutoClose": "自动结算",
  "dash.untilCutoff": "截止时间",
  "dash.advanceEnd": "快进至活动结束",
  "dash.closeEvent": "关闭活动",
  "dash.closeEventDetail":
    "结束签到并将 {locked} 笔未签到冻结押金结算至「{fund}」。此操作不可撤销。",
  "dash.statusCancelled": "已取消",
  "dash.statusClosedCutoff": "超期关闭 · 不再扣除押金",
  "dash.statusClosed": "已关闭",
  "camera.unavailable": "摄像头不可用，请在下方按昵称查找签到。",
  "camera.ariaLabel": "门票扫码摄像头",
  "camera.stop": "关闭摄像头",
  "door.accessDenied": "签到台访问被拒绝，请向主办方索取新的工作人员链接。",
  "door.revokedQueued":
    "已拒绝 · 链接已被吊销（队列中 {count} 笔）。请向主办方核实以下嘉宾到场情况：{names}。",
  "door.queueUnavailable": "本地队列存储不可用。",
  "door.waitingRoster": "{net} · 正在等待签到名单，队列中 {count} 笔。",
  "door.retryNow": "立即重试",
  "door.tag": "签到扫码台",
  "door.checkedInCount": "已签到 {checked} / {count}",
  "door.queuedSuffix": " · {count} 笔排队中",
  "door.enableSound": "开启提示音",
  "door.mute": "静音",
  "door.onDevice": "本机模拟",
  "door.netConnecting": "连接中",
  "door.netOnline": "在线",
  "door.netDegraded": "网络较慢",
  "door.netOffline": "离线",
  "door.scansNotSaved": " · 扫码未保存",
  "door.attendanceLabel": "签到进度",
  "door.storageBlocked":
    "标签页存储不可用，已暂停扫码。请恢复存储权限后重新打开此签到链接。",
  "door.queuedTitle": "已入队 · 押金尚未退回",
  "door.queuedHint": "请保持此标签页开启，在活动关闭前重新联网并确认每笔退回。",
  "door.unknownTicket": "未知门票",
  "door.unknownTicketPrefix": "未知门票 · {prefix}",
  "door.checkinEnded": "签到已结束。",
  "door.quorumWaiting": "{time} · 若达到最低成团人数将开放签到。",
  "door.scanTicket": "扫码签到",
  "door.scanAgain": "请重新扫码",
  "door.ticketRead": "已读取门票",
  "door.alreadyCheckedIn": "已签到过",
  "door.refundedIn": "{ms} ms 内退回 · {deposit} {asset}",
  "door.releasePending": "退回处理中",
  "door.keepTabSync": "请保持此标签页打开，直至扫码记录同步完成。",
  "door.lastScans": "最近 10 次扫码 · {count}",
  "door.lastScansEmpty": "已完成的扫码记录将显示在此处。",
  "door.msToDecision": "耗时 {ms} ms",
  "door.findGuest": "查找嘉宾",
  "door.findGuestPlaceholder": "按昵称搜索",
  "door.checkIn": "签到",
  "door.checkInDetail":
    "确认不扫码直接为 {name} 签到？此操作将退回 {deposit} {asset} 押金，请先核实嘉宾身份。",
  "door.errInvoiceQr": "这是支付账单，请扫描入场签到二维码。",
  "door.errScanNotSaved": "扫码未保存 · 请恢复标签页存储后重新扫描",
  "door.errUnknownTicket": "已拒绝 · 未知门票",
  "door.errEventClosed": "已拒绝 · 活动已关闭",
  "door.errLinkRevoked": "已拒绝 · 链接已被吊销",
  "door.errRejected": "已拒绝 · {detail}",
  "nodes.title": "节点面板",
  "nodes.subtitleSim": "模拟 CKB 与 tUSD 通道 · 可用余额已扣除转出冻结金额。",
  "nodes.subtitleLive": "测试网 CKB 与 tUSD 通道 · 可用余额已扣除转出冻结金额。",
  "nodes.versionPeers": "fnn {version} · {peers} 个对等节点",
  "nodes.offline": "离线或版本不兼容",
  "nodes.channelHeader": "通道 {n} · {state}",
  "nodes.spendable": "可用余额",
  "nodes.localRemote": "本地 {local} · 远端 {remote}",
  "nodes.holds": "转入冻结 {incoming} {asset} · 转出冻结 {outgoing} {asset}",
  "nodes.recentRpc": "近期 RPC 调用",
  "nodes.recentRpcHint": "本地进程记录 · 按时间倒序 · 已省略只读查询",
  "nodes.noActions": "暂无调用记录。",

  // 我的活动（标签页收藏）
  "events.summary": "我的活动",
  "events.saveDesc":
    "此标签页可记住私密控制台链接。任何能访问此设备的人均可关闭活动，请仅在受信任设备上使用。",
  "events.storageUnavailableSave": "本地存储不可用，请自行另行保管私密链接。",
  "events.forgetThis": "移除此活动",
  "events.saveInTab": "保存到此标签页",
  "events.viewCount": "查看我的活动（{n}）",
  "events.listDesc": "仅保存在当前标签页，汇总数据以打开列表时可访问的控制台为准。",
  "events.storageUnavailableList": "本地存储不可用，请另行保管控制台私密链接。",
  "events.empty": "打开任意活动控制台并选择「我的活动」即可保存链接。",
  "events.checkedInTotal": "累计签到 {n} 人",
  "events.forfeitedTotal": " · 扣除 {total} {asset}",
  "events.stateMinimumMissed": "未成团",
  "events.statePayoutPending": "待拨付",
  "events.stateClosed": "已关闭",
  "events.stateCloseDue": "待结算",
  "events.stateOpen": "进行中",
  "events.cardSummary":
    "{count} / {capacity} 名额 · 冻结 {held} · 退回 {released} · 扣除 {forfeited}（{asset}）",
  "events.itemFallback": "活动 {n} · {state}",
  "events.unavailable": "暂不可用",
  "events.forget": "移除",
  "events.createAnother": "再创建一个活动",

  // 验证账本页
  "verify.title": "验证账本",
  "verify.intro":
    "选择 v3 CKB 或 v4 tUSD 账本快照，或一组连续的检查点文件。文件仅在当前标签页按序号核验。签名无法证明签名者身份或实际到场情况。",
  "verify.loadMock": "加载公开模拟示例",
  "verify.tamperDeposit": "尝试将押金 +1（篡改测试）",
  "verify.exampleHint":
    "示例默认使用内置签名公钥；验证自己的文件时，请通过独立渠道获取公钥。",
  "verify.signerPinLabel": "签名方公钥（可选）",
  "verify.signerPinPlaceholder": "Base64 格式 Ed25519 公钥",
  "verify.snapshotsLabel": "签名快照文件",
  "verify.checking": "正在校验…",
  "verify.check.Signer pin": "签名方公钥固定",
  "verify.check.Metadata": "元数据校验",
  "verify.check.Signature": "数字签名",
  "verify.check.Receipts": "扣除收据",
  "verify.check.Arithmetic": "金额核算",
  "verify.check.Payout preimage": "拨付原像",
  "verify.check.History link": "历史链衔接",
  "verify.check.Commitment": "检查点承诺值",
  "verify.failed": "未通过",
  "verify.notChecked": "未检查",
  "verify.signerSha": "签名公钥 SHA-256 · {fp}",
  "verify.matchesOutputBefore": "与 CKB 测试网交易 ",
  "verify.matchesOutputAfter":
    " 的第 0 个输出一致（区块 {block}）。此处为内置记录，请在区块浏览器核对上链情况。",
  "verify.passPin": "公钥匹配",
  "verify.passMetaV4Sim": "v4 · tUSD · 6 位小数 · 仅模拟",
  "verify.passMetaV4Live": "v4 · tUSD · 6 位小数 · 测试网 xUDT",
  "verify.passMetaV3": "v3 · CKB",
  "verify.passSig": "Ed25519 有效",
  "verify.passReceipts": "已验证 {receipts}/{forfeits} 份收据证明",
  "verify.passArithmetic": "拨付金额覆盖全部已扣除押金",
  "verify.passPayoutPreimage": "哈希匹配",
  "verify.passCheckpoints": "已连续校验 {n} 个检查点",
  "verify.summary": "{net} · 序号 {seq}{anchor}{missing}",
  "verify.summaryMock": " · 公开示例",
  "verify.summaryNoAnchor": "，无链上锚定记录",
  "verify.summaryMissingReceipts": " · 缺少收据（已验 {receipts}/{forfeits}）",
  "verify.errChooseVersion": "请选择 v3 或 v4 格式的账本快照。",
  "verify.errDuplicateCheckpoint": "存在重复的检查点序号。",
  "verify.errUnavailable":
    "无法完成验证，请检查文件格式及浏览器是否支持 Ed25519。",
  "verify.errBadJson": "无法解析快照 JSON 文件。",

  // 活动报告
  "report.button": "活动报告",
  "report.back": "返回控制台",
  "report.print": "打印 / 导出 PDF",
  "report.printHint": "打印时请关闭页眉和页脚，避免泄露控制台私密链接。",
  "report.headerTitle": "ShowUp / 活动结算报告",
  "report.netTusdSim": "模拟 tUSD · 6 位小数",
  "report.netTusdLive": "测试网 tUSD · 6 位小数",
  "report.closedPrefix": "关闭时间 ",
  "report.eventId": "{iso} · 活动 ID {id}",
  "report.attendanceHeading": "到场与结算统计",
  "report.attendanceRate": "到场率 · {rate}",
  "report.ofInvoices": "（共 {total} 笔账单 · {checked} 人签到）",
  "report.releasedForfeited": "退回 {refunded} 笔 · 扣除 {forfeited} 笔",
  "report.otherOutcomes":
    "过期 {expired} 笔 · 退出 {withdrawn} 笔 · 处理中 {pending} 笔",
  "report.interim": "当前为阶段性汇总，请待处理中的账单完成后重新打开报告。",
  "report.settlementHeading": "资金结算 · {fund}",
  "report.rowDeposit": "单人押金",
  "report.rowReleasedAll": "全部账单退回总额",
  "report.rowReturnedAttendees": "已签到嘉宾退回总额",
  "report.rowForfeited": "扣除押金（归枢纽）总额",
  "report.rowPayerFees": "扣除押金对应的付款手续费¹",
  "report.rowManualPayout": "手动拨付",
  "report.rowPayoutFee": "拨付手续费",
  "report.payoutRecorded": "已登记 · {amount}",
  "report.payoutOwed": "待拨付 · {amount}",
  "report.payoutNone": "无需拨付",
  "report.shannons": "{formatted} · {raw} shannons",
  "report.baseUnits": "{formatted} · {raw} 最小单位",
  "report.payoutHash": "拨付哈希 ",
  "report.checkpointHeading": "签名检查点 · v{version} · 序号 {seq}",
  "report.checkpointSummary": "签名有效 · 已验证 {receipts}/{forfeited} 份扣除收据",
  "report.checkpointPayout": " · 拨付原像已验证",
  "report.headSha": "快照头 SHA-256 ",
  "report.commitmentLabel": "showup:anchor:v1 承诺值 ",
  "report.footnote":
    "¹ 活动标题、时区与付款方手续费未包含在签名内；「已签到嘉宾退回总额」仅统计已签到的退回笔数。请独立核验签名方公钥与承诺值，签名本身无法证明实际到场或收款方身份。",
  "report.errChanged": "账本已更新，请刷新控制台后重试。",

  // 测试网回放与归档记录
  "replay.eyebrow": "Fiber 测试网 · {date} · fnn 0.10.1",
  "replay.dateDec14": "2026年12月14日",
  "replay.dateDec15": "2026年12月15日",
  "replay.title": "测试网回放",
  "replay.subtitle": "只读历史归档 · 每步 4 秒 · 不发起真实支付",
  "replay.runsLabel": "已归档测试运行",
  "replay.stepCounter": "第 {n} / {total} 步",
  "replay.walletHub": "枢纽",
  "replay.balanceLocal": "{wallet} 本地余额 · 测试网 {asset}",
  "replay.balanceSpendable": "{wallet} 可用余额 · 测试网 {asset}",
  "replay.to": "变为",
  "replay.prevStep": "上一步",
  "replay.nextStep": "下一步",
  "replay.playAgain": "重新播放",
  "replay.pause": "暂停",
  "replay.play": "播放",
  "replay.paymentHash": "Fiber 支付哈希",
  "replay.stepsLabel": "回放步骤",
  "replay.source": "数据来源 · {source}",
  "replay.run.0.name": "直连拨付",
  "replay.run.0.context": "浏览器 · 模拟摄像头 · 两位嘉宾均使用 Alice 直连钱包。",
  "replay.run.0.step.0.title": "锁定第 1 个席位",
  "replay.run.0.step.0.detail":
    "枢纽收到首笔押金冻结，Alice 可用余额减少 1 测试网 CKB，枢纽本地余额保持 51 CKB 不变。",
  "replay.run.0.step.1.title": "签到后退回押金",
  "replay.run.0.step.1.detail":
    "枢纽取消账单，付款方返回 Failed 且押金全额退回，实付手续费 0 CKB。",
  "replay.run.0.step.2.title": "锁定第 2 个席位",
  "replay.run.0.step.2.detail":
    "第二位嘉宾用同一钱包锁定新的 1 CKB 账单，该门票随后未到场签到。",
  "replay.run.0.step.3.title": "缺席押金结算",
  "replay.run.0.step.3.detail":
    "活动关闭后枢纽显示 Paid、Alice 显示 Success，Alice 可用余额剩 498 CKB，工作坊基金待拨付 1 CKB。",
  "replay.run.0.step.4.title": "登记手动拨付",
  "replay.run.0.step.4.detail":
    "运营方在 ShowUp 外部向作为示例基金的 Alice 转回 1 CKB，枢纽余额回到 51 CKB，控制台以零手续费收录该收据。",
  "replay.run.1.name": "直连 tUSD",
  "replay.run.1.context":
    "ShowUp 引擎 · 测试网直连 xUDT 通道 · 两张门票均使用 Alice 钱包。",
  "replay.run.1.step.0.title": "冻结签到押金",
  "replay.run.1.step.0.detail":
    "枢纽收到 Received 状态，Alice 在直连通道上有 5 tUSD 处于冻结在途。",
  "replay.run.1.step.1.title": "签到取消账单",
  "replay.run.1.step.1.detail":
    "Alice 的支付最终显示 Failed，全部 5 tUSD 恢复为可用余额。",
  "replay.run.1.step.2.title": "冻结第 2 笔押金",
  "replay.run.1.step.2.detail":
    "新账单冻结 5 tUSD，此时枢纽本地余额仍为 5 tUSD。",
  "replay.run.1.step.3.title": "关闭活动结算缺席",
  "replay.run.1.step.3.detail":
    "枢纽显示 Paid，Alice 显示 Success，直连支付路由费为 0。",
  "replay.run.2.name": "经由 Bottle 路由",
  "replay.run.2.context": "HTTP · 05:06 UTC · 按门票分组，耗时为观测区间值。",
  "replay.run.2.step.0.title": "Alice 直连锁定",
  "replay.run.2.step.0.observed": "锁定耗时 642 ms",
  "replay.run.2.step.0.detail":
    "枢纽收到直连冻结；Alice 初始余额已扣除另一次超时测试占用的 1 CKB。",
  "replay.run.2.step.1.title": "签到退回押金",
  "replay.run.2.step.1.observed": "余额恢复耗时 121 ms",
  "replay.run.2.step.1.detail":
    "扫码签到取消了 Alice 的账单，付款方显示 Failed，余额全额恢复。",
  "replay.run.2.step.2.title": "Bob 经由 Bottle 锁定",
  "replay.run.2.step.2.observed": "锁定耗时 1777 ms",
  "replay.run.2.step.2.detail":
    "Bob 经由 Bottle 路由支付，预留 1 CKB 押金及 0.001 CKB 路由费。",
  "replay.run.2.step.3.title": "关闭时扣除 Bob 押金",
  "replay.run.2.step.3.observed": "余额结算耗时 1043 ms",
  "replay.run.2.step.3.detail":
    "可用余额无变化 · 枢纽 +1 CKB。Bob 支付成功，0.001 CKB 路由费在锁定时已预扣。",
  "replay.run.3.name": "未达最低成团人数",
  "replay.run.3.context": "CLI · 最低要求 3 人，仅 2 人锁定，两笔冻结均被取消。",
  "replay.run.3.step.0.title": "直连席位已锁定",
  "replay.run.3.step.0.detail":
    "Alice 的直连冻结处于在途状态，通道两端显示相同的支付哈希。",
  "replay.run.3.step.1.title": "路由席位已锁定",
  "replay.run.3.step.1.detail":
    "Bob 经由 Bottle 的冻结同样处于在途状态。活动开始时仅有 2 位嘉宾确认。",
  "replay.run.3.step.2.title": "Alice 余额恢复",
  "replay.run.3.step.2.detail":
    "引擎因未达最低人数关闭活动并取消两笔账单，Alice 率先收回押金。",
  "replay.run.3.step.3.title": "Bob 余额恢复",
  "replay.run.3.step.3.detail":
    "取消后 Bob 的支付短暂保持在途，随后押金和预留路由费均全额退回，两位嘉宾均未支付手续费。",
};

// Backend / API / verifier English messages mapped to Simplified Chinese.
// Unknown messages fall back to the original string unchanged.
export const backendZh: Record<string, string> = {
  // server.ts & dispatch.ts
  "Unknown route.": "未知接口路径。",
  "Invalid sequence.": "无效的快照序号。",
  "Send JSON.": "请发送 JSON 格式请求。",
  "Request too large.": "请求内容过大。",
  "Invalid JSON.": "JSON 格式无效。",
  "Demo rate limit reached. Try again next minute.":
    "演示接口请求频率已达上限，请下一分钟再试。",
  "Untrusted host or origin.": "不受信任的主机或来源。",
  "Private node panel.": "节点面板仅限本地访问。",
  "Not found.": "未找到对应资源。",
  "Operation interrupted. Check local nodes and refresh.":
    "操作已中断，请检查本地节点并刷新页面。",

  // engine.ts
  "Enter a short, non-empty label.": "请输入简短且非空的名称。",
  "Demo limit is 5 CKB and 24 hours to event end.":
    "演示模式限制：单人押金不超过 5 CKB，且活动需在 24 小时内结束。",
  "This demo wallet has two active payments. Try later.":
    "该演示钱包已有两笔进行中的支付，请稍后再试。",
  "Demo budget exhausted. Use your own testnet node.":
    "演示钱包额度已用完，请使用你自己的测试网节点。",
  "Unexpected testnet tUSD invoice.": "测试网 tUSD 账单参数异常。",
  "tUSD is available only with local testnet nodes or the simulator.":
    "tUSD 仅在本地测试网节点或模拟模式下可用。",
  "Asset parameters are fixed.": "资产参数为固定配置，不可修改。",
  "Choose an automatic or manual close.": "请选择自动结算或手动结算。",
  "Choose a future start and a later end.":
    "开始时间须晚于当前时间，且结束时间须晚于开始时间。",
  "Choose a window of 1–72 hours.": "确认窗口须在 1 至 72 小时之间。",
  "Shorten the event or confirmation window for Fiber.":
    "请缩短活动时长或确认窗口以符合 Fiber 时限要求。",
  "Enter a positive seat count.": "请输入大于 0 的名额数量。",
  "Minimum seats must be a whole number from zero to capacity.":
    "最低成团人数须为 0 至名额上限之间的整数。",
  "Invalid event time zone.": "活动时区无效。",
  "Event not found.": "未找到该活动。",
  "Unsupported event asset.": "不支持的活动资产类型。",
  "Use your private organiser link.": "请使用主办方私密链接访问。",
  "Payout recording requires a private local hub.":
    "登记拨付需要在本地私有枢纽环境操作。",
  "Close the event first.": "请先关闭活动。",
  "Payout already recorded.": "拨付记录已登记，请勿重复操作。",
  "Wait for all pending invoices.": "请等待所有处理中的账单完成后再操作。",
  "No payable forfeits or total out of range.":
    "没有可拨付的已扣除押金，或总额超出范围。",
  "Invoice must cover all forfeits.": "账单金额必须不少于全部已扣除押金总额。",
  "Cannot use a ticket invoice.": "不能使用门票账单作为基金拨付账单。",
  "No matching successful hub payment.": "未找到匹配的枢纽成功付款记录。",
  "Invalid payout preimage.": "拨付原像无效。",
  "Snapshot not found.": "未找到指定账本快照。",
  "Unknown liquidity asset.": "未知的流动性资产类型。",
  "Registration has ended.": "报名已截止。",
  "Ticket not found.": "未找到该门票。",
  "Confirmation is outside the event window.": "当前不在押金确认开放窗口内。",
  "All seats are taken. Try again if a guest withdraws.":
    "名额已满，如有嘉宾退出可再次尝试。",
  "Invoice unavailable.": "账单当前不可用。",
  "Invoice or seat unavailable. Check your payment status.":
    "账单或名额不可用，请检查你的支付状态。",
  "Unknown demo wallet.": "未知的演示钱包。",
  "Previous payment is still pending.": "上一笔支付仍在处理中。",
  "Invoice or seat unavailable.": "账单或名额不可用。",
  "Withdrawal closed at event start.": "活动开始后已停止退出。",
  "Cancelled · Quorum not met.": "活动已取消 · 未达最低成团人数。",
  "Check-in opens at event start after quorum is confirmed.":
    "需在活动开始且确认成团后方可开放签到。",
  "Scan a ShowUp ticket.": "请扫描有效的 ShowUp 门票。",
  "Payment invoice. Scan the door ticket instead.":
    "这是支付账单，请扫描入场签到二维码。",
  "Ticket does not match this event.": "该门票不属于当前活动。",
  "Deposit unconfirmed. Wait for the door QR and scan again.":
    "押金尚未确认，请待门票二维码生成后再扫码。",
  "No active hold for this ticket.": "该门票当前没有有效的冻结押金。",
  "Wait until the scheduled end to close.": "请待活动到达预定结束时间后再关闭。",
  "No payment session found.": "未找到对应的支付会话。",
  "Payment failed.": "支付失败。",

  // fiber.ts
  "Expected a Fiber 0.10.x testnet node.": "需要连接 Fiber 0.10.x 测试网节点。",
  "No path found.": "未找到可用支付路由。",
  "Insufficient channel balance.": "通道可用余额不足。",
  "Payment exceeds the route expiry limit or has expired.":
    "支付超出路由到期上限或已过期。",
  "Node unavailable or timed out.": "节点不可用或请求超时。",
  "Routing fee limit exceeded.": "超出路由费上限。",
  "Fiber rejected the payment.": "Fiber 节点拒绝了该笔支付。",
  "Fiber node offline.": "Fiber 节点离线。",
  "Unexpected payment status.": "支付状态异常。",

  // verify-ledger.ts
  "Missing ledger payload.": "缺少账本载荷数据。",
  "Unexpected signer.": "签名公钥与预期不符。",
  "Invalid event or version.": "活动 ID 或账本版本无效。",
  "Invalid snapshot metadata.": "快照元数据无效。",
  "Invalid live or simulated tUSD asset or decimals.":
    "实时或模拟 tUSD 资产参数或小数位无效。",
  "Invalid head metadata.": "快照头元数据无效。",
  "Invalid public key encoding.": "公钥编码格式无效。",
  "Invalid signature encoding.": "签名编码格式无效。",
  "Invalid signature.": "数字签名无效。",
  "Invalid signature or public key.": "签名或公钥格式无效。",
  "Invalid ledger row.": "账本行记录无效。",
  "Invalid timeline.": "时间线数据无效。",
  "Invalid receipt.": "扣除收据无效。",
  "Invalid payout attestation.": "拨付证明无效。",
  "A v3 or v4 checkpoint is required.": "需要 v3 或 v4 版本的检查点快照。",
  "Event, version or signer changed.": "活动 ID、版本或签名方发生变更。",
  "Ledger rollback.": "检测到账本回滚。",
  "Conflicting heads.": "检测到冲突的账本快照头。",
  "More than 256 checkpoints behind. Download and compare consecutive snapshots with npm run verify.":
    "落后超过 256 个检查点，请下载连续快照后使用 npm run verify 比对。",
  "Missing intermediate snapshot.": "缺少中间历史快照。",
  "Broken ledger link.": "账本历史链断裂。",
  "Event terms or final payout changed.": "活动条款或最终拨付记录发生变更。",
  "Missing or changed invoice.": "账单缺失或已被修改。",
  "Terminal invoice changed.": "已终结的账单记录被修改。",
  "Duplicate checkpoint.": "存在重复的检查点序号。",
  "Legacy v1 · no timestamp or closure claim": "旧版 v1 · 无时间戳或关闭声明",

  // live/http.ts & live/run.ts (shared reference)
  "Proxy client address required.": "缺少代理客户端地址。",
  "Body too large.": "请求体过大。",
  "Send an empty JSON object.": "请发送空的 JSON 对象。",
  "Too many requests. Wait a minute.": "请求过于频繁，请等待一分钟后再试。",
  "Origin required.": "缺少请求来源（Origin）。",
  "Unexpected credentials.": "包含多余的认证凭据。",
  "Run access required.": "需要有效的运行访问令牌。",
  "Live testnet unavailable. Try later.": "实时测试网服务暂不可用，请稍后再试。",
  "Unknown run.": "未找到该运行记录。",
  "Another live run is active. Try again shortly.":
    "当前已有另一场实时测试网运行进行中，请稍后再试。",
  "Six runs per network in 24 hours. Try again later.":
    "你所在的 IP 网段 24 小时内最多运行 6 次，请稍后再试。",
  "Three runs per hour per network. Try again later.":
    "你所在的 IP 网段每小时最多运行 3 次，请稍后再试。",
  "Daily limit reached. Try after midnight UTC.":
    "今日全站运行次数已达上限，请于 UTC 零点后再试。",
  "Another run is starting.": "另一场运行正在启动中，请稍候。",
  "Direct testnet channel unavailable or busy.":
    "测试网直连通道暂不可用或正忙。",
  "Payer reserve reached. At least 11 test CKB required.":
    "付款方储备余额不足，至少需要 11 测试网 CKB。",
  "Hold unavailable or decision already made.":
    "押金冻结不可用，或已完成操作选择。",
  "Direct testnet channel unavailable.": "测试网直连通道暂不可用。",
  "Channel busy.": "通道正忙。",
  "Payer reserve reached.": "已达付款方储备下限。",
  "Daily limit reached.": "已达今日运行上限。",
  "Return unconfirmed. Operator review required.":
    "退回尚未确认，需运营方核查。",
  "Recovery pending. Waiting for testnet nodes.":
    "恢复处理中，正在等待测试网节点响应。",
  "Unexpected payment. Operator review required.":
    "检测到异常支付，需运营方核查。",
  "Cancellation pending. Operator review required.":
    "取消处理中，需运营方核查。",
  "Settlement cancellation unconfirmed. Operator review required.":
    "结算取消尚未确认，需运营方核查。",
  "Settlement pending. Waiting for confirmation.":
    "结算处理中，正在等待确认。",
  "Settlement mismatch. Operator review required.":
    "结算状态不匹配，需运营方核查。",
  "Return invoice mismatch. Operator review required.":
    "退回账单不匹配，需运营方核查。",
  "Return failed. Operator review required.": "退回失败，需运营方核查。",
};

export function normalizeLang(value: string | null | undefined): Lang | null {
  if (!value) return null;
  const lower = value.trim().toLowerCase();
  if (lower === "zh" || lower.startsWith("zh-")) return "zh";
  if (lower === "en" || lower.startsWith("en-")) return "en";
  return null;
}

function store(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function resolveLang(input?: {
  search?: string;
  storage?: string | null;
  languages?: readonly string[];
  language?: string;
}): Lang {
  const search =
    input?.search ??
    (typeof location !== "undefined" ? location.search : "");
  if (search) {
    const fromUrl = normalizeLang(new URLSearchParams(search).get("lang"));
    if (fromUrl) return fromUrl;
  }
  let stored = input?.storage;
  if (stored === undefined) {
    try {
      stored = store()?.getItem(STORAGE_KEY) ?? null;
    } catch {
      stored = null;
    }
  }
  const fromStorage = normalizeLang(stored);
  if (fromStorage) return fromStorage;

  const list =
    input && "languages" in input
      ? input.languages
      : typeof navigator !== "undefined" && navigator.languages?.length
        ? navigator.languages
        : undefined;
  const single =
    input && ("language" in input || "languages" in input)
      ? input.language
      : typeof navigator !== "undefined"
        ? navigator.language
        : undefined;
  const candidates = list && list.length ? list : single ? [single] : [];
  for (const item of candidates) {
    const matched = normalizeLang(item);
    if (matched) return matched;
  }
  return "en";
}

let currentLang: Lang = typeof window === "undefined" ? "en" : resolveLang();
const listeners = new Set<() => void>();

export function getLang(): Lang {
  return currentLang;
}

export function applyDocumentLang(lang: Lang) {
  if (typeof document === "undefined") return;
  document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
  const simulated = document.documentElement.hasAttribute("data-simulated");
  document.title = t(
    simulated ? "doc.titleSimulated" : "doc.titleTestnet",
    undefined,
    lang,
  );
  const notice = document.querySelector<HTMLElement>("body > details > summary");
  if (notice) notice.textContent = t("doc.thirdPartyNotices", undefined, lang);
}

export function setLang(next: Lang) {
  currentLang = next;
  try {
    store()?.setItem(STORAGE_KEY, next);
  } catch {}
  if (typeof location !== "undefined" && typeof history !== "undefined") {
    try {
      const url = new URL(location.href);
      if (url.searchParams.has("lang")) {
        url.searchParams.set("lang", next);
        history.replaceState(
          history.state,
          "",
          url.pathname + url.search + url.hash,
        );
      }
    } catch {}
  }
  applyDocumentLang(next);
  for (const fn of listeners) fn();
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(LANG_EVENT, { detail: next }));
  }
}

export function subscribeLang(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function useLang(): Lang {
  return useSyncExternalStore(subscribeLang, getLang, () => "en");
}

export function t(
  key: DictKey,
  params?: Record<string, string | number>,
  lang: Lang = currentLang,
): string {
  const dict = lang === "zh" ? zh : en;
  const template = dict[key];
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (_, k: string) =>
    params[k] !== undefined ? String(params[k]) : "{" + k + "}",
  );
}

export function useI18n() {
  const lang = useLang();
  return {
    lang,
    setLang,
    t: (key: DictKey, params?: Record<string, string | number>) =>
      t(key, params, lang),
    tBackend: (message: string) => translateBackendMessage(message, lang),
  };
}

export function translateBackendMessage(
  message: string,
  lang: Lang = currentLang,
): string {
  if (!message) return message;
  let m = message.match(
    /^([1-9]\d*) runs? per hour per network\. Try again later\.$/,
  );
  if (m) {
    const n = Number(m[1]);
    return lang === "zh"
      ? `你所在的 IP 网段每小时最多运行 ${n} 次，请稍后再试。`
      : `${n === 1 ? "1 run" : n + " runs"} per hour per network. Try again later.`;
  }
  m = message.match(
    /^([1-9]\d*) runs? per network in 24 hours\. Try again later\.$/,
  );
  if (m) {
    const n = Number(m[1]);
    return lang === "zh"
      ? `你所在的 IP 网段 24 小时内最多运行 ${n} 次，请稍后再试。`
      : `${n === 1 ? "1 run" : n + " runs"} per network in 24 hours. Try again later.`;
  }
  if (lang === "en") return message;
  const exact = backendZh[message];
  if (exact) return exact;
  m = message.match(/^Enter a positive whole (CKB|tUSD) deposit\.$/);
  if (m) return `请输入正整数 ${m[1]} 押金金额。`;
  m = message.match(/^Use a signed SHA-256 (CKB|tUSD) invoice\.$/);
  if (m) return `请使用已签名的 SHA-256 ${m[1]} 账单。`;
  m = message.match(/^Fiber rejected ([a-z_]+)$/);
  if (m) return `Fiber 节点拒绝了 ${m[1]} 调用。`;
  m = message.match(/^Same verified head · seq (\d+)$/);
  if (m) return t("continuity.sameHead", { seq: m[1] }, lang);
  m = message.match(/^Chain extended \(seq (\d+) → (\d+)\)$/);
  if (m) return t("continuity.extended", { from: m[1], to: m[2] }, lang);
  m = message.match(/^First verified head · seq (\d+)$/);
  if (m) return t("continuity.firstHead", { seq: m[1] }, lang);
  m = message.match(/^Generated ([^ ]+) · Event open$/);
  if (m) return `生成于 ${m[1]} · 活动进行中`;
  m = message.match(/^Generated ([^ ]+) · Event closed ([^ ]+)$/);
  if (m) return `生成于 ${m[1]} · 活动关闭于 ${m[2]}`;
  return message;
}

// Capture only the original workshop IDs. Later "My event" routes and signed
// ledger fields must keep the organiser's exact text, even for matching names.
const workshops = new Set<string>();
export function setDemoWorkshops(roles?: Record<string, string>) {
  workshops.clear();
  for (const name of [
    "Dashboard",
    "Minimum dashboard",
    "tUSD demo",
    "tUSD minimum",
  ]) {
    const id = roles?.[name]?.split("/")[1];
    if (id) workshops.add(id);
  }
}

const workshopLabels = new Map<string, string>([
  [en["demo.fund"], zh["demo.fund"]],
  [en["demo.minimum"], zh["demo.minimum"]],
  [en["demo.stableMinimum"], zh["demo.stableMinimum"]],
  [en["demo.stableDeposit"], zh["demo.stableDeposit"]],
  [en["create.venuePlaceholder"], zh["create.venuePlaceholder"]],
]);

export function demoLabel(id: string | undefined, value: string, lang: Lang) {
  return lang === "zh" && id && workshops.has(id)
    ? workshopLabels.get(value) ?? value
    : value;
}

export function roleLabel(name: string, lang: Lang = currentLang): string {
  const key = ("role." + name) as DictKey;
  if (key in en) return t(key, undefined, lang);
  return name;
}

export function statusLabel(status: string, lang: Lang = currentLang): string {
  const key = ("status." + status) as DictKey;
  if (key in en) return t(key, undefined, lang);
  return status;
}

export function releaseLabel(reason: string, lang: Lang = currentLang): string {
  const key = ("release." + reason) as DictKey;
  if (key in en) return t(key, undefined, lang);
  return reason;
}

export function moneyLabel(name: string, lang: Lang = currentLang): string {
  const key = ("money." + name) as DictKey;
  if (key in en) return t(key, undefined, lang);
  return name;
}

export function localeTag(lang: Lang = currentLang): string {
  return lang === "zh" ? "zh-CN" : "en-US";
}

// Initialize <html lang> when loaded in a browser.
if (typeof document !== "undefined") {
  applyDocumentLang(currentLang);
  if (typeof window !== "undefined") {
    window.addEventListener(LANG_EVENT, (ev) => {
      const next = normalizeLang((ev as CustomEvent<string>).detail);
      if (next && next !== currentLang) {
        currentLang = next;
        applyDocumentLang(next);
        for (const fn of listeners) fn();
      }
    });
  }
}
