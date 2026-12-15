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
// Public testnet xUDT. The args include the issuer lock hash and zero flags.
export const testnetTusdScript = Object.freeze({
  code_hash:
    "0x25c29dc317811a6f6f3985a7a9ebc4838bd388d19d0feeecf0bcd60f6c0975bb",
  hash_type: "type",
  args: "0x5cd22409f3aaca969eec8ddcc5c6e4f4e21d5d253c878bb6aef677241467eec000000000",
});
export const script = (asset: Asset, live = false) =>
  asset === "tUSD" ? (live ? testnetTusdScript : tusdScript) : null;
export function matches(asset: Asset, value: unknown, live = false) {
  const expected = script(asset, live);
  if (!expected) return value == null;
  return (
    !!value &&
    typeof value === "object" &&
    Object.keys(value).length === 3 &&
    Object.entries(expected).every(
      ([key, v]) =>
        Object.hasOwn(value, key) &&
        (value as Record<string, unknown>)[key] === v,
    )
  );
}

// fnn 0.10.1 encodes this fixed Script as a Molecule table in invoice attrs.
// 89 bytes, offsets 16/48/49, hash_type Type (01), 36 bytes of args.
const packed =
  "0x59000000100000003000000031000000" +
  testnetTusdScript.code_hash.slice(2) +
  "0124000000" +
  testnetTusdScript.args.slice(2);
export function invoiceAsset(asset: Asset, invoice: any, live: boolean) {
  const attrs = invoice?.data?.attrs;
  if (
    !Array.isArray(attrs) ||
    "udt_script" in invoice ||
    !attrs.every((a) => a && typeof a === "object" && !("udt_type_script" in a))
  )
    return false;
  const scripts = attrs.filter((a) => "udt_script" in a);
  if (live && asset === "tUSD")
    return (
      !("udt_type_script" in invoice) &&
      scripts.length === 1 &&
      scripts[0].udt_script === packed
    );
  return !scripts.length && matches(asset, invoice.udt_type_script);
}

// get_payment omits the asset on fnn 0.10.1. Only use this with an
// independently checked invoice and an exact payment_hash match.
export function paymentAsset(asset: Asset, session: any, live: boolean) {
  return (
    !!session &&
    !("udt_script" in session) &&
    ((live && !("udt_type_script" in session)) ||
      matches(asset, session.udt_type_script, live))
  );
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
