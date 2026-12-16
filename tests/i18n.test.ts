import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";
import { transformSync } from "esbuild";
import {
  backendZh,
  demoLabel,
  setDemoWorkshops,
  en,
  normalizeLang,
  resolveLang,
  t,
  translateBackendMessage,
  zh,
} from "../web/i18n.ts";
import { tourEn, tourZh } from "../web/tour.ts";

function placeholders(text: string): string[] {
  return [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
}

function assertParity(
  label: string,
  left: Record<string, string>,
  right: Record<string, string>,
) {
  const leftKeys = Object.keys(left).sort();
  const rightKeys = Object.keys(right).sort();
  assert.deepEqual(leftKeys, rightKeys, label + " key mismatch");
  assert.ok(leftKeys.length > 0, label + " must not be empty");
  for (const key of leftKeys) {
    assert.ok(
      typeof left[key] === "string" && left[key].trim().length > 0,
      label + " en empty: " + key,
    );
    assert.ok(
      typeof right[key] === "string" && right[key].trim().length > 0,
      label + " zh empty: " + key,
    );
    assert.deepEqual(
      placeholders(left[key]),
      placeholders(right[key]),
      label + " placeholder mismatch for " + key,
    );
  }
}

function loadLiveDictionaries() {
  const source = readFileSync("live/client.js", "utf8");
  const dictMatch = source.match(/const DICT = (\{[\s\S]*?\n  \});/);
  const backendMatch = source.match(/const BACKEND_ZH = (\{[\s\S]*?\n  \});/);
  assert.ok(dictMatch, "live/client.js DICT missing");
  assert.ok(backendMatch, "live/client.js BACKEND_ZH missing");
  const dict = vm.runInNewContext("(" + dictMatch[1] + ")") as {
    en: Record<string, string>;
    zh: Record<string, string>;
  };
  const liveBackendZh = vm.runInNewContext(
    "(" + backendMatch[1] + ")",
  ) as Record<string, string>;
  return { dict, liveBackendZh };
}

test("only seeded workshops translate their labels, including the fund", (ctx) => {
  ctx.after(() => setDemoWorkshops());
  setDemoWorkshops({
    Dashboard: "manage/sample",
    "My event": "manage/custom",
  });
  const fund = en["demo.fund"];
  assert.equal(demoLabel("sample", fund, "zh"), "工作坊基金");
  assert.equal(demoLabel("sample", fund, "en"), fund);
  assert.equal(demoLabel("custom", fund, "zh"), fund);
  assert.equal(demoLabel(undefined, fund, "zh"), fund);
  assert.equal(demoLabel("sample", "ShowUp", "zh"), "ShowUp");
});

test("en and zh dictionaries have identical keys, placeholders and non-empty values", () => {
  assertParity("web/i18n.ts", en, zh);
  assertParity("web/tour.ts", tourEn, tourZh);
  assert.equal(tourZh.eventStandard, "Fiber Builders Night");
  assert.equal(zh["create.eventNamePlaceholder"], tourEn.eventStandard);
  assert.equal(tourZh.invoiceIssued, "已开具账单");
  assert.equal(zh["timeline.issued"], tourZh.invoiceIssued);
  const { dict, liveBackendZh } = loadLiveDictionaries();
  assertParity("live/client.js", dict.en, dict.zh);
  for (const [key, value] of Object.entries(backendZh)) {
    assert.ok(
      key.trim().length > 0 && value.trim().length > 0,
      "backendZh: " + key,
    );
  }
  for (const [key, value] of Object.entries(liveBackendZh)) {
    assert.ok(
      key.trim().length > 0 && value.trim().length > 0,
      "live BACKEND_ZH: " + key,
    );
    assert.equal(
      backendZh[key],
      value,
      "live/client.js BACKEND_ZH should stay aligned with web/i18n.ts for: " +
        key,
    );
  }
});

// Explicit allowlist for non-dictionary UI strings, each with a documented reason.
const ALLOWLIST: Record<string, string> = {
  ShowUp: "Product proper noun",
  SHOWUP: "Product proper noun (ticket wordmark)",
  CKB: "Asset proper noun",
  tUSD: "Asset proper noun",
  Alice: "Demo participant proper noun",
  Bob: "Demo participant proper noun",
  Comet: "Demo participant proper noun",
  Nova: "Demo participant proper noun",
  Luna: "Demo participant proper noun",
  Orbit: "Demo participant proper noun",
  EN: "Language switch native label",
  中文: "Language switch native label",
  "--dry-run true": "fnn-cli command-line flag",
  "fibt…": "Testnet invoice bech32 prefix placeholder",
  "npm run verify -- showup-ledger.json": "CLI verification command",
  cancel_invoice: "Fiber RPC method name",
  settle_invoice: "Fiber RPC method name",
  tx: "Technical transaction prefix",
  ms: "Millisecond unit abbreviation",
  "0x": "Hex prefix",
  "showup:anchor:v1": "Protocol anchor commitment prefix",
  UTC: "Universal time zone token",
  queue_storage_unavailable: "Internal door-queue storage error code (mapped via t())",
};

// Explicit allowlist for multi-word non-UI internal keys / protocol strings matched by the fallback scan.
const INTERNAL_KEYS: Record<string, string> = {
  "Simulated Fiber": "Protocol network identifier from assets/ledger (mapped via netLabel)",
  "Fiber testnet": "Protocol network identifier from assets/ledger (mapped via netLabel)",
  "Checked in": "Internal seat status key from engine (mapped via statusLabel)",
  "Quorum releases": "Internal release bucket key from ledger (mapped via releaseLabel)",
  "Other refunds": "Internal release bucket key from ledger (mapped via releaseLabel)",
  "tUSD demo": "Internal demo role ID (mapped via roleLabel)",
  "tUSD Door": "Internal demo role ID (mapped via roleLabel)",
  "tUSD Alice": "Internal demo role ID (mapped via roleLabel)",
  "tUSD Bob": "Internal demo role ID (mapped via roleLabel)",
  "tUSD RSVP": "Internal demo role ID (mapped via roleLabel)",
  "tUSD minimum": "Internal demo role ID (mapped via roleLabel)",
  "tUSD ticket": "Internal demo role ID (mapped via roleLabel)",
  "Minimum dashboard": "Internal demo role ID (mapped via roleLabel)",
  "My ticket": "Internal demo role ID (mapped via roleLabel / roleText)",
  "My event": "Internal demo role ID (mapped via roleLabel)",
  "Signer pin": "Verifier check ID from verify-ledger.ts (mapped via verifyCheckLabel)",
  "Payout preimage": "Verifier check ID from verify-ledger.ts (mapped via verifyCheckLabel)",
  "History link": "Verifier check ID from verify-ledger.ts (mapped via verifyCheckLabel)",
  "Unexpected signer.": "Verifier error string from verify-ledger.ts (mapped via tBackend)",
  "Invalid payout attestation.": "Verifier error string from verify-ledger.ts (mapped via tBackend)",
  "Invalid receipt.": "Verifier error string from verify-ledger.ts (mapped via tBackend)",
  "Duplicate checkpoint.": "Verifier error string from verify-ledger.ts (mapped via tBackend)",
  "Invoice issued": "Signed ledger JSON timeline.steps[].outcome protocol token in tour",
  "Workshop fund": "Signed ledger JSON payload.fund data field in tour",
  "fnn-cli payment get_payment --payment-hash": "CLI verification command prefix (intentionally untranslated)",
};

const TWO_ENGLISH_WORDS = /[A-Za-z]{2,}[ '’][A-Za-z]{2,}/;

function isAllowlisted(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return true;
  if (trimmed in ALLOWLIST) return true;
  // Pure punctuation, numbers, symbols, arrows, separators, hex
  if (/^[\d\s·•–—→↗✓✗⚠×/().,:;+\-!?%#\[\]]+$/.test(trimmed)) return true;
  if (/^(?:cancel_invoice|settle_invoice)\s*·$/.test(trimmed)) return true;
  if (/^tx$/.test(trimmed) || /^ms$/.test(trimmed)) return true;
  if (/^0x[0-9a-f]+$/i.test(trimmed)) return true;
  if (/^\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?\s+UTC$/.test(trimmed)) return true;
  if (/^(?:docs\/)?[A-Z0-9_]+\.md$/.test(trimmed)) return true;
  return false;
}

const UI_ATTRS = new Set([
  "aria-label",
  "title",
  "placeholder",
  "label",
  "detail",
  "tag",
  "alt",
]);

// Function names whose string arguments are dictionary keys, selectors, URLs, or technical IDs.
const NON_UI_CALLS = new Set([
  "t",
  "tBackend",
  "roleLabel",
  "statusLabel",
  "releaseLabel",
  "moneyLabel",
  "roleText",
  "statusText",
  "api",
  "go",
  "link",
  "set",
  "select",
  "setFilter",
  "selectRoute",
  "focus",
  "budget",
  "querySelector",
  "querySelectorAll",
  "getElementById",
  "getAttribute",
  "hasAttribute",
  "createElement",
  "addEventListener",
  "removeEventListener",
  "getItem",
  "setItem",
  "removeItem",
  "includes",
  "startsWith",
  "endsWith",
  "split",
  "replace",
  "replaceAll",
  "join",
  "indexOf",
  "toLocaleString",
  "toLocaleDateString",
  "toLocaleTimeString",
  "formatAsset",
  "formatUnits",
  "paymentCommand",
  "verifyLedger",
  "count",
  "byStatus",
  "hash",
  "show",
  "find",
  "props",
  "setLang",
  "normalizeLang",
  "useState",
]);
const isNonUiCall = (name: string) =>
  NON_UI_CALLS.has(name) || /^t\d+$/.test(name);

type Tok = {
  kind: "id" | "str" | "tpl" | "punct" | "num";
  value: string;
  line: number;
};

function tokenizeJs(code: string): Tok[] {
  const tokens: Tok[] = [];
  let i = 0;
  let line = 1;
  const n = code.length;
  while (i < n) {
    const ch = code[i];
    if (ch === "\n") {
      line++;
      i++;
      continue;
    }
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    // Comments
    if (ch === "/" && code[i + 1] === "/") {
      while (i < n && code[i] !== "\n") i++;
      continue;
    }
    if (ch === "/" && code[i + 1] === "*") {
      i += 2;
      while (i < n && !(code[i] === "*" && code[i + 1] === "/")) {
        if (code[i] === "\n") line++;
        i++;
      }
      i += 2;
      continue;
    }
    // String literal
    if (ch === '"' || ch === "'") {
      const startLine = line;
      const quote = ch;
      let raw = quote;
      i++;
      while (i < n && code[i] !== quote) {
        if (code[i] === "\\") {
          raw += code[i] + (code[i + 1] ?? "");
          if (code[i + 1] === "\n") line++;
          i += 2;
          continue;
        }
        raw += code[i++];
      }
      raw += quote;
      i++;
      let decoded = "";
      try {
        decoded = vm.runInNewContext(raw) as string;
      } catch {
        decoded = raw.slice(1, -1);
      }
      tokens.push({ kind: "str", value: decoded, line: startLine });
      continue;
    }
    // Template literal (capture static text segments as tpl tokens and tokenize ${...} inside)
    if (ch === "`") {
      const startLine = line;
      i++;
      let buf = "";
      const flush = (l: number) => {
        tokens.push({ kind: "tpl", value: buf, line: l });
        buf = "";
      };
      let segLine = startLine;
      while (i < n && code[i] !== "`") {
        if (code[i] === "\\") {
          buf += code[i + 1] ?? "";
          if (code[i + 1] === "\n") line++;
          i += 2;
          continue;
        }
        if (code[i] === "$" && code[i + 1] === "{") {
          flush(segLine);
          tokens.push({ kind: "punct", value: "${", line });
          i += 2;
          let depth = 1;
          let exprStart = i;
          while (i < n && depth > 0) {
            if (code[i] === "{") depth++;
            else if (code[i] === "}") {
              depth--;
              if (depth === 0) break;
            } else if (code[i] === '"' || code[i] === "'") {
              const q = code[i++];
              while (i < n && code[i] !== q) {
                if (code[i] === "\\") i++;
                i++;
              }
            }
            if (code[i] === "\n") line++;
            i++;
          }
          const inner = tokenizeJs(code.slice(exprStart, i));
          for (const tok of inner) tokens.push({ ...tok, line: segLine });
          tokens.push({ kind: "punct", value: "}", line });
          i++; // skip '}'
          segLine = line;
          continue;
        }
        if (code[i] === "\n") line++;
        buf += code[i++];
      }
      flush(segLine);
      i++; // skip closing '`'
      continue;
    }
    // Identifier
    if (/[A-Za-z_$]/.test(ch)) {
      const start = i;
      while (i < n && /[\w$]/.test(code[i])) i++;
      tokens.push({ kind: "id", value: code.slice(start, i), line });
      continue;
    }
    // Number
    if (/\d/.test(ch)) {
      const start = i;
      while (i < n && /[\w.]/.test(code[i])) i++;
      tokens.push({ kind: "num", value: code.slice(start, i), line });
      continue;
    }
    // Regex literal heuristic after operator/punct
    if (ch === "/") {
      const prev = tokens.at(-1);
      const regexAllowed =
        !prev ||
        (prev.kind === "punct" &&
          !["]", ")", "}"].includes(prev.value)) ||
        (prev.kind === "id" &&
          ["return", "case", "typeof", "in", "of"].includes(prev.value));
      if (regexAllowed) {
        i++;
        let inClass = false;
        while (i < n) {
          if (code[i] === "\\") {
            i += 2;
            continue;
          }
          if (code[i] === "[") inClass = true;
          else if (code[i] === "]") inClass = false;
          else if (code[i] === "/" && !inClass) {
            i++;
            while (i < n && /[a-z]/i.test(code[i])) i++;
            break;
          }
          i++;
        }
        tokens.push({ kind: "punct", value: "/re/", line });
        continue;
      }
    }
    // Multi-char operators
    const three = code.slice(i, i + 3);
    if (["===", "!==", "..."].includes(three)) {
      tokens.push({ kind: "punct", value: three, line });
      i += 3;
      continue;
    }
    const two = code.slice(i, i + 2);
    if (["==", "!=", "<=", ">=", "&&", "||", "??", "=>"].includes(two)) {
      tokens.push({ kind: "punct", value: two, line });
      i += 2;
      continue;
    }
    tokens.push({ kind: "punct", value: ch, line });
    i++;
  }
  return tokens;
}

function findMatching(tokens: Tok[], start: number, open: string, close: string) {
  let depth = 0;
  for (let i = start; i < tokens.length; i++) {
    if (
      tokens[i].kind === "punct" &&
      (tokens[i].value === open || (open === "${" && tokens[i].value === "{"))
    )
      depth++;
    else if (tokens[i].kind === "punct" && tokens[i].value === close) {
      depth--;
      if (depth === 0) return i;
    }
  }
  return tokens.length - 1;
}

function splitTopLevelArgs(tokens: Tok[], start: number, end: number): [number, number][] {
  const ranges: [number, number][] = [];
  let depth = 0;
  let cur = start;
  for (let i = start; i < end; i++) {
    const t = tokens[i];
    if (t.kind === "punct") {
      if (t.value === "(" || t.value === "[" || t.value === "{" || t.value === "${") depth++;
      else if (t.value === ")" || t.value === "]" || t.value === "}") depth--;
      else if (t.value === "," && depth === 0) {
        ranges.push([cur, i]);
        cur = i + 1;
      }
    }
  }
  if (cur < end) ranges.push([cur, end]);
  return ranges;
}

function looksLikeEnglish(text: string): boolean {
  if (isAllowlisted(text)) return false;
  return /[A-Za-z]{2,}/.test(text);
}

export function scanSourceForHardcodedEnglish(
  filename: string,
  source: string,
): string[] {
  const loader = filename.endsWith(".tsx")
    ? "tsx"
    : filename.endsWith(".js")
      ? "js"
      : "ts";
  const js = transformSync(source, {
    loader,
    jsx: "transform",
    jsxFactory: "__JSX",
    jsxFragment: "__FRAG",
    target: "es2022",
  }).code;
  const tokens = tokenizeJs(js);
  const hits: string[] = [];
  const seen = new Set<string>();

  const report = (tok: Tok, text: string, context: string) => {
    if (!looksLikeEnglish(text)) return;
    const key = `${tok.line}:${text.trim()}`;
    if (seen.has(key)) return;
    seen.add(key);
    hits.push(
      `${filename}:${tok.line} [${context}] ${JSON.stringify(text.trim())}`,
    );
  };

  function inspectExpr(start: number, end: number, context: string, htmlMode = false) {
    let i = start;
    while (i < end) {
      const tok = tokens[i];
      // Nested __JSX(...) calls are scanned by the outer loop
      if (tok.kind === "id" && tok.value === "__JSX" && tokens[i + 1]?.value === "(") {
        i = findMatching(tokens, i + 1, "(", ")") + 1;
        continue;
      }
      // Skip non-UI function calls like t("..."), t2("..."), api("..."), statusLabel("...")
      if (tok.kind === "id" && isNonUiCall(tok.value) && tokens[i + 1]?.value === "(") {
        i = findMatching(tokens, i + 1, "(", ")") + 1;
        continue;
      }
      // Skip tour button(label, action, sub) action arg (2nd arg), while scanning 1st arg (label)
      if (tok.kind === "id" && tok.value === "button" && tokens[i + 1]?.value === "(") {
        const close = findMatching(tokens, i + 1, "(", ")");
        const args = splitTopLevelArgs(tokens, i + 2, close);
        if (args.length >= 1) inspectExpr(args[0][0], args[0][1], context);
        i = close + 1;
        continue;
      }
      // Skip array literals used purely as lookup/iteration keys: ["A","B"].includes(...) / .map(...) / .every(...)
      if (tok.kind === "punct" && tok.value === "[") {
        const close = findMatching(tokens, i, "[", "]");
        if (
          tokens[close + 1]?.value === "." &&
          ["includes", "map", "every", "some", "filter"].includes(
            tokens[close + 2]?.value ?? "",
          )
        ) {
          i = close + 1;
          continue;
        }
      }
      // In htmlMode, inspect complete template literals with tags stripped across ${...}
      if (htmlMode && tok.kind === "tpl") {
        let j = i;
        let combined = "";
        const exprRanges: [number, number][] = [];
        while (j < end) {
          if (tokens[j].kind === "tpl") {
            combined += tokens[j].value;
            j++;
          } else if (tokens[j].kind === "punct" && tokens[j].value === "${") {
            const close = findMatching(tokens, j, "${", "}");
            combined += " __EXPR__ ";
            exprRanges.push([j + 1, close]);
            j = close + 1;
          } else {
            break;
          }
        }
        const visible = combined
          .replace(/<[^>]*>/g, " ")
          .replace(/__EXPR__/g, " ")
          .replace(/&nbsp;|&amp;|&lt;|&gt;/g, " ")
          .replace(/\s+/g, " ")
          .trim();
        if (visible) report(tok, visible, context);
        for (const [eStart, eEnd] of exprRanges) {
          inspectExpr(eStart, eEnd, context, htmlMode);
        }
        i = j;
        continue;
      }
      // Skip object property access comparisons: x === "foo" or x !== "foo"
      const prev = i > start ? tokens[i - 1] : undefined;
      const next = i + 1 < end ? tokens[i + 1] : undefined;
      const isComparison =
        (prev?.kind === "punct" && ["===", "!==", "==", "!="].includes(prev.value)) ||
        (next?.kind === "punct" && ["===", "!==", "==", "!="].includes(next.value));
      // Skip property keys before ":" in object literals (e.g. { foo: bar })
      const isPropKey =
        next?.kind === "punct" &&
        next.value === ":" &&
        prev?.kind === "punct" &&
        (prev.value === "{" || prev.value === ",");
      // Skip bracket index access like obj["key"]
      const isBracketKey =
        prev?.kind === "punct" &&
        prev.value === "[" &&
        next?.kind === "punct" &&
        next.value === "]";
      if (
        (tok.kind === "str" || tok.kind === "tpl") &&
        !isComparison &&
        !isPropKey &&
        !isBracketKey
      ) {
        let text = tok.value;
        if (htmlMode) {
          text = text
            .replace(/<[^>]*>/g, " ")
            .replace(/&nbsp;|&amp;|&lt;|&gt;/g, " ")
            .replace(/\s+/g, " ");
        }
        report(tok, text, context);
      }
      i++;
    }
  }

  let i = 0;
  while (i < tokens.length) {
    const tok = tokens[i];
    // Skip dictionary declarations in web/tour.ts and live/client.js
    if (
      tok.kind === "id" &&
      ["tourEn", "tourZh", "DICT", "BACKEND_ZH"].includes(tok.value) &&
      tokens[i + 1]?.value === "=" &&
      tokens[i + 2]?.value === "{"
    ) {
      i = findMatching(tokens, i + 2, "{", "}") + 1;
      continue;
    }

    // 1. __JSX(tag, props, ...children)
    if (tok.kind === "id" && tok.value === "__JSX" && tokens[i + 1]?.value === "(") {
      const close = findMatching(tokens, i + 1, "(", ")");
      const args = splitTopLevelArgs(tokens, i + 2, close);
      // Check UI props in 2nd arg if it is an object literal
      if (args.length >= 2) {
        const [pStart, pEnd] = args[1];
        if (tokens[pStart]?.value === "{") {
          const propsClose = findMatching(tokens, pStart, "{", "}");
          const entries = splitTopLevelArgs(tokens, pStart + 1, propsClose);
          for (const [eStart, eEnd] of entries) {
            const keyTok = tokens[eStart];
            if (
              (keyTok.kind === "id" || keyTok.kind === "str") &&
              UI_ATTRS.has(keyTok.value) &&
              tokens[eStart + 1]?.value === ":"
            ) {
              inspectExpr(eStart + 2, eEnd, "attr:" + keyTok.value);
            }
          }
        }
      }
      // Check children (args 2+)
      for (let c = 2; c < args.length; c++) {
        const [cStart, cEnd] = args[c];
        inspectExpr(cStart, cEnd, "jsx-child");
      }
      i++;
      continue;
    }

    // 2. .textContent = ... / .innerHTML = ...
    if (
      tok.kind === "id" &&
      (tok.value === "textContent" || tok.value === "innerHTML") &&
      tokens[i - 1]?.value === "." &&
      tokens[i + 1]?.value === "="
    ) {
      let end = i + 2;
      let depth = 0;
      while (end < tokens.length) {
        const t = tokens[end];
        if (t.kind === "punct") {
          if (t.value === "(" || t.value === "[" || t.value === "{" || t.value === "${") depth++;
          else if (t.value === ")" || t.value === "]" || t.value === "}") {
            if (depth === 0) break;
            depth--;
          } else if (t.value === ";" && depth === 0) break;
        }
        end++;
      }
      inspectExpr(i + 2, end, tok.value, tok.value === "innerHTML");
      i = end;
      continue;
    }

    // 3. .setAttribute("aria-label"|"title"|"placeholder", ...)
    if (
      tok.kind === "id" &&
      tok.value === "setAttribute" &&
      tokens[i + 1]?.value === "("
    ) {
      const close = findMatching(tokens, i + 1, "(", ")");
      const args = splitTopLevelArgs(tokens, i + 2, close);
      if (
        args.length >= 2 &&
        tokens[args[0][0]]?.kind === "str" &&
        UI_ATTRS.has(tokens[args[0][0]].value)
      ) {
        inspectExpr(
          args[1][0],
          args[1][1],
          "setAttribute:" + tokens[args[0][0]].value,
        );
      }
      i++;
      continue;
    }

    // 4. prompt(...) / alert(...) / confirm(...) / setCustomValidity(...) / Error(...)
    if (
      tok.kind === "id" &&
      (tok.value === "prompt" ||
        tok.value === "alert" ||
        tok.value === "confirm" ||
        tok.value === "setCustomValidity" ||
        tok.value === "Error") &&
      tokens[i + 1]?.value === "("
    ) {
      const close = findMatching(tokens, i + 1, "(", ")");
      const args = splitTopLevelArgs(tokens, i + 2, close);
      if (args.length >= 1) inspectExpr(args[0][0], args[0][1], tok.value);
      i++;
      continue;
    }

    i++;
  }

  // 5. Fallback scan: flag any remaining string/template literal with 2+ English words
  //    outside dictionaries, NON_UI_CALLS arguments, imports, CSS/SVG attrs, HTML markup, or INTERNAL_KEYS.
  const NON_UI_PROPS = new Set([
    "className",
    "class",
    "preserveAspectRatio",
    "rel",
    "type",
    "accept",
    "autoComplete",
    "inputMode",
    "role",
  ]);
  const checkFallbackRange = (start: number, end: number) => {
    let k = start;
    while (k < end) {
      const tok = tokens[k];
      // Skip dictionary declarations in web/tour.ts and live/client.js
      if (
        tok.kind === "id" &&
        ["tourEn", "tourZh", "DICT", "BACKEND_ZH"].includes(tok.value) &&
        tokens[k + 1]?.value === "=" &&
        tokens[k + 2]?.value === "{"
      ) {
        k = findMatching(tokens, k + 2, "{", "}") + 1;
        continue;
      }
      // Skip NON_UI_CALLS argument lists
      if (tok.kind === "id" && isNonUiCall(tok.value) && tokens[k + 1]?.value === "(") {
        k = findMatching(tokens, k + 1, "(", ")") + 1;
        continue;
      }
      // Skip console.* calls
      if (
        tok.kind === "id" &&
        tok.value === "console" &&
        tokens[k + 1]?.value === "." &&
        tokens[k + 3]?.value === "("
      ) {
        k = findMatching(tokens, k + 3, "(", ")") + 1;
        continue;
      }
      // Skip tour button() 2nd arg (internal action id), still scanning 1st arg
      if (tok.kind === "id" && tok.value === "button" && tokens[k + 1]?.value === "(") {
        const close = findMatching(tokens, k + 1, "(", ")");
        const args = splitTopLevelArgs(tokens, k + 2, close);
        if (args.length >= 1) inspectExpr(args[0][0], args[0][1], "fallback-button");
        k = close + 1;
        continue;
      }
      // Skip CSS/SVG/non-UI attribute prop values (including ternary expressions)
      if (
        tok.kind === "id" &&
        NON_UI_PROPS.has(tok.value) &&
        (tokens[k + 1]?.value === ":" || tokens[k + 1]?.value === "=")
      ) {
        let m = k + 2;
        let depth = 0;
        while (m < end) {
          const t = tokens[m];
          if (t.kind === "punct") {
            if (t.value === "(" || t.value === "[" || t.value === "{" || t.value === "${") depth++;
            else if (t.value === ")" || t.value === "]" || t.value === "}") {
              if (depth === 0) break;
              depth--;
            } else if ((t.value === "," || t.value === ";") && depth === 0) break;
          }
          m++;
        }
        k = m;
        continue;
      }
      // Template literal: combine static segments across ${...} before stripping HTML tags, then scan inner expressions
      if (tok.kind === "tpl") {
        let j = k;
        let combined = "";
        const exprRanges: [number, number][] = [];
        while (j < end) {
          if (tokens[j].kind === "tpl") {
            combined += tokens[j].value;
            j++;
          } else if (tokens[j].kind === "punct" && tokens[j].value === "${") {
            const close = findMatching(tokens, j, "${", "}");
            combined += " __EXPR__ ";
            exprRanges.push([j + 1, close]);
            j = close + 1;
          } else {
            break;
          }
        }
        const stripped = combined
          .replace(/<[^>]*>/g, " ")
          .replace(/__EXPR__/g, " ")
          .replace(/&nbsp;|&amp;|&lt;|&gt;/g, " ")
          .replace(/\s+/g, " ")
          .trim();
        if (
          TWO_ENGLISH_WORDS.test(stripped) &&
          !(stripped in INTERNAL_KEYS) &&
          !isAllowlisted(stripped)
        ) {
          report(tok, stripped, "fallback-literal");
        }
        for (const [eStart, eEnd] of exprRanges) {
          checkFallbackRange(eStart, eEnd);
        }
        k = j;
        continue;
      }
      if (tok.kind === "str") {
        const prev = k > start ? tokens[k - 1] : undefined;
        const next = k + 1 < end ? tokens[k + 1] : undefined;
        const isImport = prev?.kind === "id" && prev.value === "from";
        const isPropKey =
          next?.kind === "punct" &&
          next.value === ":" &&
          prev?.kind === "punct" &&
          (prev.value === "{" || prev.value === ",");
        const stripped = tok.value
          .replace(/<[^>]*>/g, " ")
          .replace(/&nbsp;|&amp;|&lt;|&gt;/g, " ")
          .replace(/\s+/g, " ")
          .trim();
        if (
          !isImport &&
          !isPropKey &&
          TWO_ENGLISH_WORDS.test(stripped) &&
          !(stripped in INTERNAL_KEYS) &&
          !isAllowlisted(stripped)
        ) {
          report(tok, stripped, "fallback-literal");
        }
      }
      k++;
    }
  };
  checkFallbackRange(0, tokens.length);
  return hits;
}

test("web/ and live/ contain no hardcoded user-facing English outside dictionaries", () => {
  const skip = new Set(["i18n.ts", "csv.ts", "disk-runtime.ts", "style.d.ts"]);
  const files = [
    ...readdirSync("web")
      .filter((n) => (n.endsWith(".tsx") || n.endsWith(".ts")) && !skip.has(n))
      .sort()
      .map((n) => "web/" + n),
    "live/client.js",
  ];
  const violations: string[] = [];
  for (const file of files) {
    violations.push(
      ...scanSourceForHardcodedEnglish(file, readFileSync(file, "utf8")),
    );
  }
  assert.deepEqual(
    violations,
    [],
    "Hardcoded English found:\n" + violations.join("\n"),
  );

  // Negative self-check: ensure scanner catches unlocalized JSX text, attrs, placeholders,
  // DOM strings, variables, alert/confirm, setState, returns, object props, arrays, and thrown Errors.
  const sample = `
    export function Bad() {
      const label = "Copy the link";
      const steps = ["First step", "Second step"];
      el.textContent = "Hardcoded notice";
      el.innerHTML = \`<p>\${ok ? "<span>Leak inside template</span>" : ""}</p>\`;
      alert("Session expired");
      confirm("Leave this page?");
      setMessage("Saved to device");
      toast({ message: "Link copied" });
      if (!ok) throw Error("Could not connect");
      if (empty) return "No events yet";
      return <div aria-label="Close panel"><input placeholder="Enter alias" /><b>{label}</b>{steps.map(s => <li>{s}</li>)}Hello world</div>;
    }
  `;
  const caught = scanSourceForHardcodedEnglish("sample.tsx", sample);
  for (const expected of [
    "Copy the link",
    "First step",
    "Second step",
    "Hardcoded notice",
    "Leak inside template",
    "Session expired",
    "Leave this page?",
    "Saved to device",
    "Link copied",
    "Could not connect",
    "No events yet",
    "Close panel",
    "Enter alias",
    "Hello world",
  ]) {
    assert.ok(
      caught.some((hit) => hit.includes(expected)),
      `Scanner missed probe: ${expected}\nGot:\n${caught.join("\n")}`,
    );
  }
});

test("language resolver enforces URL > localStorage > navigator > en and normalizes tags", () => {
  assert.equal(normalizeLang("zh"), "zh");
  assert.equal(normalizeLang("zh-CN"), "zh");
  assert.equal(normalizeLang("zh-Hans-SG"), "zh");
  assert.equal(normalizeLang("EN-us"), "en");
  assert.equal(normalizeLang("fr-FR"), null);

  // URL wins over storage and navigator
  assert.equal(
    resolveLang({
      search: "?lang=zh",
      storage: "en",
      languages: ["en-US"],
    }),
    "zh",
  );
  assert.equal(
    resolveLang({
      search: "?lang=en",
      storage: "zh",
      languages: ["zh-CN"],
    }),
    "en",
  );
  // Invalid URL param falls back to storage
  assert.equal(
    resolveLang({
      search: "?lang=de",
      storage: "zh",
      languages: ["en-US"],
    }),
    "zh",
  );
  // localStorage wins over navigator
  assert.equal(
    resolveLang({
      search: "",
      storage: "en",
      languages: ["zh-CN", "zh"],
    }),
    "en",
  );
  assert.equal(
    resolveLang({
      search: "",
      storage: "zh",
      languages: ["en-US"],
    }),
    "zh",
  );
  // First visit: navigator.languages / navigator.language
  assert.equal(
    resolveLang({ search: "", storage: null, languages: ["zh-CN", "en-US"] }),
    "zh",
  );
  assert.equal(
    resolveLang({ search: "", storage: null, languages: ["zh-TW"] }),
    "zh",
  );
  assert.equal(
    resolveLang({ search: "", storage: null, languages: ["en-US", "zh-CN"] }),
    "en",
  );
  assert.equal(
    resolveLang({ search: "", storage: null, languages: ["ja-JP"] }),
    "en",
  );
  assert.equal(
    resolveLang({ search: "", storage: null, languages: [], language: "zh-CN" }),
    "zh",
  );
  assert.equal(
    resolveLang({ search: "", storage: null, languages: [], language: "en-GB" }),
    "en",
  );
  assert.equal(resolveLang({ search: "", storage: null, languages: [] }), "en");
});

test("translation helper and backend error mapping cover 429, API errors and unknown fallback", () => {
  assert.equal(t("nav.verifyLedger", undefined, "en"), "Verify a ledger");
  assert.equal(t("nav.verifyLedger", undefined, "zh"), "验证账本");
  assert.equal(
    t("quorum.progressText", { seats: 2, quorum: 3 }, "zh"),
    "已确认 2 人 · 需 3 人",
  );
  // Known backend / 429 messages map in zh and stay verbatim in en
  for (const msg of [
    "Too many requests. Wait a minute.",
    "Three runs per hour per network. Try again later.",
    "Six runs per network in 24 hours. Try again later.",
    "Daily limit reached. Try after midnight UTC.",
    "Demo rate limit reached. Try again next minute.",
    "Enter a positive whole CKB deposit.",
    "Use a signed SHA-256 tUSD invoice.",
    "Fiber rejected send_payment",
    "Chain extended (seq 1 → 3)",
    "Generated 2026-12-15T00:00:00.000Z · Event open",
  ]) {
    assert.equal(translateBackendMessage(msg, "en"), msg);
    const localized = translateBackendMessage(msg, "zh");
    assert.notEqual(localized, msg, "Expected Chinese translation for: " + msg);
  }
  // Unknown backend messages fall back to original text unchanged
  const unknown = "Some future backend diagnostic 999";
  assert.equal(translateBackendMessage(unknown, "en"), unknown);
  assert.equal(translateBackendMessage(unknown, "zh"), unknown);
});

test("live panel builds per-network quota text from health limits and maps fixed + dynamic 429s", () => {
  const { dict } = loadLiveDictionaries();
  assert.doesNotMatch(dict.en.ready + dict.en.readyPerNetwork, /\b[36]\b/);
  assert.doesNotMatch(dict.zh.ready + dict.zh.readyPerNetwork, /[36]/);

  const source = readFileSync("live/client.js", "utf8");
  const helperEnd = source.indexOf("  const entry = document.createElement");
  assert.ok(helperEnd > 0);
  const harness = (lang: "en" | "zh") => {
    const snippet =
      source
        .slice(source.indexOf("  const DICT ="), helperEnd)
        .replace("let lang = resolveLang();", `let lang = "${lang}";`) +
      "\nreturn { formatHealthReady, tBackend };";
    return vm.runInNewContext(`(() => {\n${snippet}\n})()`) as {
      formatHealthReady: (h: any) => string;
      tBackend: (msg: string) => string;
    };
  };
  const liveEn = harness("en");
  const liveZh = harness("zh");

  // 120 / 200 (ratelimit-env / production VPS values)
  const h120 = {
    today: { runs: 4 },
    limits: { perDay: 200, perHour: 120, perClientDay: 200 },
  };
  assert.equal(
    liveEn.formatHealthReady(h120),
    "Ready · 4 of 200 daily runs used. Per network, up to 120 per hour and 200 in 24 hours.",
  );
  assert.equal(
    liveZh.formatHealthReady(h120),
    "已就绪 · 今日已用 4 / 200 次。同一 IP 网段每小时最多 120 次，24 小时最多 200 次。",
  );

  // 3 / 6 preserves today's English wording
  const h36 = {
    today: { runs: 4 },
    limits: { perDay: 200, perHour: 3, perClientDay: 6 },
  };
  assert.equal(
    liveEn.formatHealthReady(h36),
    "Ready · 4 of 200 daily runs used. Per network, up to 3 per hour and 6 in 24 hours.",
  );
  assert.equal(
    liveZh.formatHealthReady(h36),
    "已就绪 · 今日已用 4 / 200 次。同一 IP 网段每小时最多 3 次，24 小时最多 6 次。",
  );

  // Singular n = 1
  const h11 = {
    today: { runs: 0 },
    limits: { perDay: 200, perHour: 1, perClientDay: 1 },
  };
  assert.equal(
    liveEn.formatHealthReady(h11),
    "Ready · 0 of 200 daily runs used. Per network, up to 1 run per hour and 1 run in 24 hours.",
  );
  assert.equal(
    liveZh.formatHealthReady(h11),
    "已就绪 · 今日已用 0 / 200 次。同一 IP 网段每小时最多 1 次，24 小时最多 1 次。",
  );

  // Missing or invalid perHour / perClientDay omits the per-network sentence entirely
  for (const badLimits of [
    { perDay: 200 },
    { perDay: 200, perHour: 120 },
    { perDay: 200, perClientDay: 200 },
    { perDay: 200, perHour: 0, perClientDay: 6 },
    { perDay: 200, perHour: -3, perClientDay: 6 },
    { perDay: 200, perHour: 1.5, perClientDay: 6 },
    { perDay: 200, perHour: "120", perClientDay: 200 },
    { perDay: 200, perHour: NaN, perClientDay: 200 },
    { perDay: 200, perHour: 120, perClientDay: null },
  ]) {
    const h = { today: { runs: 4 }, limits: badLimits };
    assert.equal(liveEn.formatHealthReady(h), "Ready · 4 of 200 daily runs used.");
    assert.equal(liveZh.formatHealthReady(h), "已就绪 · 今日已用 4 / 200 次。");
  }
  assert.equal(liveEn.formatHealthReady({}), "Ready.");
  assert.equal(liveZh.formatHealthReady({}), "已就绪。");

  // Both fixed and dynamic 429 refusal messages (plural + n=1 singular) in live/client.js & web/i18n.ts
  const cases: [string, string, string][] = [
    [
      "Three runs per hour per network. Try again later.",
      "Three runs per hour per network. Try again later.",
      "你所在的 IP 网段每小时最多运行 3 次，请稍后再试。",
    ],
    [
      "Six runs per network in 24 hours. Try again later.",
      "Six runs per network in 24 hours. Try again later.",
      "你所在的 IP 网段 24 小时内最多运行 6 次，请稍后再试。",
    ],
    [
      "120 runs per hour per network. Try again later.",
      "120 runs per hour per network. Try again later.",
      "你所在的 IP 网段每小时最多运行 120 次，请稍后再试。",
    ],
    [
      "200 runs per network in 24 hours. Try again later.",
      "200 runs per network in 24 hours. Try again later.",
      "你所在的 IP 网段 24 小时内最多运行 200 次，请稍后再试。",
    ],
    [
      "1 run per hour per network. Try again later.",
      "1 run per hour per network. Try again later.",
      "你所在的 IP 网段每小时最多运行 1 次，请稍后再试。",
    ],
    [
      "1 run per network in 24 hours. Try again later.",
      "1 run per network in 24 hours. Try again later.",
      "你所在的 IP 网段 24 小时内最多运行 1 次，请稍后再试。",
    ],
    [
      "Unknown future refusal 429.",
      "Unknown future refusal 429.",
      "Unknown future refusal 429.",
    ],
  ];
  for (const [raw, expectedEn, expectedZh] of cases) {
    assert.equal(liveEn.tBackend(raw), expectedEn);
    assert.equal(liveZh.tBackend(raw), expectedZh);
    assert.equal(translateBackendMessage(raw, "en"), expectedEn);
    assert.equal(translateBackendMessage(raw, "zh"), expectedZh);
  }
});

test("setLang updates html lang, document title, third-party notice, storage and dispatches event", async () => {
  const { setLang, getLang, LANG_EVENT, STORAGE_KEY } = await import(
    "../web/i18n.ts"
  );
  const store = new Map<string, string>();
  const notice = { textContent: "Third-party notices" };
  const docStub = {
    documentElement: {
      lang: "en",
      hasAttribute: (name: string) => name === "data-simulated",
    },
    title: "",
    querySelector: (sel: string) =>
      sel === "body > details > summary" ? notice : null,
  };
  const events: string[] = [];
  const replaced: string[] = [];
  const winStub = {
    dispatchEvent: (ev: CustomEvent) => {
      if (ev.type === LANG_EVENT) events.push(String(ev.detail));
      return true;
    },
  };
  const lsStub = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
  };
  const locStub = { href: "https://example.invalid/?lang=en#verify", search: "?lang=en" };
  const histStub = {
    state: null,
    replaceState: (_state: unknown, _title: string, nextUrl: string) => {
      replaced.push(nextUrl);
      locStub.href = "https://example.invalid" + nextUrl;
      locStub.search = new URL(locStub.href).search;
    },
  };
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevLs = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const prevLoc = Object.getOwnPropertyDescriptor(globalThis, "location");
  const prevHist = Object.getOwnPropertyDescriptor(globalThis, "history");
  try {
    Object.defineProperty(globalThis, "document", {
      value: docStub,
      configurable: true,
    });
    Object.defineProperty(globalThis, "window", {
      value: winStub,
      configurable: true,
    });
    Object.defineProperty(globalThis, "localStorage", {
      value: lsStub,
      configurable: true,
    });
    Object.defineProperty(globalThis, "location", {
      value: locStub,
      configurable: true,
    });
    Object.defineProperty(globalThis, "history", {
      value: histStub,
      configurable: true,
    });
    setLang("zh");
    assert.equal(getLang(), "zh");
    assert.equal(docStub.documentElement.lang, "zh-CN");
    assert.equal(docStub.title, "ShowUp · 模拟 Fiber");
    assert.equal(notice.textContent, "第三方开源声明");
    assert.equal(store.get(STORAGE_KEY), "zh");
    assert.deepEqual(replaced, ["/?lang=zh#verify"]);
    setLang("en");
    assert.equal(getLang(), "en");
    assert.equal(docStub.documentElement.lang, "en");
    assert.equal(docStub.title, "ShowUp · Simulated Fiber");
    assert.equal(notice.textContent, "Third-party notices");
    assert.equal(store.get(STORAGE_KEY), "en");
    assert.deepEqual(replaced, ["/?lang=zh#verify", "/?lang=en#verify"]);
    assert.deepEqual(events, ["zh", "en"]);

    // When ?lang= is absent, setLang leaves the URL untouched
    locStub.href = "https://example.invalid/#verify";
    locStub.search = "";
    setLang("zh");
    assert.deepEqual(replaced, ["/?lang=zh#verify", "/?lang=en#verify"]);

    // When window.localStorage getter throws SecurityError, resolveLang and setLang must not throw
    Object.defineProperty(globalThis, "localStorage", {
      get() {
        throw new Error("Access is denied");
      },
      configurable: true,
    });
    assert.equal(resolveLang({ search: "", languages: ["en-US"] }), "en");
    assert.doesNotThrow(() => setLang("en"));
  } finally {
    if (prevDoc === undefined) delete (globalThis as any).document;
    else
      Object.defineProperty(globalThis, "document", {
        value: prevDoc,
        configurable: true,
      });
    if (prevWin === undefined) delete (globalThis as any).window;
    else
      Object.defineProperty(globalThis, "window", {
        value: prevWin,
        configurable: true,
      });
    if (prevLs === undefined) delete (globalThis as any).localStorage;
    else Object.defineProperty(globalThis, "localStorage", prevLs);
    if (prevLoc === undefined) delete (globalThis as any).location;
    else Object.defineProperty(globalThis, "location", prevLoc);
    if (prevHist === undefined) delete (globalThis as any).history;
    else Object.defineProperty(globalThis, "history", prevHist);
  }
});
