// Only the opt-in disk variant includes this entry point. No live requests
// are made until the visitor opens the dialog.
(() => {
  const origin = document.currentScript.dataset.live;
  const slot = "showup.live." + origin;
  const LANG_KEY = "showup.lang";
  const LANG_EVENT = "showup-lang-change";

  const DICT = {
    en: {
      entryNote: "Operator wallets · 1 test CKB",
      entryButton: "Live testnet run",
      topBadge: "FIBER / TESTNET",
      closeAria: "Back to simulation",
      close: "Close",
      title: "Live testnet run",
      intro:
        "Our nodes move real testnet CKB. You don’t need a wallet and can’t receive funds. This run stays separate from the simulated dashboard and ledger.",
      depositLabel: "Deposit",
      depositAmount: "1 CKB",
      depositNote: "Direct · zero fee limit",
      actStart: "Hold 1 test CKB",
      actCheckIn: "Check in · release",
      actNoShow: "Miss event · settle",
      actRefresh: "Refresh status",
      actDone: "Done",
      footnote:
        "No choice within two minutes starts cancellation. Miss the event to settle after 15 seconds. The host then pays Alice back in a separate payment. Closing this panel won’t undo a choice.",
      checking: "Checking testnet availability…",
      checkingPhase: "Checking…",
      activeRun: "A run is active. Try again shortly.",
      ready: "Ready · {runs} of {perDay} daily runs used.",
      readyBasic: "Ready.",
      readyPerNetwork:
        " Per network, up to {perHour} per hour and {perClientDay} in 24 hours.",
      oneRun: "1 run",
      manyRuns: "{n}",
      errPerHour: "{count} per hour per network. Try again later.",
      errPerDay: "{count} per network in 24 hours. Try again later.",
      errRunSingular: "1 run",
      errRunPlural: "{n} runs",
      secondsLeft: " {s} s left",
      depositHash: "Deposit payment hash",
      returnHash: "Return payment hash",
      copy: "Copy",
      copied: "Copied",
      selected: "Selected",
      copyAria: "Copy {label}",
      unavailable: "Live run unavailable.",
      unreachable:
        "Could not reach the live service. Check status before retrying.",
      "phase.starting": "Creating a testnet hold invoice…",
      "phase.paying": "Alice is paying the invoice…",
      "phase.held": "1 CKB held. Choose what happens at the door.",
      "phase.closing": "No-show selected. Waiting for the event to close.",
      "phase.cancelling": "Releasing the hold…",
      "phase.settling": "Settling the no-show…",
      "phase.returnDue": "Deposit settled. Checking the host’s balance…",
      "phase.returning": "Deposit settled. Returning 1 CKB to Alice…",
      "phase.refunded":
        "Refunded. Check-in cancelled the invoice and Alice’s balance is restored.",
      "phase.returned":
        "No-show settled. The host paid 1 CKB back to Alice. Both balances are restored.",
      "phase.cancelled": "Run cancelled. No deposit was kept.",
    },
    zh: {
      entryNote: "运营方测试钱包 · 1 测试网 CKB",
      entryButton: "实时测试网运行",
      topBadge: "FIBER / 测试网",
      closeAria: "返回模拟演示",
      close: "关闭",
      title: "实时测试网运行",
      intro:
        "由运营方节点在测试网真实划转 CKB。你无需连接钱包，也不会收到资金。本次运行与模拟控制台及账本完全独立。",
      depositLabel: "押金",
      depositAmount: "1 CKB",
      depositNote: "直连通道 · 手续费上限为 0",
      actStart: "锁定 1 测试网 CKB",
      actCheckIn: "签到 · 退回押金",
      actNoShow: "缺席 · 结算押金",
      actRefresh: "刷新状态",
      actDone: "完成",
      footnote:
        "2 分钟内未选择将自动取消押金冻结。选择缺席将在 15 秒后结算，随后主办方会另发一笔付款将 1 CKB 退还给 Alice。关闭此面板不会撤销已做出的选择。",
      checking: "正在检查测试网可用性…",
      checkingPhase: "正在检查状态…",
      activeRun: "当前已有运行进行中，请稍后再试。",
      ready: "已就绪 · 今日已用 {runs} / {perDay} 次。",
      readyBasic: "已就绪。",
      readyPerNetwork: "同一 IP 网段每小时最多 {perHour}，24 小时最多 {perClientDay}。",
      oneRun: "1 次",
      manyRuns: "{n} 次",
      errPerHour: "你所在的 IP 网段每小时最多运行 {count}，请稍后再试。",
      errPerDay: "你所在的 IP 网段 24 小时内最多运行 {count}，请稍后再试。",
      errRunSingular: "1 次",
      errRunPlural: "{n} 次",
      secondsLeft: " 剩余 {s} 秒",
      depositHash: "押金支付哈希",
      returnHash: "退还支付哈希",
      copy: "复制",
      copied: "已复制",
      selected: "已选中",
      copyAria: "复制{label}",
      unavailable: "实时测试网运行暂不可用。",
      unreachable: "无法连接到实时服务，请先刷新状态后再重试。",
      "phase.starting": "正在创建测试网押金冻结账单…",
      "phase.paying": "Alice 正在支付账单…",
      "phase.held": "已冻结 1 CKB，请选择现场签到结果。",
      "phase.closing": "已选择缺席，等待活动关闭结算。",
      "phase.cancelling": "正在取消冻结并退回押金…",
      "phase.settling": "正在结算缺席押金…",
      "phase.returnDue": "押金已结算，正在核查主办方余额…",
      "phase.returning": "押金已结算，正在向 Alice 退还 1 CKB…",
      "phase.refunded": "已退回。签到已取消账单，Alice 余额已恢复。",
      "phase.returned":
        "缺席已结算，主办方已将 1 CKB 退还给 Alice，双方余额均已恢复。",
      "phase.cancelled": "本次运行已取消，未扣留任何押金。",
    },
  };

  const BACKEND_ZH = {
    "Proxy client address required.": "缺少代理客户端地址。",
    "Send JSON.": "请发送 JSON 格式请求。",
    "Body too large.": "请求体过大。",
    "Send an empty JSON object.": "请发送空的 JSON 对象。",
    "Too many requests. Wait a minute.": "请求过于频繁，请等待一分钟后再试。",
    "Untrusted host or origin.": "不受信任的主机或来源。",
    "Unknown route.": "未知接口路径。",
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

  function normalizeLang(value) {
    if (!value) return null;
    const lower = String(value).trim().toLowerCase();
    if (lower === "zh" || lower.startsWith("zh-")) return "zh";
    if (lower === "en" || lower.startsWith("en-")) return "en";
    return null;
  }
  function resolveLang() {
    const fromUrl = normalizeLang(
      new URLSearchParams(location.search).get("lang"),
    );
    if (fromUrl) return fromUrl;
    try {
      const stored = normalizeLang(localStorage.getItem(LANG_KEY));
      if (stored) return stored;
    } catch {}
    const list =
      navigator.languages && navigator.languages.length
        ? navigator.languages
        : navigator.language
          ? [navigator.language]
          : [];
    for (const item of list) {
      const matched = normalizeLang(item);
      if (matched) return matched;
    }
    return "en";
  }

  let lang = resolveLang();
  function t(id, params) {
    let text = DICT[lang][id];
    if (!params) return text;
    return text.replace(/\{(\w+)\}/g, (_, k) =>
      params[k] !== undefined ? String(params[k]) : "{" + k + "}",
    );
  }
  function isPosInt(v) {
    return typeof v === "number" && Number.isSafeInteger(v) && v > 0;
  }
  function formatHealthReady(h) {
    const base =
      isPosInt(h?.limits?.perDay) && typeof h?.today?.runs === "number"
        ? t("ready", { runs: h.today.runs, perDay: h.limits.perDay })
        : t("readyBasic");
    const perHour = h?.limits?.perHour;
    const perClientDay = h?.limits?.perClientDay;
    if (!isPosInt(perHour) || !isPosInt(perClientDay)) return base;
    return (
      base +
      t("readyPerNetwork", {
        perHour: perHour === 1 ? t("oneRun") : t("manyRuns", { n: perHour }),
        perClientDay:
          perClientDay === 1
            ? t("oneRun")
            : t("manyRuns", { n: perClientDay }),
      })
    );
  }
  function tBackend(msg) {
    if (!msg) return msg;
    let m = msg.match(/^([1-9]\d*) runs? per hour per network\. Try again later\.$/);
    if (m) {
      const n = Number(m[1]);
      return t("errPerHour", {
        count: n === 1 ? t("errRunSingular") : t("errRunPlural", { n }),
      });
    }
    m = msg.match(/^([1-9]\d*) runs? per network in 24 hours\. Try again later\.$/);
    if (m) {
      const n = Number(m[1]);
      return t("errPerDay", {
        count: n === 1 ? t("errRunSingular") : t("errRunPlural", { n }),
      });
    }
    if (lang === "en") return msg;
    return BACKEND_ZH[msg] || msg;
  }

  const entry = document.createElement("div");
  entry.id = "live-entry";
  const entryNote = document.createElement("span");
  const entryButton = document.createElement("button");
  entryButton.type = "button";
  entry.append(entryNote, entryButton);
  document.body.prepend(entry);

  const dialog = document.createElement("dialog");
  dialog.id = "live-run";
  dialog.setAttribute("aria-labelledby", "live-title");
  dialog.innerHTML = `
    <div class="live-top"><b></b><button type="button"></button></div>
    <h2 id="live-title"></h2>
    <p class="live-intro"></p>
    <div class="live-amount"><span></span><strong></strong><small></small></div>
    <div class="live-progress" role="status"></div>
    <div class="live-actions">
      <button data-act="start"></button>
      <button data-act="check-in" hidden></button>
      <button data-act="no-show" hidden></button>
      <button data-act="refresh" hidden></button>
      <button data-act="done" hidden></button>
    </div>
    <p class="live-error" role="alert"></p>
    <div class="live-proof"></div>
    <small class="live-foot"></small>`;
  document.body.append(dialog);

  const find = (selector) => dialog.querySelector(selector);
  const topBadge = find(".live-top b"),
    closeBtn = find(".live-top button"),
    titleEl = find("#live-title"),
    introEl = find(".live-intro"),
    amountLabel = find(".live-amount span"),
    amountVal = find(".live-amount strong"),
    amountNote = find(".live-amount small"),
    message = find(".live-progress"),
    problem = find(".live-error"),
    proof = find(".live-proof"),
    footEl = find(".live-foot");
  const actions = [...dialog.querySelectorAll("[data-act]")];

  let key = "",
    timer,
    finished = false,
    busy = false,
    view = { kind: "idle" },
    lastError = null;
  try {
    key = sessionStorage.getItem(slot) || "";
  } catch {}
  function remember(value) {
    key = value;
    try {
      if (value) sessionStorage.setItem(slot, value);
      else sessionStorage.removeItem(slot);
    } catch {}
  }
  function show(...names) {
    for (const b of actions) b.hidden = !names.includes(b.dataset.act);
  }
  function hash(labelKey, value) {
    if (!value) return;
    const label = t(labelKey);
    const name = document.createElement("small"),
      code = document.createElement("code");
    name.textContent = label;
    code.textContent = value;
    const copy = document.createElement("button");
    copy.type = "button";
    copy.textContent = t("copy");
    copy.setAttribute(
      "aria-label",
      t("copyAria", { label: lang === "en" ? label.toLowerCase() : label }),
    );
    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(value);
        copy.textContent = t("copied");
      } catch {
        window.getSelection()?.selectAllChildren(code);
        copy.textContent = t("selected");
      }
    };
    name.append(copy);
    proof.append(name, code);
  }

  // Keep domain terms and quantities intact even where ICU treats them
  // as several words. This panel also runs standalone, outside React.
  const zhWords = typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter("zh", { granularity: "word" })
    : null;
  const units = /本次运行|IP 网段|每小时|测试网|链上|模拟控制台|\d+ (?:分钟|小时|秒|次|CKB)/;
  const fallback = /连接钱包|收到资金|自动取消|选择缺席|主办方|一笔付款|退还给|关闭此面板/;
  const groups = new RegExp("(" + units.source + (zhWords ? "" : "|" + fallback.source) + ")");

  function keepUnits(el) {
    if (lang !== "zh") return;
    function phrase(text) {
      const span = document.createElement("span");
      span.className = "live-unit";
      span.textContent = text;
      return span;
    }
    el.replaceChildren(...el.textContent.split(groups).flatMap((part, i) => {
      if (i % 2) return phrase(part);
      if (!zhWords) return part;
      return Array.from(zhWords.segment(part), ({ segment, isWordLike }) =>
        isWordLike && /\p{Script=Han}{2}/u.test(segment) ? phrase(segment) : segment,
      );
    }));
  }

  function renderStatic() {
    entryNote.textContent = t("entryNote");
    entryButton.textContent = t("entryButton");
    topBadge.textContent = t("topBadge");
    closeBtn.setAttribute("aria-label", t("closeAria"));
    closeBtn.textContent = t("close");
    titleEl.textContent = t("title");
    introEl.textContent = t("intro");
    amountLabel.textContent = t("depositLabel");
    amountVal.textContent = t("depositAmount");
    amountNote.textContent = t("depositNote");
    find('[data-act="start"]').textContent = t("actStart");
    find('[data-act="check-in"]').textContent = t("actCheckIn");
    find('[data-act="no-show"]').textContent = t("actNoShow");
    find('[data-act="refresh"]').textContent = t("actRefresh");
    find('[data-act="done"]').textContent = t("actDone");
    footEl.textContent = t("footnote");
    keepUnits(introEl);
    keepUnits(footEl);
  }

  function renderDynamic() {
    if (view.kind === "checking") {
      message.textContent = t("checking");
      proof.replaceChildren();
    } else if (view.kind === "health") {
      const h = view.data;
      message.textContent = h.reason
        ? tBackend(h.reason)
        : h.active
          ? t("activeRun")
          : formatHealthReady(h);
      proof.replaceChildren();
    } else if (view.kind === "run") {
      const r = view.data;
      const phaseKey = "phase." + r.phase;
      message.textContent =
        phaseKey in DICT.en ? t(phaseKey) : t("checkingPhase");
      if (r.phase === "closing" || r.phase === "held") {
        const time = r.phase === "held" ? r.deadline : r.closesAt;
        message.textContent += t("secondsLeft", {
          s: Math.max(0, Math.ceil((time - Date.now()) / 1000)),
        });
      }
      proof.replaceChildren();
      hash("depositHash", r.paymentHash);
      hash("returnHash", r.returnHash);
    }
    if (!lastError) problem.textContent = "";
    else if (lastError.kind === "backend")
      problem.textContent = tBackend(lastError.text);
    else if (lastError.kind === "unavailable")
      problem.textContent = t("unavailable");
    else problem.textContent = t("unreachable");
    keepUnits(message);
    keepUnits(problem);
  }

  renderStatic();

  window.addEventListener(LANG_EVENT, (ev) => {
    const next = normalizeLang(ev.detail);
    if (!next || next === lang) return;
    lang = next;
    renderStatic();
    renderDynamic();
  });

  async function request(path, post) {
    const res = await fetch(origin + "/api/" + path, {
      method: post ? "POST" : "GET",
      credentials: "omit",
      redirect: "error",
      cache: "no-store",
      headers: {
        ...(key ? { Authorization: "Bearer " + key } : {}),
        ...(post ? { "Content-Type": "application/json" } : {}),
      },
      body: post ? "{}" : undefined,
      signal: AbortSignal.timeout(12000),
    });
    const data = await res.json();
    if (!res.ok) {
      if (res.status === 404) remember("");
      const err = new Error(data.error || "");
      err.liveBackend = Boolean(data.error);
      throw err;
    }
    return data;
  }
  async function update(action = "refresh") {
    if (busy) return;
    clearTimeout(timer);
    busy = true;
    lastError = null;
    problem.textContent = "";
    for (const b of actions) b.disabled = true;
    try {
      if (!key && action !== "start") {
        view = { kind: "checking" };
        renderDynamic();
        show();
        const h = await request("health", false);
        view = { kind: "health", data: h };
        renderDynamic();
        show(h.paused || h.active ? "refresh" : "start");
        return;
      }
      const r = await request(
        action === "check-in" || action === "no-show" ? "run/" + action : "run",
        action !== "refresh",
      );
      if (r.key) remember(r.key);
      finished = ["returned", "refunded", "cancelled"].includes(r.phase);
      view = { kind: "run", data: r };
      lastError = r.reason ? { kind: "backend", text: r.reason } : null;
      renderDynamic();
      if (r.reason) {
        show("refresh");
      } else if (finished) show("done");
      else {
        if (r.phase === "held") show("check-in", "no-show");
        else show();
        if (dialog.open) timer = setTimeout(() => update(), 2000);
      }
    } catch (err) {
      lastError =
        err.name === "Error"
          ? err.liveBackend
            ? { kind: "backend", text: err.message }
            : { kind: "unavailable" }
          : { kind: "unreachable" };
      renderDynamic();
      show("refresh");
    } finally {
      busy = false;
      for (const b of actions) b.disabled = false;
    }
  }
  for (const b of actions)
    b.onclick = () =>
      b.dataset.act === "done" ? dialog.close() : update(b.dataset.act);
  closeBtn.onclick = () => dialog.close();
  dialog.onclose = () => {
    clearTimeout(timer);
    if (finished) {
      finished = false;
      remember("");
    }
  };
  entryButton.onclick = () => {
    dialog.showModal();
    update();
  };
})();
