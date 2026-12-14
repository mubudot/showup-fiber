// The fake type script is a discriminator for the in-memory simulator only.
// No address, token issuer or live Fiber UDT is associated with it.
export const tusdScript = Object.freeze({
  code_hash: "0x" + "00".repeat(32),
  hash_type: "type",
  args: "0x74555344",
});
export const assets = ["CKB", "tUSD"] as const;
export type Asset = (typeof assets)[number];
export const decimals = (asset: Asset) => (asset === "tUSD" ? 6 : 8);
export const scale = (asset: Asset) => 10 ** decimals(asset);
export const script = (asset: Asset) => (asset === "tUSD" ? tusdScript : null);
export function matches(asset: Asset, value: unknown) {
  return asset === "CKB"
    ? value == null
    : JSON.stringify(value) === JSON.stringify(tusdScript);
}
export function units(whole: number, asset: Asset) {
  return BigInt(whole) * BigInt(scale(asset));
}
export function formatUnits(amount: bigint | number, asset: Asset) {
  const n = BigInt(amount);
  const digits = (n < 0n ? -n : n)
    .toString()
    .padStart(decimals(asset) + 1, "0");
  const fraction = digits.slice(-decimals(asset)).replace(/0+$/, "");
  return (
    (n < 0n ? "-" : "") +
    digits.slice(0, -decimals(asset)) +
    (fraction ? "." + fraction : "")
  );
}
