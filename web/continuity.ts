import type { Snapshot } from "../ledger.ts";
import {
  ContinuityError,
  HistoryGap,
  verifyExtension,
} from "../verify-ledger.ts";
import { t, translateBackendMessage, type Lang } from "./i18n.ts";

export type ContinuityInfo =
  | { kind: "storageUnavailable"; warn: true }
  | { kind: "legacy"; warn: false }
  | { kind: "unchecked"; detail: string; warn: true }
  | { kind: "first"; seq: number; saveFailed?: boolean; warn: boolean }
  | { kind: "verified"; raw: string; saveFailed?: boolean; warn: boolean };

export function formatContinuity(info: ContinuityInfo, lang: Lang): string {
  if (info.kind === "storageUnavailable")
    return t("continuity.storageUnavailable", undefined, lang);
  if (info.kind === "legacy")
    return t("continuity.legacySnapshot", undefined, lang);
  if (info.kind === "unchecked")
    return t(
      "continuity.unchecked",
      { detail: translateBackendMessage(info.detail, lang) },
      lang,
    );
  const base =
    info.kind === "first"
      ? t("continuity.firstHead", { seq: info.seq }, lang)
      : translateBackendMessage(info.raw, lang);
  return info.saveFailed
    ? t("continuity.headNotSaved", { message: base }, lang)
    : base;
}

// Call after checking the candidate's signature, signer and event. Never
// overwrite a saved checkpoint on a failed comparison or a legacy download.
export async function rememberHead(
  snapshot: Snapshot,
  load: (seq: number) => Promise<Snapshot>,
): Promise<ContinuityInfo> {
  const key = "showup:head:" + snapshot.payload.event;
  async function compare(): Promise<ContinuityInfo> {
    let saved: string | null;
    try {
      saved = localStorage.getItem(key);
    } catch {
      return { kind: "storageUnavailable", warn: true };
    }
    const head = snapshot.payload;
    let info: ContinuityInfo = { kind: "legacy", warn: false };
    if (saved !== null) {
      try {
        const raw = await verifyExtension(JSON.parse(saved), snapshot, load);
        info = { kind: "verified", raw, warn: false };
      } catch (error) {
        if (error instanceof HistoryGap)
          return { kind: "unchecked", detail: error.message, warn: true };
        if (error instanceof ContinuityError) throw error;
        throw new ContinuityError(t("continuity.unverifiedHistory", undefined, "en"));
      }
    } else if (head.version === 3 || head.version === 4) {
      info = { kind: "first", seq: head.seq, warn: false };
    }
    if (head.version === 3 || head.version === 4) {
      try {
        localStorage.setItem(key, JSON.stringify(snapshot));
      } catch {
        if (info.kind === "first" || info.kind === "verified") {
          return { ...info, saveFailed: true, warn: true };
        }
      }
    }
    return info;
  }
  // Serialize verification across tabs on browsers with Web Locks.
  return navigator.locks ? navigator.locks.request(key, compare) : compare();
}
