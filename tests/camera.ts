import type { Page } from "playwright-core";

export async function camera(door: Page, svg: string) {
  await door.evaluate(async (svg) => {
    // Rasterise the actual ticket SVG without any network request.
    const el = new DOMParser().parseFromString(
      svg,
      "image/svg+xml",
    ).documentElement;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 480;
    const ctx = canvas.getContext("2d")!;
    const n = Number(el.getAttribute("viewBox")!.split(" ")[2]);
    ctx.scale(480 / n, 480 / n);
    for (const path of el.querySelectorAll("path")) {
      ctx.fillStyle = path.getAttribute("fill")!;
      ctx.fill(new Path2D(path.getAttribute("d")!));
    }
    // Track stream reuse and exercise wake lock release even in headless Chrome.
    const state = document.body.dataset;
    Object.defineProperty(navigator, "wakeLock", {
      configurable: true,
      value: {
        request: async () => {
          state.lock = "held";
          return {
            release: async () => {
              state.lock = "released";
            },
          };
        },
      },
    });
    navigator.mediaDevices.getUserMedia = async () => {
      state.streams = String(Number(state.streams ?? 0) + 1);
      const stream = canvas.captureStream(10);
      setInterval(() => {
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, 1, 1);
      }, 100);
      return stream;
    };
  }, svg);
}
