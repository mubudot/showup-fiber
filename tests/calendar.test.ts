import assert from "node:assert/strict";
import { test } from "node:test";
import { calendar } from "../web/calendar.ts";

test("calendar folds Unicode, escapes injected lines and alarms at confirmation in UTC", () => {
  const start = Date.UTC(2027, 0, 2, 20);
  const ics = calendar(
    {
      id: "event",
      time_zone: null,
      asset: "CKB",
      asset_decimals: 8,
      udt_script: null,
      start,
      end: start + 3600000,
      window: 24,
      venue: "Studio, 3; lobby\r\nBEGIN:VEVENT",
      title: "夜".repeat(80),
      capacity: 2,
      deposit: 1,
      fund: "Fund",
      closed: null,
      auto_close: null,
      quorum: 0,
      quorum_count: null,
    },
    start,
  );
  assert.ok(ics.startsWith("BEGIN:VCALENDAR\r\n"));
  assert.ok(ics.endsWith("END:VCALENDAR\r\n"));
  for (const line of ics.split("\r\n"))
    assert.ok(Buffer.byteLength(line) <= 75);
  assert.ok(ics.replaceAll("\r\n ", "").includes("夜".repeat(80)));
  assert.ok(ics.includes("LOCATION:Studio\\, 3\\; lobby\\nBEGIN:VEVENT"));
  assert.ok(ics.includes("DTSTART:20270102T200000Z\r\nDTEND:20270102T210000Z"));
  assert.ok(ics.includes("BEGIN:VALARM"));
  assert.ok(ics.includes("TRIGGER;VALUE=DATE-TIME:20270101T200000Z"));
});
