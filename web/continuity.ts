import type { Snapshot } from "../ledger.ts";
import {
  ContinuityError,
  HistoryGap,
  verifyExtension,
} from "../verify-ledger.ts";

// Call after checking the candidate's signature, signer and event. Never
// overwrite a saved checkpoint on a failed comparison or a legacy download.
export async function rememberHead(
  snapshot: Snapshot,
  load: (seq: number) => Promise<Snapshot>,
) {
  const key = "showup:head:" + snapshot.payload.event;
  async function compare() {
    let saved: string | null;
    try {
      saved = localStorage.getItem(key);
    } catch {
      return "Storage unavailable · continuity unchecked";
    }
    const head = snapshot.payload;
    let message = "Legacy snapshot · no chain";
    if (saved !== null) {
      try {
        message = await verifyExtension(JSON.parse(saved), snapshot, load);
      } catch (error) {
        if (error instanceof HistoryGap)
          return (
            "Continuity unchecked · " + error.message + " Saved head unchanged."
          );
        if (error instanceof ContinuityError) throw error;
        throw new ContinuityError(
          "Saved head or intermediate history could not be verified.",
        );
      }
    } else if (head.version === 3 || head.version === 4)
      message = "First verified head · seq " + head.seq;
    if (head.version === 3 || head.version === 4) {
      try {
        localStorage.setItem(key, JSON.stringify(snapshot));
      } catch {
        return message + " · Head could not be saved";
      }
    }
    return message;
  }
  // Serialize verification across tabs on browsers with Web Locks.
  return navigator.locks ? navigator.locks.request(key, compare) : compare();
}
