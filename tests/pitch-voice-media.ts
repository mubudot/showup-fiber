// Optional check of the local narrated render (not tracked):
//   node tests/pitch-voice-media.ts [docs/showup-narrated-720p.mp4]
// Re-verifies streams, duration, loudness and printable strings, then looks
// for readable QR codes in two decoded samples a second.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { once } from "node:events";
import { test } from "node:test";
import jsQR from "jsqr";
import { check } from "./pitch-voice.ts";
import { seconds } from "./pitch-driver.ts";

const file =
  process.argv.slice(2).find((a) => a.endsWith(".mp4")) ??
  "media/showup-narrated.mp4";

test(
  "narrated render: streams, loudness and no readable QR",
  {
    skip:
      !process.argv.slice(2).length && !existsSync(file) && "no local render",
  },
  async () => {
    console.log(JSON.stringify(check(file)));
    const w = 960,
      h = 540;
    const decoder = spawn(
      "ffmpeg",
      [
        "-v",
        "error",
        "-i",
        file,
        "-vf",
        "fps=2,scale=960:540",
        "-f",
        "rawvideo",
        "-pix_fmt",
        "rgba",
        "pipe:1",
      ],
      { stdio: ["ignore", "pipe", "inherit"] },
    );
    const done = once(decoder, "close");
    const pixels = new Uint8ClampedArray(w * h * 4);
    let used = 0,
      count = 0;
    for await (const chunk of decoder.stdout) {
      for (let offset = 0; offset < chunk.length;) {
        const n = Math.min(pixels.length - used, chunk.length - offset);
        pixels.set(chunk.subarray(offset, offset + n), used);
        used += n;
        offset += n;
        if (used === pixels.length) {
          const code = jsQR(pixels, w, h);
          assert.ok(
            !code ||
              (!code.data.length &&
                !code.binaryData.length &&
                !code.chunks.length),
            "Readable QR in sample " + count,
          );
          count++;
          used = 0;
        }
      }
    }
    assert.equal((await done)[0], 0);
    assert.equal(count, seconds * 2);
  },
);
