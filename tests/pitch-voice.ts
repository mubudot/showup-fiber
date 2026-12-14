// Narrated cut of docs/demo.webm. Run after the TTS clips exist:
//   node tests/pitch-voice.ts [clips dir] [output dir]
// Inputs: docs/narration.json and one clip per segment (seg0.mp3 …).
// The video frames are re-encoded but never retimed, held or cut. Each
// narration line is moved as a whole clip piece to its shot. Subtitles
// replace only the caption body in the reserved band. The chapter title,
// mode badge, progress line and the app above y=970 stay untouched.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { seconds, fps } from "./pitch-driver.ts";
import { checkFrame, scanMedia } from "./pitch-proof.ts";

type Line = { text: string; say?: string; at?: number };
type Segment = { start: number; end: number; lines: Line[] };
export type Cue = { start: number; end: number; text: string };

const target = { lufs: -14, peak: -1.5 };

function run(cmd: string, args: string[]) {
  return execFileSync(cmd, args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 1 << 26,
  });
}
// FFmpeg prints filter reports on stderr.
function report(args: string[]) {
  try {
    execFileSync("ffmpeg", ["-hide_banner", "-nostats", ...args], {
      stdio: ["ignore", "ignore", "pipe"],
      maxBuffer: 1 << 26,
    });
  } catch (e) {
    throw new Error(String((e as { stderr?: Buffer }).stderr ?? e));
  }
  return "";
}
function stderr(args: string[]) {
  const out = execFileSync(
    "sh",
    [
      "-c",
      'ffmpeg -hide_banner -nostats "$@" 2>&1 >/dev/null',
      "ffmpeg",
      ...args,
    ],
    { encoding: "utf8", maxBuffer: 1 << 26 },
  );
  return out;
}
export function duration(file: string) {
  return +run("ffprobe", [
    "-v",
    "error",
    "-show_entries",
    "format=duration",
    "-of",
    "csv=p=0",
    file,
  ]);
}
function silences(file: string) {
  const log = stderr([
    "-i",
    file,
    "-af",
    "silencedetect=n=-40dB:d=0.12",
    "-f",
    "null",
    "-",
  ]);
  const starts = [...log.matchAll(/silence_start: ([\d.]+)/g)].map(
    (m) => +m[1],
  );
  const ends = [...log.matchAll(/silence_end: ([\d.]+)/g)].map((m) => +m[1]);
  return starts.map((s, i) => ({ start: s, end: ends[i] ?? duration(file) }));
}

// Split one clip into its lines at the pause nearest each line's share of
// the spoken characters. Each piece keeps its own leading and trailing air.
export function pieces(
  lines: Line[],
  gaps: { start: number; end: number }[],
  length: number,
) {
  const lead = gaps[0]?.start < 0.05 ? gaps[0].end : 0;
  const last = gaps.at(-1);
  const tail = last && last.end > length - 0.05 ? last.start : length;
  const chars = lines.map((l) => (l.say ?? l.text).length + 1);
  const total = chars.reduce((a, b) => a + b, 0);
  const inner = gaps.filter((g) => g.start > lead + 0.1 && g.end < tail - 0.1);
  const cuts: number[] = [];
  let used = 0;
  for (let k = 0; k < lines.length - 1; k++) {
    used += chars[k];
    const guess = lead + ((tail - lead) * used) / total;
    const pick = inner
      .filter((g) => !cuts.length || g.start > cuts.at(-1)!)
      .sort(
        (a, b) =>
          Math.abs((a.start + a.end) / 2 - guess) -
          Math.abs((b.start + b.end) / 2 - guess),
      )[0];
    assert.ok(pick, "no pause for line " + (k + 1));
    assert.ok(
      Math.abs((pick.start + pick.end) / 2 - guess) < 1.6,
      "pause far from expected line break: " + lines[k + 1].text,
    );
    cuts.push((pick.start + pick.end) / 2);
  }
  const bounds = [0, ...cuts, length];
  return lines.map((line, k) => ({
    line,
    from: bounds[k],
    to: bounds[k + 1],
    // Speech inside the piece, for the subtitle timing.
    speech: [
      k === 0 ? lead : bounds[k] + speechStart(gaps, bounds[k]),
      k === lines.length - 1 ? tail : speechEnd(gaps, bounds[k + 1]),
    ],
  }));
}
function speechStart(gaps: { start: number; end: number }[], at: number) {
  const g = gaps.find((g) => g.start <= at && g.end >= at);
  return g ? g.end - at : 0;
}
function speechEnd(gaps: { start: number; end: number }[], at: number) {
  const g = gaps.find((g) => g.start <= at && g.end >= at);
  return g ? g.start : at;
}

export function layout(segments: Segment[], dir: string) {
  const placed: { file: string; from: number; to: number; at: number }[] = [];
  const cues: Cue[] = [];
  for (const [i, seg] of segments.entries()) {
    const file = dir + "/seg" + i + ".mp3";
    const length = duration(file);
    let cursor = seg.start;
    const parts = pieces(seg.lines, silences(file), length);
    for (const [k, p] of parts.entries()) {
      const natural = seg.start + p.from;
      // Move a line toward its shot, but leave room for the rest.
      const rest = parts.slice(k).reduce((a, q) => a + q.to - q.from, 0);
      const at = Math.max(
        cursor,
        natural,
        Math.min(p.line.at ?? natural, seg.end - rest),
      );
      const end = at + (p.to - p.from);
      assert.ok(
        end <= seg.end + 0.05,
        `line overruns ${seg.end}s: ${p.line.text}`,
      );
      placed.push({ file, from: p.from, to: p.to, at });
      cues.push({
        start: at + (p.speech[0] - p.from),
        end: at + (p.speech[1] - p.from),
        text: p.line.text,
      });
      cursor = end;
    }
  }
  assert.ok(cues.at(-1)!.end < seconds - 0.3);
  return { placed, cues };
}

function stamp(t: number, sep = ".") {
  const cs = Math.round(t * 100);
  const h = Math.floor(cs / 360000),
    m = Math.floor(cs / 6000) % 60,
    s = Math.floor(cs / 100) % 60;
  const frac =
    sep === "."
      ? String(cs % 100).padStart(2, "0")
      : String((cs % 100) * 10).padStart(3, "0");
  return (
    (sep === "." ? String(h) : String(h).padStart(2, "0")) +
    ":" +
    String(m).padStart(2, "0") +
    ":" +
    String(s).padStart(2, "0") +
    sep +
    frac
  );
}
// One line up to 88 characters. Longer lines break at a sentence or comma
// when both halves fit, otherwise near the middle word.
export function wrap(text: string) {
  if (text.length <= 88) return [text];
  const words = text.split(" ");
  const breaks = words
    .map((_, k) => k + 1)
    .filter((k) => k < words.length)
    .map((k) => ({
      k,
      a: words.slice(0, k).join(" "),
      b: words.slice(k).join(" "),
    }))
    .filter(({ a, b }) => a.length <= 88 && b.length <= 88);
  assert.ok(breaks.length, "subtitle too long for two lines: " + text);
  const score = ({ a, b }: { a: string; b: string }) =>
    Math.abs(a.length - b.length) - (/[.,]$/.test(a) ? 40 : 0);
  const best = breaks.sort((x, y) => score(x) - score(y))[0];
  return [best.a, best.b];
}
// Hold each subtitle until the next one, at most 0.8 s past its speech.
function shown(cues: Cue[]) {
  return cues.map((c, i) => ({
    ...c,
    start: Math.max(0, c.start - 0.08),
    end: Math.min(c.end + 0.8, cues[i + 1]?.start - 0.08 || seconds),
  }));
}
export function subtitles(cues: Cue[]) {
  let out = `[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
ScaledBorderAndShadow: yes
WrapStyle: 2

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Liberation Sans,39,&H00F1F6F7,&H00000000,&H00141919,&H00000000,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;
  for (const c of shown(cues)) {
    checkFrame(c.text);
    assert.doesNotMatch(c.text, /[{}\\]/);
    out += `Dialogue: 0,${stamp(c.start)},${stamp(c.end)},Default,,0,0,0,,{\\pos(74,973)\\fad(120,120)}${wrap(c.text).join("\\N")}\n`;
  }
  return out;
}
export function srt(cues: Cue[]) {
  return shown(cues)
    .map(
      (c, i) =>
        `${i + 1}\n${stamp(c.start, ",")} --> ${stamp(c.end, ",")}\n${wrap(c.text).join("\n")}\n`,
    )
    .join("\n");
}

function loudness(file: string) {
  const log = stderr([
    "-i",
    file,
    "-map",
    "0:a",
    "-af",
    "ebur128=peak=true",
    "-f",
    "null",
    "-",
  ]);
  const summary = log.slice(log.lastIndexOf("Summary:"));
  return {
    lufs: +summary.match(/I:\s+(-?[\d.]+) LUFS/)![1],
    lra: +summary.match(/LRA:\s+(-?[\d.]+) LU/)![1],
    peak: +summary.match(/Peak:\s+(-?[\d.]+) dBFS/)![1],
  };
}

export function narrate(clips: string, out: string) {
  const script = JSON.parse(readFileSync("docs/narration.json", "utf8"));
  const { placed, cues } = layout(script.segments, clips);
  mkdirSync(out, { recursive: true });
  writeFileSync(out + "/narration.ass", subtitles(cues));
  writeFileSync(out + "/showup-narrated.srt", srt(cues));
  writeFileSync(out + "/cues.json", JSON.stringify(cues, null, 1) + "\n");

  // 1. Place the pieces on the 160 s timeline as 48 kHz mono.
  const files = [...new Set(placed.map((p) => p.file))];
  const graph = placed
    .map((p, i) => {
      const input = files.indexOf(p.file);
      const ms = Math.round(p.at * 1000);
      return `[${input}:a]atrim=${p.from.toFixed(3)}:${p.to.toFixed(3)},asetpts=PTS-STARTPTS,aresample=48000,aformat=channel_layouts=mono,afade=t=in:d=0.01,afade=t=out:st=${Math.max(0, p.to - p.from - 0.02).toFixed(3)}:d=0.02,adelay=${ms}[p${i}]`;
    })
    .join(";");
  const mix =
    placed.map((_, i) => `[p${i}]`).join("") +
    `amix=inputs=${placed.length}:normalize=0:dropout_transition=0,apad,atrim=0:${seconds}[raw]`;
  report([
    "-y",
    ...files.flatMap((f) => ["-i", f]),
    "-filter_complex",
    graph + ";" + mix,
    "-map",
    "[raw]",
    "-c:a",
    "pcm_s24le",
    out + "/voice-raw.wav",
  ]);
  // 2. Tame speech peaks, then apply one linear gain from a two-pass
  //    EBU R128 measurement. Without the limiter the true-peak ceiling
  //    forces dynamic mode and the mix lands near -14.5 LUFS.
  const limiter = "alimiter=limit=0.4:attack=3:release=60:level=false";
  const first = stderr([
    "-i",
    out + "/voice-raw.wav",
    "-af",
    `${limiter},loudnorm=I=${target.lufs}:TP=${target.peak}:LRA=11:print_format=json`,
    "-f",
    "null",
    "-",
  ]);
  const json = first.slice(first.lastIndexOf("{"));
  const m = JSON.parse(json.slice(0, json.indexOf("}") + 1));
  report([
    "-y",
    "-i",
    out + "/voice-raw.wav",
    "-af",
    `${limiter},loudnorm=I=${target.lufs}:TP=${target.peak}:LRA=11:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true,aresample=48000`,
    "-ar",
    "48000",
    "-c:a",
    "pcm_s24le",
    out + "/voice.wav",
  ]);
  // 3. Cover the caption body with the band colour, draw the narration and
  //    mux the voice plus a soft English subtitle track.
  const video = out + "/showup-narrated.mp4";
  // Compressed bytes can form printable runs that look like contact
  // details. Try the next quality step instead of relaxing the scan.
  let crf = 0;
  for (const step of [20, 21, 22]) {
    report([
      "-y",
      "-i",
      "docs/demo.webm",
      "-i",
      out + "/voice.wav",
      "-i",
      out + "/showup-narrated.srt",
      "-filter_complex",
      `[0:v]drawbox=x=0:y=970:w=iw:h=101:color=0x191914:t=fill,ass=${out}/narration.ass[v]`,
      "-map",
      "[v]",
      "-map",
      "1:a",
      "-map",
      "2:s",
      "-c:v",
      "libx264",
      "-preset",
      "slow",
      "-crf",
      String(step),
      "-pix_fmt",
      "yuv420p",
      "-r",
      String(fps),
      "-g",
      String(fps * 2),
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-ar",
      "48000",
      "-c:s",
      "mov_text",
      "-metadata:s:s:0",
      "language=eng",
      "-metadata:s:a:0",
      "language=eng",
      "-map_metadata",
      "-1",
      "-map_chapters",
      "-1",
      "-fflags",
      "+bitexact",
      "-movflags",
      "+faststart",
      "-t",
      String(seconds),
      video,
    ]);
    try {
      scanMedia(video);
      crf = step;
      break;
    } catch (e) {
      console.warn("CRF", step, "export rejected:", (e as Error).message);
    }
  }
  assert.ok(crf, "every export failed the media scan");
  return { video, crf, cues, ...check(video) };
}

export function check(video: string) {
  const probe = JSON.parse(
    run("ffprobe", [
      "-v",
      "error",
      "-count_packets",
      "-show_streams",
      "-show_format",
      "-of",
      "json",
      video,
    ]),
  );
  const kinds = probe.streams.map((s: { codec_type: string }) => s.codec_type);
  assert.deepEqual(kinds, ["video", "audio", "subtitle"]);
  const [v, a, sub] = probe.streams;
  assert.deepEqual(
    [v.codec_name, a.codec_name, sub.codec_name],
    ["h264", "aac", "mov_text"],
  );
  assert.deepEqual(
    [v.width, v.height, v.r_frame_rate, +v.nb_read_packets],
    [
      ...(video.endsWith("-720p.mp4") ? [1280, 720] : [1920, 1080]),
      fps + "/1",
      seconds * fps,
    ],
  );
  // mov_text may insert empty packets between cues.
  const text = run("ffmpeg", [
    "-v",
    "error",
    "-i",
    video,
    "-map",
    "0:s:0",
    "-f",
    "srt",
    "pipe:1",
  ]);
  assert.equal(text.match(/ --> /g)?.length, 32);
  const length = +probe.format.duration;
  assert.ok(
    Math.abs(length - seconds) < 0.1 && length <= 180,
    "duration " + length,
  );
  assert.equal(+a.sample_rate, 48000);
  const level = loudness(video);
  assert.ok(
    Math.abs(level.lufs - target.lufs) <= 0.5,
    "loudness " + level.lufs,
  );
  assert.ok(level.peak <= -1, "peak " + level.peak);
  scanMedia(video);
  const sha256 = createHash("sha256").update(readFileSync(video)).digest("hex");
  return { duration: length, frames: +v.nb_read_packets, ...level, sha256 };
}

if (import.meta.main) {
  const [clips = "media/clips", out = "media"] = process.argv.slice(2);
  const result = narrate(clips, out);
  for (const c of result.cues)
    console.log(
      c.start.toFixed(2).padStart(6),
      c.end.toFixed(2).padStart(6),
      c.text,
    );
  const { cues, ...summary } = result;
  console.log(JSON.stringify(summary, null, 1));
}
