import type { EventData } from "../engine.ts";

function utc(ms: number) {
  return new Date(ms)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d+Z$/, "Z");
}
function escapeText(value: string) {
  return value.replace(/([\\,;])/g, "\\$1").replace(/\r\n?|\n/g, "\\n");
}
// RFC 5545 folds at 75 octets, never in the middle of a UTF-8 character.
function fold(line: string) {
  const encoder = new TextEncoder();
  let length = 0,
    result = "";
  for (const char of line) {
    const size = encoder.encode(char).length;
    if (length + size > 75) {
      result += "\r\n ";
      length = 1;
    }
    result += char;
    length += size;
  }
  return result;
}
export function calendar(e: EventData, now = Date.now()) {
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//ShowUp//Event//EN",
    "BEGIN:VEVENT",
    "UID:showup-" + e.id,
    "DTSTAMP:" + utc(now),
    "DTSTART:" + utc(e.start),
    "DTEND:" + utc(e.end),
    "SUMMARY:" + escapeText(e.title),
    "LOCATION:" + escapeText(e.venue),
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    "TRIGGER;VALUE=DATE-TIME:" + utc(e.start - e.window * 3600000),
    "DESCRIPTION:ShowUp confirmation opens. Use your private ticket to lock a seat.",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ]
    .map(fold)
    .join("\r\n");
}
