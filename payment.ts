// fnn reserves four hours for privacy padding and another four for Bottle.
// On legacy rows with no recorded delta use the minimum, failing closed on longer routes.
export function expiryLimit(
  delta: number | null,
  wallet: "alice" | "bob" = "alice",
) {
  return (delta ?? 160 * 60000) + (wallet === "alice" ? 4 : 8) * 3600000;
}

export function paymentCommand(
  invoice: string,
  delta: number | null,
  route: "direct" | "routed" = "direct",
  asset: "CKB" | "tUSD" = "CKB",
) {
  return (
    "fnn-cli payment send_payment --invoice " +
    invoice +
    " --tlc-expiry-limit " +
    expiryLimit(delta, route === "direct" ? "alice" : "bob") +
    " --max-fee-amount " +
    (asset === "tUSD" ? 10000 : 1000000)
  );
}
