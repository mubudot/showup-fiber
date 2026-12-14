import { test } from "node:test";
import assert from "node:assert/strict";
import { curve, seconds, fps, type Trace } from "./pitch-driver.ts";
import { camera, captions, pointer } from "./pitch-render.ts";
import { shots, checkFrame } from "./pitch-proof.ts";
const motion = {
  start: 1,
  end: 2,
  from: { x: 100, y: 200 },
  to: { x: 700, y: 200 },
};
const trace: Trace = {
  moves: [motion],
  clicks: [2.1],
  zooms: [{ start: 1, end: 4, x: 700, y: 200 }],
};
test("the pointer eases along a curved path and holds its target", () => {
  assert.deepEqual(curve(motion, 0), motion.from);
  assert.deepEqual(curve(motion, 2.1), motion.to);
  assert.ok(curve(motion, 1.5).y > 200);
  assert.ok(
    curve(motion, 1.1).x - motion.from.x <
      curve(motion, 1.5).x - curve(motion, 1.4).x,
  );
});
test("the rendered pointer pulses at mouse-down and moves on the camera clock", () => {
  const events = pointer(trace).split("\n");
  assert.equal(
    events.filter((l) => l.includes("shad1.4")).length,
    seconds * fps,
  );
  const pulses = events.filter((l) => l.includes("bord4"));
  assert.equal(pulses.length, 15);
  assert.match(pulses[0], /0:00:02.10,.*pos\(1050,300\)/);
  assert.match(camera(trace), /between\(n,30,120\)/);
});
test("the caption track keeps all chapters in the reserved lower band", () => {
  const track = captions();
  for (const shot of shots) {
    assert.ok(track.includes(shot.title));
    assert.ok(track.replaceAll("\\N", " ").includes(shot.caption));
  }
  assert.ok(track.includes("0:02:40.00"));
  assert.throws(() => checkFrame("MCowBQYDK2Vw"));
  assert.throws(() => checkFrame("payment_preimage"));
});
