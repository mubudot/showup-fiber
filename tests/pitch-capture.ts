import { chromium, type Page } from "playwright-core";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { zone, fps, seconds, prepare, perform } from "./pitch-driver.ts";

// Calibrate against a solid marker before opening the local app. Refuse a
// different window layout instead of recording browser chrome or link previews.
async function origin(page: Page, display: string) {
  await page.setContent('<body style="background:#17c5ad">');
  const shape = await page.evaluate(() => [
    screenX,
    screenY,
    innerWidth,
    devicePixelRatio,
    innerHeight,
  ]);
  assert.deepEqual(shape.slice(0, 4), [0, 0, 1280, 1.5]);
  assert.ok(shape[4] >= 760);
  const pixels = execFileSync("ffmpeg", [
    "-v",
    "error",
    "-f",
    "x11grab",
    "-draw_mouse",
    "0",
    "-video_size",
    "16x320",
    "-i",
    display + "+12,0",
    "-frames:v",
    "1",
    "-pix_fmt",
    "rgb24",
    "-f",
    "rawvideo",
    "pipe:1",
  ]);
  const rows = Array.from(
    { length: 320 },
    (_, y) => pixels.readUIntBE(y * 48, 3) === 0x17c5ad,
  );
  const first = rows.indexOf(true);
  assert.ok(
    first > 60 && first < 220 && rows.slice(first).every(Boolean),
    "Unable to isolate the browser content",
  );
  return first;
}

export async function capture(dir: string) {
  const display = process.env.DISPLAY;
  assert.ok(
    display &&
      /^:\d+$/.test(display) &&
      process.env.XAUTHORITY?.includes("/xvfb-run."),
    "Launch with xvfb-run",
  );
  const browser = await chromium.launch({
    channel: "chrome",
    headless: false,
    args: [
      "--ozone-platform=x11",
      "--disable-gpu",
      "--window-position=0,0",
      "--window-size=1280,900",
      "--force-device-scale-factor=1.5",
      "--hide-scrollbars",
      "--disable-background-networking",
    ],
  });
  try {
    const page = await browser.newPage({
      viewport: null,
      offline: true,
      timezoneId: zone,
      locale: "en-US",
    });
    const top = await origin(page, display);
    const url = pathToFileURL("dist/showup.html").href;
    const errors: string[] = [];
    page.setDefaultTimeout(7000);
    page.on("request", (r) => {
      if (r.url().split("#")[0] !== url) errors.push(r.resourceType());
    });
    page.on("pageerror", () => errors.push("Page error"));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push("Console error");
    });
    await page.goto(url);
    await prepare(page);
    const recorder = spawn(
      "ffmpeg",
      [
        "-nostats",
        "-hide_banner",
        "-y",
        "-f",
        "x11grab",
        "-draw_mouse",
        "0",
        "-video_size",
        "1920x1080",
        "-framerate",
        String(fps),
        "-i",
        display + "+0," + top,
        "-t",
        String(seconds + 1),
        "-fps_mode",
        "cfr",
        "-r",
        String(fps),
        "-an",
        "-pix_fmt",
        "yuv420p",
        "-c:v",
        "libx264",
        "-preset",
        "ultrafast",
        "-crf",
        "12",
        "-threads",
        "4",
        "capture.mkv",
      ],
      { cwd: dir, stdio: ["ignore", "ignore", "pipe"] },
    );
    const done = once(recorder, "close");
    try {
      // X11 timestamps use the wall clock. Align all gestures with the
      // first captured frame, independently of FFmpeg startup time.
      let log = "";
      const start = await new Promise<number>((resolve, reject) => {
        recorder.stderr.on("data", (data) => {
          log = (log + data).slice(-3000);
          const stamp = log.match(/start: (\d+\.\d+)/);
          if (stamp) resolve(Number(stamp[1]) * 1000);
        });
        recorder.on("close", () => reject(Error("X11 capture did not start.")));
      });
      assert.ok(
        Math.abs(Date.now() - start) < 2500,
        "Capture clock is out of sync",
      );
      const trace = await perform(page, start);
      assert.equal((await done)[0], 0, "X11 recording failed");
      assert.deepEqual(errors, []);
      writeFileSync(resolve(dir, "trace.json"), JSON.stringify(trace));
      console.log(
        trace.moves.length,
        "motions,",
        trace.clicks.length,
        "clicks. Zero subrequests and browser errors.",
      );
    } finally {
      if (recorder.exitCode === null) recorder.kill();
      await done;
    }
  } finally {
    await browser.close();
  }
}
