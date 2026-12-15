import { units } from "../assets.ts";
import type { Engine } from "../engine.ts";

function cell(text: string) {
  // Quoting alone does not prevent spreadsheet formula execution.
  const safe = /^[\s\p{Cc}\p{Cf}]*[=+@\-＝＋＠－]|^[\t\r\n]/u.test(text)
    ? "'" + text
    : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}
const stamp = (t: number | null) =>
  t === null ? "" : new Date(t).toISOString();

export function releaseReason(
  g: ReturnType<Engine["roster"]>["guests"][number],
) {
  if (g.status !== "Refunded") return "";
  return g.checked !== null
    ? "Door"
    : g.withdrawn
      ? "Withdrawal"
      : g.quorum_release
        ? "Quorum"
        : "Other";
}

export function rosterCsv(
  guests: ReturnType<Engine["roster"]>["guests"],
  event?: Pick<ReturnType<Engine["event"]>, "asset" | "deposit">,
  simulated = true,
) {
  return (
    [
      [
        "Alias",
        "Status",
        "Locked UTC",
        "Checked in UTC",
        "Finished UTC",
        "Withdrawal",
        "Release reason",
        ...(event ? ["Asset", "Deposit per seat", "Deposit base units"] : []),
      ],
      ...guests.map((g) => [
        g.name,
        g.status,
        stamp(g.locked),
        stamp(g.checked),
        stamp(g.finished),
        g.withdrawn ? "Yes" : "No",
        releaseReason(g),
        ...(event
          ? [
              event.asset === "tUSD"
                ? simulated
                  ? "tUSD (simulated)"
                  : "tUSD (testnet)"
                : "CKB",
              String(event.deposit),
              String(units(event.deposit, event.asset)),
            ]
          : []),
      ]),
    ]
      .map((row) => row.map(cell).join(","))
      .join("\r\n") + "\r\n"
  );
}
