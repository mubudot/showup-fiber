// Three live browser captures. Hold each still for four seconds, with
// captions distinguishing the simulated camera from the real node traffic.
import { execFileSync } from "node:child_process";
import { copyFileSync, readFileSync } from "node:fs";
import type { Browser } from "playwright-core";

export async function liveMedia(browser: Browser, dir: string) {
  const frame = await browser.newPage({
    viewport: { width: 1100, height: 850 },
  });
  await frame.setContent(`<style>
    *{box-sizing:border-box}body{margin:0;color:#f7f6f1;background:#191914;font:25px/1.4 sans-serif}
    header{color:#d2fa69;font-weight:bold;font-size:21px;letter-spacing:1px}
    main{height:100vh;display:flex;align-items:center;justify-content:space-evenly;padding:28px}
    article{width:50%}h1{letter-spacing:-2px;font: bold 62px/1.05 sans-serif;margin:26px 0}p{color:#d8d8cf}
    img{height:770px;border-radius:16px}
    .wide{flex-direction:column}.wide article{width:100%;text-align:center}.wide h1{font-size:34px;margin:6px 0 16px;letter-spacing:-1px}
    .wide img{max-width:100%;max-height:680px;height:auto}
  </style><main><article><header>SHOWUP &nbsp; / &nbsp; LIVE FIBER TESTNET</header><h1></h1><p></p></article><img></main>`);
  for (const [index, [name, title, body]] of [
    ["nodes", "One direct 1 CKB hold on fnn 0.10.1", ""],
    [
      "door",
      "Check-in at the door.",
      "A simulated camera reads the ticket QR. The live hub cancels the hold.",
    ],
    [
      "receipt",
      "Deposit released.",
      "The payer reports zero fee. The shared channel shows the spendable balance before and after release.",
    ],
  ].entries()) {
    const path = dir + "/" + name + ".png";
    const src =
      "data:image/png;base64," + readFileSync(path).toString("base64");
    await frame.evaluate(
      async ({ title, body, src }) => {
        document.querySelector("main")!.className = body ? "" : "wide";
        document.querySelector("h1")!.textContent = title;
        document.querySelector("p")!.textContent = body;
        document.images[0].src = src;
        await document.images[0].decode();
        if (document.body.scrollHeight > innerHeight)
          throw Error("Live frame overflow");
      },
      { title, body, src },
    );
    await frame.screenshot({ path: dir + "/frame" + index + ".png" });
    copyFileSync(path, "docs/screenshots/live-" + name + ".png");
  }
  await frame.close();
  function encode(...args: string[]) {
    execFileSync("ffmpeg", ["-v", "error", "-y", ...args], { cwd: dir });
  }
  encode(
    "-framerate",
    "1/4",
    "-i",
    "frame%d.png",
    "-vf",
    "fps=4,format=yuv420p",
    "-c:v",
    "libvpx-vp9",
    "-threads",
    "4",
    "-crf",
    "24",
    "-b:v",
    "0",
    "live.webm",
  );
  encode(
    "-i",
    "live.webm",
    "-filter_complex",
    "fps=2,scale=808:-2:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse=dither=bayer",
    "-loop",
    "0",
    "live.gif",
  );
  for (const file of ["live.webm", "live.gif"])
    copyFileSync(dir + "/" + file, "docs/" + file);
}
