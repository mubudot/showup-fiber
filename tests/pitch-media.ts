// Optional post-export checks. Requires FFmpeg and FFprobe on PATH.
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import { test } from "node:test";
import jsQR from "jsqr";
import { inspect } from "./privacy.ts";
import { scanMedia } from "./pitch-proof.ts";
import { fps, seconds } from "./pitch-driver.ts";

for (const [file, width, height, frames] of [
  ["docs/demo.webm", 1920, 1080, seconds * fps],
  ["docs/demo.gif", 520, 292, 42],
] as const) {
  test(
    file +
      " has the expected frames, no audio and no readable ticket in sampled pixels",
    async () => {
      scanMedia(file);
      const metadata = execFileSync(
        "ffprobe",
        [
          "-v",
          "error",
          "-count_packets",
          "-show_streams",
          "-show_format",
          "-of",
          "json",
          file,
        ],
        { encoding: "utf8" },
      );
      const { streams, format } = JSON.parse(metadata);
      assert.equal(streams.length, 1);
      const [video] = streams;
      for (const tags of [video.tags, format.tags])
        inspect("metadata", JSON.stringify(tags ?? {}));
      assert.deepEqual(
        [video.codec_type, video.width, video.height, +video.nb_read_packets],
        ["video", width, height, frames],
      );
      const webm = file.endsWith(".webm");
      if (webm) {
        assert.equal(video.r_frame_rate, fps + "/1");
        assert.equal(+format.duration, seconds);
      } else {
        assert.ok(Math.abs(+format.duration - 6) < 0.05);
      }

      // Two samples a second from the WebM and every frame of the GIF.
      // Stream raw pixels to avoid writing any decoded payload to disk.
      const w = webm ? 960 : width,
        h = webm ? 540 : height;
      const decoder = spawn(
        "ffmpeg",
        [
          "-v",
          "error",
          "-i",
          file,
          ...(webm ? ["-vf", "fps=2,scale=960:540"] : []),
          "-fps_mode",
          "passthrough",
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
      try {
        for await (const chunk of decoder.stdout) {
          for (let offset = 0; offset < chunk.length;) {
            const n = Math.min(pixels.length - used, chunk.length - offset);
            pixels.set(chunk.subarray(offset, offset + n), used);
            used += n;
            offset += n;
            if (used === pixels.length) {
              // A decorative pattern can yield a candidate with zero
              // decoded segments. Reject every text or binary payload.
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
        assert.equal(used, 0);
        assert.equal(count, webm ? seconds * 2 : frames);
      } finally {
        if (decoder.exitCode === null) decoder.kill();
        await done;
      }
    },
  );
}
