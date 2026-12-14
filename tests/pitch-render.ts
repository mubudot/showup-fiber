// The source is one real-time X11 recording. All overlays and camera moves
// use source timestamps. No screenshots, frame holds or chapter splices.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, statSync } from "node:fs";
import { curve, fps, seconds, type Trace } from "./pitch-driver.ts";
import { checkFrame, shots, scanMedia } from "./pitch-proof.ts";

function stamp(t: number) {
  const n = Math.round(t * 100);
  return (
    "0:" +
    String(Math.floor(n / 6000)).padStart(2, "0") +
    ":" +
    ((n % 6000) / 100).toFixed(2).padStart(5, "0")
  );
}
const header = `[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
ScaledBorderAndShadow: yes
WrapStyle: 0

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Liberation Sans,42,&H00F1F6F7,&H00000000,&H00141919,&H00000000,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;
function event(start: number, end: number, tags: string, text: string) {
  return (
    "Dialogue: 0," +
    stamp(start) +
    "," +
    stamp(end) +
    ",Default,,0,0,0,,{" +
    tags +
    "}" +
    text +
    "\n"
  );
}

export function captions() {
  let out = header;
  const raw = String.raw;
  for (const [i, { title, caption, start }] of shots.entries()) {
    checkFrame(title + " " + caption);
    assert.doesNotMatch(title + caption, /[{}\\]/);
    const end = shots[i + 1]?.start ?? seconds;
    const mode =
      start >= 108 && start < 147
        ? "Archived testnet"
        : start === 88 || start === 92
          ? "Public mock  /  Simulated Fiber"
          : "Simulated Fiber";
    out += event(
      start,
      end,
      raw`\pos(74,928)\fad(150,150)\fs39\b1\1c&H69FAD2&`,
      title,
    );
    out += event(
      start,
      end,
      raw`\an9\pos(1846,930)\fad(150,150)\fs32\b1\1c&H7EDAFF&`,
      mode,
    );
    // Balance longer captions across the two lines reserved below the app.
    const words = caption.split(" ");
    const split =
      caption.length > 93 ? Math.ceil(words.length / 2) : words.length;
    const lines = [
      words.slice(0, split).join(" "),
      words.slice(split).join(" "),
    ].filter(Boolean);
    out += event(
      start,
      end,
      raw`\pos(74,973)\fad(150,150)\fs39`,
      lines.join("\\N"),
    );
  }
  return (
    out +
    event(
      0,
      seconds,
      raw`\move(-1920,1073,0,1073)\1c&H69FAD2&\p1`,
      "m 0 0 l 1920 0 1920 7 0 7",
    )
  );
}

// Smooth sub-pixel sampling with the same cubic easing as the real pointer.
// An orange pulse starts on pointer-down, even over a native modal dialog.
export function pointer(trace: Trace) {
  let out = header,
    i = 0;
  const raw = String.raw;
  for (let n = 0; n < fps * seconds; n++) {
    const t = n / fps;
    while (i < trace.moves.length - 1 && trace.moves[i + 1].start <= t) i++;
    const p = curve(trace.moves[i], t);
    const x = Math.round(1.5 * p.x),
      y = Math.round(1.5 * p.y);
    const down = trace.clicks.findLast((c) => c <= t);
    const elapsed = down === undefined ? 1 : t - down;
    const draw = (tags: string, path: string) =>
      event(t, (n + 1) / fps, tags, path);
    if (elapsed < 0.48) {
      const k = elapsed / 0.48,
        r = Math.round(12 + 39 * k * (2 - k)),
        a = Math.round(k * k * 255)
          .toString(16)
          .padStart(2, "0");
      out += draw(
        raw`\an7\pos(${x},${y})\bord4\1a&HFF&\3a&H${a}&\3c&H3E69FF&\p1`,
        circle(r),
      );
    }
    const size = elapsed < 0.12 ? 88 : 100;
    out += draw(
      raw`\pos(${x},${y})\bord2.6\shad1.4\1c&H181812&\3c&HFFFFFF&\4a&H88&\fscx${size}\fscy${size}\p1`,
      "m 0 0 l 0 39 10 30 18 47 25 44 17 27 31 27",
    );
  }
  return out;
}
function circle(r: number) {
  const k = Math.round(0.5523 * r);
  return [
    "m",
    0,
    -r,
    "b",
    k,
    -r,
    r,
    -k,
    r,
    0,
    r,
    k,
    k,
    r,
    0,
    r,
    -k,
    r,
    -r,
    k,
    -r,
    0,
    -r,
    -k,
    -k,
    -r,
    0,
    -r,
  ].join(" ");
}

// One source rectangle per frame. Its corners follow a raised cosine over
// 24 frames each way. Keep text sharp by bypassing the filter at 1x.
export function camera({ zooms }: Trace) {
  const windows = zooms.map(({ start, end, x, y }) => ({
    a: Math.round(start * fps),
    b: Math.round(end * fps),
    x: Math.round(x * 1.5),
    y: Math.round(y * 1.5),
  }));
  const corner = (axis: "x" | "y", edge: number) =>
    edge +
    "+" +
    windows
      .map((w) => {
        const ease =
          "(1-cos(PI*min(1,min(in-" + w.a + "," + w.b + "-in)/24)))/2";
        return (
          "if(between(in," +
          w.a +
          "," +
          w.b +
          ")," +
          ((w[axis] - edge) * (1 - 1 / 1.4)).toFixed(3) +
          "*" +
          ease +
          ",0)"
        );
      })
      .join("+");
  const enable = windows
    .map((w) => "between(n," + w.a + "," + w.b + ")")
    .join("+");
  return (
    "perspective=eval=frame:interpolation=linear:enable='" +
    enable +
    "':" +
    [
      [0, 0],
      [1920, 0],
      [0, 1080],
      [1920, 1080],
    ]
      .map(
        ([x, y], i) =>
          "x" +
          i +
          "='" +
          corner("x", x) +
          "':y" +
          i +
          "='" +
          corner("y", y) +
          "'",
      )
      .join(":")
  );
}

function ffmpeg(dir: string, ...args: string[]) {
  return execFileSync("ffmpeg", ["-v", "error", "-y", ...args], { cwd: dir });
}

export function render(dir: string) {
  const trace: Trace = JSON.parse(readFileSync(dir + "/trace.json", "utf8"));
  assert.ok(trace.clicks.length >= 30 && trace.zooms.length >= 12);
  writeFileSync(dir + "/pointer.ass", pointer(trace));
  writeFileSync(dir + "/text.ass", captions());
  // Place the caption band after zoom so it never moves with the app.
  // At every magnification the top 912 lines come only from the live app.
  const graph = [
    "ass=pointer.ass",
    camera(trace),
    "drawbox=y=912:w=iw:h=168:color=0x191914:t=fill",
    "ass=text.ass",
  ].join(",");
  writeFileSync(dir + "/camera.txt", graph);
  ffmpeg(
    dir,
    "-i",
    "capture.mkv",
    "-t",
    String(seconds),
    "-/filter:v",
    "camera.txt",
    "-an",
    "-c:v",
    "libvpx-vp9",
    "-row-mt",
    "1",
    "-threads",
    "4",
    "-deadline",
    "realtime",
    "-cpu-used",
    "8",
    "-tune-content",
    "screen",
    "-crf",
    "34",
    "-b:v",
    "1200k",
    "-pix_fmt",
    "yuv420p",
    "demo.webm",
  );
  checkExport(dir);
}

export function checkExport(dir: string) {
  const probe = JSON.parse(
    execFileSync(
      "ffprobe",
      [
        "-v",
        "error",
        "-count_packets",
        "-show_entries",
        "stream=codec_name,width,height,r_frame_rate,nb_read_packets:format=duration",
        "-of",
        "json",
        "demo.webm",
      ],
      { cwd: dir, encoding: "utf8" },
    ),
  );
  const [video] = probe.streams;
  assert.deepEqual(
    [
      video.width,
      video.height,
      video.codec_name,
      video.r_frame_rate,
      +video.nb_read_packets,
      +probe.format.duration,
    ],
    [1920, 1080, "vp9", fps + "/1", seconds * fps, seconds],
  );
  console.log("Verified", video.nb_read_packets, "VP9 frames at", fps, "fps");
  // Check motion in the app itself. Exclude the captions and progress line.
  const frames = ffmpeg(
    dir,
    "-ss",
    "13.5",
    "-t",
    "2",
    "-i",
    "demo.webm",
    "-vf",
    "crop=1920:912:0:0,scale=320:-2",
    "-f",
    "framemd5",
    "pipe:1",
  )
    .toString()
    .split("\n")
    .filter((line) => line.startsWith("0,"))
    .map((line) => line.split(",").at(-1));
  assert.ok(new Set(frames).size >= 30, "RSVP movement missing");
  console.log(new Set(frames).size, "distinct RSVP frames in two seconds");
  // One continuous excerpt of the actual check-in. No jump between shots.
  ffmpeg(
    dir,
    "-ss",
    "36.7",
    "-t",
    "6",
    "-i",
    "demo.webm",
    "-filter_complex",
    "fps=7,scale=520:-2:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff:max_colors=96[p];[b][p]paletteuse=dither=bayer:diff_mode=rectangle",
    "-loop",
    "0",
    "demo.gif",
  );
  for (const file of ["demo.webm", "demo.gif"]) {
    const path = dir + "/" + file,
      size = statSync(path).size;
    console.log(file, size, "bytes");
    if (file.endsWith(".gif")) assert.ok(size < 1000000);
    scanMedia(path);
  }
}
