import { test } from "node:test";
import assert from "node:assert/strict";
import { curve } from "./pitch-driver.ts";
const motion = {
  start: 1,
  end: 2,
  from: { x: 100, y: 200 },
  to: { x: 700, y: 200 },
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
