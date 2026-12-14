import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pieces, subtitles, srt, wrap } from "./pitch-voice.ts";
import { seconds } from "./pitch-driver.ts";

const script = JSON.parse(readFileSync("docs/narration.json", "utf8"));

test("narration segments stay inside the 2:40 timeline in order", () => {
  let last = 0;
  for (const seg of script.segments) {
    assert.ok(seg.start >= last && seg.end > seg.start);
    for (const line of seg.lines)
      if (line.at !== undefined)
        assert.ok(line.at >= seg.start && line.at < seg.end);
    last = seg.end;
  }
  assert.ok(last <= seconds && seconds <= 180);
});

test("a clip splits at the pause nearest each line's share of speech", () => {
  const lines = [{ text: "One two three." }, { text: "Four five six." }];
  const gaps = [
    { start: 0, end: 0.2 },
    { start: 1.1, end: 1.3 },
    { start: 2.0, end: 2.4 },
    { start: 3.8, end: 4 },
  ];
  const [a, b] = pieces(lines, gaps, 4);
  assert.equal(a.from, 0);
  assert.equal(a.to, 2.2);
  assert.deepEqual(a.speech, [0.2, 2.0]);
  assert.deepEqual(b.speech, [2.4, 3.8]);
});

test("subtitles fit two lines in the reserved band and match the SRT", () => {
  const cues = script.segments.flatMap(
    (s: { start: number; lines: { text: string }[] }) =>
      s.lines.map((l, i) => ({
        start: s.start + i,
        end: s.start + i + 0.9,
        text: l.text,
      })),
  );
  const track = subtitles(cues);
  for (const c of cues) {
    const lines = wrap(c.text);
    assert.ok(lines.length <= 2 && lines.every((l) => l.length <= 88));
    assert.ok(track.includes(lines.join("\\N")));
  }
  assert.equal(track.match(/\\pos\(74,973\)/g)?.length, cues.length);
  assert.equal(srt(cues).match(/ --> /g)?.length, cues.length);
});
