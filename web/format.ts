import { formatUnits, type Asset } from "../assets.ts";
export function formatAsset(amount: bigint | number, asset: Asset) {
  return formatUnits(amount, asset) + " " + asset;
}
export function countdown(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}

export function quorumTime(ms: number) {
  return ms <= 0 ? "Deciding quorum…" : "Quorum check in " + countdown(ms);
}

// Keep all eight shannon digits without rounding through floating-point CKB.
export function formatCKB(shannons: number) {
  const digits = String(shannons).padStart(9, "0");
  const fraction = digits.slice(-8).replace(/0+$/, "");
  return digits.slice(0, -8) + (fraction ? "." + fraction : "");
}
