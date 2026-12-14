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

export function rosterCsv(guests: ReturnType<Engine["roster"]>["guests"]) {
  return (
    [
      [
        "Alias",
        "Status",
        "Locked UTC",
        "Checked in UTC",
        "Finished UTC",
        "Withdrawal",
      ],
      ...guests.map((g) => [
        g.name,
        g.status,
        stamp(g.locked),
        stamp(g.checked),
        stamp(g.finished),
        g.withdrawn ? "Yes" : "No",
      ]),
    ]
      .map((row) => row.map(cell).join(","))
      .join("\r\n") + "\r\n"
  );
}
