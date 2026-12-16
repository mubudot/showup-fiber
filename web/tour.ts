// Small, dependency-free guided simulation. All receipts are created in this tab.
// The full disk app runs Engine and SQLite. This tour models two fixed workshops.
import {
  verifyLedger,
  verifyExtension,
  headHash,
  anchor,
} from "../verify-ledger.ts";
import type { Head } from "../ledger.ts";

export const tourEn = {
  title: "ShowUp · Guided simulation",
  badge: "Simulated Fiber",
  resetNote: "Resets on reload",
  langAria: "Language",
  rolesAria: "Demo roles",
  footer:
    "Guided simulation · No funds move. Check-in uses aliases. This file never contacts a node.",
  footerNoEd25519:
    "Use a browser with Web Crypto Ed25519 support to verify receipts.",
  "role.Dashboard": "Dashboard",
  "role.Door": "Door",
  "role.RSVP": "RSVP",
  "role.Minimum": "Minimum",
  "role.My ticket": "My ticket",
  "status.Locked": "Locked",
  "status.Refunded": "Refunded",
  "status.Forfeited": "Forfeited",
  doorHeading: "Check in by alias",
  doorIntro:
    "Tap a guest to cancel their hold. Leave Bob unscanned to try a no-show.",
  doorEmpty: "No more locked seats.",
  checkIn: "Check in",
  rsvpEnded: "Registration ended",
  rsvpLockedIntro:
    "Lock 1 CKB for a seat. Miss check-in and the hub collects your deposit.",
  rsvpFreeTag: "{name} · free RSVP",
  lockBtn: "Lock 1 CKB",
  rsvpHeading: "Reserve a seat",
  rsvpIntro: "Registration is free. Confirm by locking a refundable deposit.",
  aliasLabel: "Door alias",
  aliasPlaceholder: "Choose an alias",
  rsvpSubmit: "RSVP for free",
  viewMyTicket: "View my ticket",
  ticketLocked: "1 CKB held. Check in at the door to release it.",
  ticketRefunded:
    "1 CKB released · 0 CKB payer fee. Failed is expected after cancellation.",
  ticketForfeited: "1 CKB collected on hub · {fee} CKB payer fee",
  openDoor: "Open door",
  guideQuorumClosed: "Minimum missed. Both holds cancelled.",
  guideQuorumOpen:
    "Two locked seats, three required. Advance to cancel both holds.",
  guidePaid: "Payout recorded. Verify the signed ledger below.",
  guideRecordPayout: "Record the simulated payment to the workshop fund.",
  guideAllReleased: "All deposits released.",
  guideReadyClose: "Close to settle unscanned deposits.",
  guideStart:
    "Start at Door. Check Alice in, leave Bob unscanned, then come back here to close.",
  headingQuorumMissed: "Quorum missed",
  headingMinimumThree: "Minimum of three",
  headingEventClosed: "Event closed",
  headingReadyClose: "Ready to close",
  headingGuestList: "Guest list",
  refundedSmall: "cancel_invoice · 0 CKB payer fee",
  forfeitedSmall: "settle_invoice · {fee} CKB payer fee",
  closeEvent: "Close event",
  advanceEnd: "Advance to event end",
  simulatedPayout: "Simulated payout · {amount} CKB · zero fee",
  recordPayout: "Record payout",
  tagPrefix: "GUIDED DEMO",
  eventMinimum: "Minimum of three",
  eventStandard: "Fiber Builders Night",
  invoiceIssued: "Invoice issued",
  totalHeld: "Held",
  totalReleased: "Released",
  totalForfeited: "Forfeited",
  ledgerHeading: "Public ledger",
  ledgerIntro:
    "Real v3 signatures on simulated payments. This tab creates a new signer each time you reload.",
  verifyBtn: "Verify ledger signature",
  downloadBtn: "Download",
  checkedNote: "{name} · 1 CKB released by cancel_invoice",
  aliasTaken: "Choose a different alias.",
  verifySuccess: "Signature valid · seq {seq} · {count}{payout}",
  receiptSingular: "{n} forfeiture receipt",
  receiptPlural: "{n} forfeiture receipts",
  payoutVerifiedSuffix: " · Payout preimage verified",
  commitmentLabel: "Checkpoint commitment",
  verifyUnavailable:
    "Verification unavailable. Use a browser with Web Crypto Ed25519 support.",
} as const;

export type TourKey = keyof typeof tourEn;

export const tourZh: Record<TourKey, string> = {
  title: "ShowUp · 离线互动引导",
  badge: "模拟 Fiber",
  resetNote: "刷新可重置",
  langAria: "语言切换",
  rolesAria: "演示角色",
  footer:
    "离线互动引导 · 无真实资金流转，签到仅使用昵称，本文件不会连接任何外部节点。",
  footerNoEd25519: "请使用支持 Web Crypto Ed25519 的浏览器验证收据。",
  "role.Dashboard": "控制台",
  "role.Door": "签到台",
  "role.RSVP": "报名页",
  "role.Minimum": "最低人数",
  "role.My ticket": "我的门票",
  "status.Locked": "已锁定",
  "status.Refunded": "已退回",
  "status.Forfeited": "已扣除",
  doorHeading: "按昵称签到",
  doorIntro: "点击嘉宾即可取消押金冻结。保留 Bob 不签到以体验缺席结算。",
  doorEmpty: "没有待签到的已锁定席位。",
  checkIn: "签到",
  rsvpEnded: "报名已截止",
  rsvpLockedIntro: "锁定 1 CKB 确认席位；若缺席未签到，枢纽将扣除押金。",
  rsvpFreeTag: "{name} · 免费报名",
  lockBtn: "锁定 1 CKB",
  rsvpHeading: "预留席位",
  rsvpIntro: "报名免费，锁定可退押金即可确认席位。",
  aliasLabel: "签到昵称",
  aliasPlaceholder: "输入一个昵称",
  rsvpSubmit: "免费报名",
  viewMyTicket: "查看我的门票",
  ticketLocked: "已冻结 1 CKB，现场签到即可退回。",
  ticketRefunded:
    "已退回 1 CKB · 付款方手续费 0 CKB。取消后显示 Failed 属于正常现象。",
  ticketForfeited: "枢纽已收取 1 CKB · 付款方手续费 {fee} CKB",
  openDoor: "打开签到台",
  guideQuorumClosed: "未达最低成团人数，两笔冻结均已取消。",
  guideQuorumOpen: "当前仅 2 人锁定（需 3 人），快进结束将自动取消两笔冻结。",
  guidePaid: "拨付已登记，可在下方验证签名账本。",
  guideRecordPayout: "请登记向工作坊基金的模拟拨付。",
  guideAllReleased: "全部押金均已退回。",
  guideReadyClose: "关闭活动以结算未签到的押金。",
  guideStart: "先进入签到台为 Alice 签到、保留 Bob 不签到，再回到此处关闭活动。",
  headingQuorumMissed: "未达最低人数",
  headingMinimumThree: "最低 3 人成团",
  headingEventClosed: "活动已关闭",
  headingReadyClose: "可关闭活动",
  headingGuestList: "嘉宾名单",
  refundedSmall: "cancel_invoice · 付款方手续费 0 CKB",
  forfeitedSmall: "settle_invoice · 付款方手续费 {fee} CKB",
  closeEvent: "关闭活动",
  advanceEnd: "快进至活动结束",
  simulatedPayout: "模拟拨付 · {amount} CKB · 零手续费",
  recordPayout: "登记拨付",
  tagPrefix: "离线引导演示",
  eventMinimum: "最低 3 人成团",
  eventStandard: "Fiber Builders Night",
  invoiceIssued: "已开具账单",
  totalHeld: "冻结中",
  totalReleased: "已退回",
  totalForfeited: "已扣除",
  ledgerHeading: "公开账本",
  ledgerIntro:
    "对模拟支付生成真实的 v3 签名。刷新页面将生成新的签名密钥。",
  verifyBtn: "验证账本签名",
  downloadBtn: "下载快照",
  checkedNote: "{name} · 已通过 cancel_invoice 退回 1 CKB",
  aliasTaken: "请换一个不同的昵称。",
  verifySuccess: "签名有效 · 序号 {seq} · {count}{payout}",
  receiptSingular: "{n} 份扣除收据",
  receiptPlural: "{n} 份扣除收据",
  payoutVerifiedSuffix: " · 拨付原像已验证",
  commitmentLabel: "检查点承诺值",
  verifyUnavailable: "无法完成验证，请使用支持 Web Crypto Ed25519 的浏览器。",
};

type Lang = "en" | "zh";
type LedgerRow = Head["payload"]["rows"][number];
type Seat = { name: string; row: LedgerRow; secret: string; routed: boolean };
type Workshop = {
  id: string;
  seats: Seat[];
  ended: boolean;
  closed: number | null;
  payout: Head["payload"]["payout"];
  last?: Head;
};

function normalizeLang(value: string | null | undefined): Lang | null {
  if (!value) return null;
  const lower = value.trim().toLowerCase();
  if (lower === "zh" || lower.startsWith("zh-")) return "zh";
  if (lower === "en" || lower.startsWith("en-")) return "en";
  return null;
}

function tourStore(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function resolveTourLang(): Lang {
  if (typeof location !== "undefined") {
    const fromUrl = normalizeLang(
      new URLSearchParams(location.search).get("lang"),
    );
    if (fromUrl) return fromUrl;
  }
  try {
    const stored = normalizeLang(tourStore()?.getItem("showup.lang"));
    if (stored) return stored;
  } catch {}
  if (typeof navigator !== "undefined") {
    const list = navigator.languages?.length
      ? navigator.languages
      : navigator.language
        ? [navigator.language]
        : [];
    for (const item of list) {
      const matched = normalizeLang(item);
      if (matched) return matched;
    }
  }
  return "en";
}

function runTour() {
  const base64 = (v: ArrayBuffer) =>
    btoa(String.fromCharCode(...new Uint8Array(v)));
  const hex = (v: ArrayBuffer) =>
    "0x" +
    Array.from(new Uint8Array(v), (b) => b.toString(16).padStart(2, "0")).join(
      "",
    );
  const bytes = (n: number) =>
    crypto.getRandomValues(new Uint8Array(n)).buffer;
  const workshop = (): Workshop => ({
    id: base64(bytes(24)).replaceAll("/", "_").replaceAll("+", "-"),
    seats: [],
    ended: false,
    closed: null,
    payout: null,
  });
  const standard = workshop(),
    minimum = workshop();
  const main = document.querySelector("main")!,
    nav = document.querySelector("nav")!;
  const $ = (selector: string) =>
    document.querySelector<HTMLElement>(selector)!;
  let lang: Lang = resolveTourLang(),
    current = standard,
    role = "Dashboard",
    visitor = "",
    busy = false,
    lastNote: { name: string } | null = null,
    lastVerify:
      | { ok: true; seq: number; receipts: number; payout: boolean; commitment: string }
      | { ok: false }
      | null = null,
    ed25519Failed = false;
  let signer: CryptoKeyPair;

  function t(key: TourKey, params?: Record<string, string | number>) {
    const dict = lang === "zh" ? tourZh : tourEn;
    let out = dict[key];
    if (!params) return out;
    return out.replace(/\{(\w+)\}/g, (_, k: string) =>
      params[k] !== undefined ? String(params[k]) : "{" + k + "}",
    );
  }
  function roleText(name: string) {
    const key = ("role." + name) as TourKey;
    return key in tourEn ? t(key) : name;
  }
  function statusText(status: string) {
    const key = ("status." + status) as TourKey;
    return key in tourEn ? t(key) : status;
  }
  function applyChrome() {
    document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
    document.title = t("title");
    $(".top .badge").textContent = t("badge");
    $(".top .reset-note").textContent = t("resetNote");
    $(".lang-switch").setAttribute("aria-label", t("langAria"));
    $('[data-action="lang:en"]').setAttribute(
      "aria-pressed",
      String(lang === "en"),
    );
    $('[data-action="lang:zh"]').setAttribute(
      "aria-pressed",
      String(lang === "zh"),
    );
    nav.setAttribute("aria-label", t("rolesAria"));
    $("footer").textContent = t(ed25519Failed ? "footerNoEd25519" : "footer");
  }
  async function proof() {
    const data = bytes(32);
    return {
      payment_hash: hex(await crypto.subtle.digest("SHA-256", data)),
      payment_preimage: hex(data),
    };
  }
  async function lock(w: Workshop, name: string, routed = false) {
    const { payment_hash, payment_preimage } = await proof();
    const steps = ["Invoice issued", "Received", "Locked"].map((outcome) => ({
      at: Date.now(),
      outcome,
    }));
    w.seats.push({
      name,
      routed,
      secret: payment_preimage,
      row: {
        status: "Locked",
        payment_hash,
        checked: false,
        timeline: { steps, expiry: null, side: "Payer" },
      },
    });
  }
  function resolveSeat(seat: Seat, checked: boolean, forfeit = false) {
    const { row } = seat;
    if (row.status !== "Locked") return;
    row.checked = checked;
    row.status = forfeit ? "Forfeited" : "Refunded";
    if (forfeit) row.payment_preimage = seat.secret;
    seat.secret = "";
    const results = forfeit
      ? ["settle_invoice", "Paid", "Success"]
      : ["cancel_invoice", "Cancelled", "Failed"];
    for (const outcome of results)
      row.timeline.steps.push({ at: Date.now(), outcome });
  }
  async function snapshot(w: Workshop) {
    const rows = structuredClone(w.seats.map((s) => s.row)).sort((a, b) =>
      a.payment_hash < b.payment_hash ? -1 : 1,
    );
    const old = w.last;
    if (
      old &&
      old.payload.closed === w.closed &&
      old.payload.payout === w.payout &&
      JSON.stringify(old.payload.rows) === JSON.stringify(rows)
    )
      return old;
    const payload: Head["payload"] = {
      version: 3,
      event: w.id,
      seq: (old?.payload.seq ?? 0) + 1,
      prev: old ? await headHash(old) : null,
      generated_at: Math.max(
        Date.now(),
        w.closed ?? 0,
        w.payout?.recorded_at ?? 0,
        old?.payload.generated_at ?? 0,
      ),
      closed: w.closed,
      deposit: 1,
      fund: "Workshop fund",
      simulated: true,
      payout: w.payout,
      rows,
    };
    const publicKey = base64(
      await crypto.subtle.exportKey("spki", signer.publicKey),
    );
    const signature = base64(
      await crypto.subtle.sign(
        "Ed25519",
        signer.privateKey,
        new TextEncoder().encode(JSON.stringify(payload)),
      ),
    );
    const head = { payload, publicKey, signature };
    await verifyLedger(head, w.id);
    if (old) await verifyExtension(old, head);
    w.last = head;
    return head;
  }
  function button(label: string, action: string, sub = false) {
    return `<button class="${sub ? "sub" : ""}" data-action="${action}">${label}</button>`;
  }
  const byStatus = (status: string) =>
    current.seats.filter((s) => s.row.status === status);
  const escape = (name: string) =>
    name
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;");
  function renderVerify() {
    const el = document.querySelector<HTMLElement>("#result");
    if (!el || !lastVerify) return;
    if (!lastVerify.ok) {
      el.textContent = t("verifyUnavailable");
      return;
    }
    const count = t(
      lastVerify.receipts === 1 ? "receiptSingular" : "receiptPlural",
      { n: lastVerify.receipts },
    );
    el.innerHTML = `<p class="success">${t("verifySuccess", {
      seq: lastVerify.seq,
      count,
      payout: lastVerify.payout ? t("payoutVerifiedSuffix") : "",
    })}</p>${t("commitmentLabel")}<code>${lastVerify.commitment}</code>`;
  }
  function render() {
    applyChrome();
    const { seats, ended, closed, payout } = current;
    const locked = byStatus("Locked").length,
      released = byStatus("Refunded").length;
    const forfeits = byStatus("Forfeited"),
      amount = forfeits.length;
    const quorum = current === minimum;
    const roles = [
      "Dashboard",
      "Door",
      "Alice",
      "Bob",
      "RSVP",
      "Minimum",
      ...(visitor ? ["My ticket"] : []),
    ];
    nav.innerHTML = roles
      .map(
        (name) =>
          `<button aria-pressed="${name === role}" data-action="go:${name}">${roleText(name)}</button>`,
      )
      .join("");
    const ticket = ["My ticket", "Alice", "Bob"].includes(role)
      ? seats.find((s) => s.name === (role === "My ticket" ? visitor : role))
      : undefined;
    let body = "";
    if (role === "Door") {
      body = `<h2>${t("doorHeading")}</h2><p>${t("doorIntro")}</p>`;
      if (!locked) body += `<p>${t("doorEmpty")}</p>`;
      seats.forEach(({ name, row }, i) => {
        if (row.status === "Locked")
          body += `<div class="row"><b>${escape(name)}</b>${button(t("checkIn"), "check:" + i)}</div>`;
      });
    } else if (role === "RSVP" || (role === "My ticket" && !ticket)) {
      body = ended
        ? `<h2>${t("rsvpEnded")}</h2>`
        : visitor
          ? `<h2>${t("rsvpFreeTag", { name: escape(visitor) })}</h2><p>${t("rsvpLockedIntro")}</p>${button(t("lockBtn"), "lock")}`
          : `<h2>${t("rsvpHeading")}</h2><p>${t("rsvpIntro")}</p><form><label>${t("aliasLabel")}<input required maxlength="32" name="alias" placeholder="${t("aliasPlaceholder")}"></label><button>${t("rsvpSubmit")}</button></form>`;
      if (role === "RSVP" && visitor && seats.some((s) => s.name === visitor))
        body = button(t("viewMyTicket"), "go:My ticket");
    } else if (ticket) {
      const { name, row, routed } = ticket;
      body = `<h2>${escape(name)} · ${statusText(row.status)}</h2><p>${
        row.status === "Locked"
          ? t("ticketLocked")
          : row.status === "Refunded"
            ? t("ticketRefunded")
            : t("ticketForfeited", { fee: routed ? "0.001" : "0" })
      }</p>
   <code>${row.payment_hash}</code><p>${row.timeline.steps.map(({ outcome }) => outcome === tourEn.invoiceIssued ? t("invoiceIssued") : outcome).join(" → ")}</p>${button(t("openDoor"), "go:Door", true)}`;
    } else {
      const guide = quorum
        ? closed
          ? t("guideQuorumClosed")
          : t("guideQuorumOpen")
        : closed
          ? amount
            ? payout
              ? t("guidePaid")
              : t("guideRecordPayout")
            : t("guideAllReleased")
          : ended
            ? t("guideReadyClose")
            : t("guideStart");
      body = `<h2>${
        quorum
          ? closed
            ? t("headingQuorumMissed")
            : t("headingMinimumThree")
          : closed
            ? t("headingEventClosed")
            : ended
              ? t("headingReadyClose")
              : t("headingGuestList")
      }</h2><p>${guide}</p>`;
      for (const { name, row, routed } of seats) {
        body += `<div class="row"><b>${escape(name)}</b><span>${statusText(row.status)}</span></div>`;
        if (row.status === "Refunded")
          body += `<small>${t("refundedSmall")}</small>`;
        if (row.status === "Forfeited")
          body += `<small>${t("forfeitedSmall", { fee: routed ? "0.001" : "0" })}</small>`;
      }
      if (!closed) {
        if (!quorum && !ended) body += button(t("openDoor"), "go:Door");
        body += ended
          ? button(t("closeEvent"), "close")
          : button(t("advanceEnd"), "end", !quorum);
      } else if (amount)
        body += payout
          ? `<p>${t("simulatedPayout", { amount })}</p><code>${payout.payment_hash}</code>`
          : button(t("recordPayout"), "payout");
    }
    const note = lastNote
      ? t("checkedNote", { name: escape(lastNote.name) })
      : "";
    main.innerHTML = `<div class="tag">${t("tagPrefix")} &nbsp; / &nbsp; ${roleText(role).toUpperCase()}</div><h1>${t(quorum ? "eventMinimum" : "eventStandard")}</h1>
 <div class="totals">${[
   [t("totalHeld"), locked],
   [t("totalReleased"), released],
   [t("totalForfeited"), amount],
 ]
   .map(
     ([label, value]) =>
       `<div>${label}<strong>${value} <small>CKB</small></strong></div>`,
   )
   .join("")}</div>
 ${note ? `<p class="success" role="status">${note}</p>` : ""}
 <section>${body}</section>
 <section><h2>${t("ledgerHeading")}</h2><p>${t("ledgerIntro")}</p>
 ${button(t("verifyBtn"), "verify", true)}${button(t("downloadBtn"), "download", true)}<div id="result" role="status"></div></section>`;
    renderVerify();
  }
  async function act(action: string) {
    if (busy) return;
    busy = true;
    try {
      const [cmd, arg] = action.split(":");
      if (cmd === "lang") {
        const next = normalizeLang(arg);
        if (next && next !== lang) {
          lang = next;
          try {
            tourStore()?.setItem("showup.lang", next);
          } catch {}
          if (
            typeof location !== "undefined" &&
            typeof history !== "undefined"
          ) {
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
          render();
        }
        return;
      }
      lastNote = null;
      if (cmd === "go") {
        role = arg;
        current = role === "Minimum" ? minimum : standard;
        lastVerify = null;
        window.scrollTo(0, 0);
      } else if (cmd === "check") {
        const seat = standard.seats[Number(arg)];
        if (standard.closed || seat.row.status !== "Locked") return;
        resolveSeat(seat, true);
        lastNote = { name: seat.name };
        render();
        return;
      } else if (cmd === "register") {
        const name = $("input") as HTMLInputElement;
        if (
          !name.value.trim() ||
          standard.seats.some(
            (s) => s.name.toLowerCase() === name.value.trim().toLowerCase(),
          )
        ) {
          name.setCustomValidity(t("aliasTaken"));
          name.reportValidity();
          name.oninput = () => name.setCustomValidity("");
          return;
        }
        visitor = name.value.trim();
        role = "My ticket";
      } else if (
        cmd === "lock" &&
        !standard.ended &&
        visitor &&
        !standard.seats.some((s) => s.name === visitor)
      ) {
        await lock(standard, visitor);
        role = "My ticket";
      } else if (cmd === "end") {
        current.ended = true;
        if (current === minimum) {
          current.closed = Date.now();
          current.seats.forEach((s) => resolveSeat(s, false));
        }
      } else if (cmd === "close" && current.ended && !current.closed) {
        current.closed = Date.now();
        current.seats.forEach((s) => resolveSeat(s, false, true));
      } else if (cmd === "payout" && current.closed && !current.payout) {
        const amount = byStatus("Forfeited").length * 1e8;
        const { payment_hash, payment_preimage } = await proof();
        current.payout = {
          payment_hash,
          amount,
          fee: 0,
          payment_preimage,
          recorded_at: Math.max(Date.now(), current.closed),
        };
      } else if (cmd === "verify" || cmd === "download") {
        const head = await snapshot(current);
        if (cmd === "download") {
          const file = document.createElement("a");
          file.download = "showup-tour.json";
          file.href =
            "data:application/json," + encodeURIComponent(JSON.stringify(head));
          file.click();
          return;
        }
        const { receipts } = await verifyLedger(head, current.id);
        lastVerify = {
          ok: true,
          seq: head.payload.seq,
          receipts,
          payout: Boolean(head.payload.payout),
          commitment: await anchor(head),
        };
        renderVerify();
        return;
      }
      render();
    } catch {
      lastVerify = { ok: false };
      renderVerify();
    } finally {
      busy = false;
    }
  }
  async function start() {
    await lock(standard, "Comet");
    resolveSeat(standard.seats[0], true);
    await lock(standard, "Alice");
    await lock(standard, "Bob", true);
    await lock(minimum, "Luna");
    await lock(minimum, "Orbit", true);
    render();
    document.addEventListener("click", (event) => {
      const target = (event.target as HTMLElement).closest("button");
      if (target?.dataset.action) void act(target.dataset.action);
    });
    document.addEventListener("submit", (event) => {
      event.preventDefault();
      void act("register");
    });
    signer = await crypto.subtle.generateKey("Ed25519", false, [
      "sign",
      "verify",
    ]);
  }
  void start().catch(() => {
    ed25519Failed = true;
    applyChrome();
  });
}

if (typeof document !== "undefined") runTour();
