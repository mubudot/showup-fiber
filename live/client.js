// Only the opt-in disk variant includes this entry point. No live requests
// are made until the visitor opens the dialog.
(() => {
  const origin = document.currentScript.dataset.live;
  const slot = "showup.live." + origin;
  const entry = document.createElement("div");
  entry.id = "live-entry";
  entry.innerHTML =
    '<span>Operator wallets · 1 test CKB</span><button type="button">Live testnet run ↗</button>';
  document.body.prepend(entry);
  const dialog = document.createElement("dialog");
  dialog.id = "live-run";
  dialog.setAttribute("aria-labelledby", "live-title");
  dialog.innerHTML = `
    <div class="live-top"><b>FIBER / TESTNET</b><button aria-label="Back to simulation" type="button">Close</button></div>
    <h2 id="live-title">Live testnet run</h2>
    <p>Alice and the host are our nodes. They move real testnet CKB. You don’t need a wallet and can’t receive funds.</p>
    <div class="live-amount"><span>Deposit</span><strong>1 CKB</strong><small>Direct · zero fee limit</small></div>
    <div class="live-progress" role="status"></div>
    <div class="live-actions">
      <button data-act="start">Hold 1 test CKB</button>
      <button data-act="check-in" hidden>Check in · release</button>
      <button data-act="no-show" hidden>Miss event · settle</button>
      <button data-act="refresh" hidden>Refresh status</button>
      <button data-act="reset" hidden>New run</button>
    </div>
    <p class="live-error" role="alert"></p>
    <div class="live-proof"></div>
    <small>No choice within two minutes starts cancellation. Miss the event to settle after 15 seconds. The host then pays Alice back in a separate payment. Closing this panel won’t undo a choice.</small>`;
  document.body.append(dialog);
  const find = (selector) => dialog.querySelector(selector);
  const message = find(".live-progress"),
    problem = find(".live-error"),
    proof = find(".live-proof");
  const actions = [...dialog.querySelectorAll("[data-act]")];
  const labels = {
    starting: "Creating a testnet hold invoice…",
    paying: "Alice is paying the invoice…",
    held: "1 CKB held. Choose what happens at the door.",
    closing: "No-show selected. Waiting for the event to close.",
    cancelling: "Releasing the hold…",
    settling: "Settling the no-show…",
    returnDue: "Deposit settled. Checking the host’s balance…",
    returning: "Deposit settled. Returning 1 CKB to Alice…",
    refunded:
      "Checked in. The invoice was cancelled and Alice’s balance is restored.",
    returned:
      "No-show settled. The host paid 1 CKB back to Alice. Both balances are restored.",
    cancelled: "Run cancelled. No deposit was kept.",
  };
  let key = "",
    timer,
    busy = false;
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
  function hash(label, value) {
    if (!value) return;
    const name = document.createElement("small"),
      code = document.createElement("code");
    name.textContent = label;
    code.textContent = value;
    proof.append(name, code);
  }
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
      throw Error(data.error || "Live run unavailable.");
    }
    return data;
  }
  async function update(action = "refresh") {
    if (busy) return;
    clearTimeout(timer);
    busy = true;
    problem.textContent = "";
    for (const b of actions) b.disabled = true;
    try {
      if (action === "reset") remember("");
      if (!key && action !== "start") {
        message.textContent = "Checking testnet availability…";
        proof.replaceChildren();
        show();
        const h = await request("health", false);
        message.textContent =
          h.reason ||
          (h.active
            ? "A run is active. Try again shortly."
            : "Ready · " +
              h.today.runs +
              " of " +
              h.limits.perDay +
              " daily runs used. Up to three per hour per address.");
        show(h.paused || h.active ? "refresh" : "start");
        return;
      }
      const r = await request(
        action === "check-in" || action === "no-show" ? "run/" + action : "run",
        action !== "refresh",
      );
      if (r.key) remember(r.key);
      const done = ["returned", "refunded", "cancelled"].includes(r.phase);
      message.textContent = labels[r.phase] || "Checking…";
      if (r.phase === "closing" || r.phase === "held") {
        const time = r.phase === "held" ? r.deadline : r.closesAt;
        message.textContent +=
          " " + Math.max(0, Math.ceil((time - Date.now()) / 1000)) + " s";
      }
      proof.replaceChildren();
      hash("Deposit payment hash", r.paymentHash);
      hash("Return payment hash", r.returnHash);
      if (r.reason) {
        problem.textContent = r.reason;
        show("refresh");
      } else if (done) show("reset");
      else {
        if (r.phase === "held") show("check-in", "no-show");
        else show();
        if (dialog.open) timer = setTimeout(() => update(), 2000);
      }
    } catch (err) {
      problem.textContent =
        err.name === "Error"
          ? err.message
          : "Could not reach the live service. Check status before retrying.";
      show("refresh");
    } finally {
      busy = false;
      for (const b of actions) b.disabled = false;
    }
  }
  for (const b of actions) b.onclick = () => update(b.dataset.act);
  find(".live-top button").onclick = () => dialog.close();
  dialog.onclose = () => clearTimeout(timer);
  entry.querySelector("button").onclick = () => {
    dialog.showModal();
    update();
  };
})();
