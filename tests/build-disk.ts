// Default disk builds are offline. The optional live client gets one API origin.
import { withLive } from "../live/page.ts";
import { build } from "esbuild";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { gzipSync } from "node:zlib";

const wasm = readFileSync("node_modules/sql.js/dist/sql-wasm-browser.wasm");
const result = await build({
  entryPoints: ["web/disk.ts"],
  bundle: true,
  target: "es2022",
  minify: true,
  write: false,
  outdir: "dist",
  jsx: "automatic",
  loader: { ".woff2": "dataurl" },
  define: { embeddedSQLite: JSON.stringify(wasm.toString("base64")) },
  plugins: [
    {
      name: "disk-runtime",
      setup(b) {
        b.onResolve({ filter: /\/runtime\.ts$/ }, () => ({
          path: resolve("web/disk-runtime.ts"),
        }));
      },
    },
  ],
});
const asset = (ext: string) =>
  result.outputFiles.find((f) => f.path.endsWith(ext))!.text;
// Relocate Emscripten's virtual working directory inside its in-memory FS.
const js = asset(".js").replaceAll('"/home', '"/sandbox');
if (js.includes("FIBER_HUB_URL") || js.includes("http://localhost:"))
  throw Error("Live transport included.");
const notices = [
  "react",
  "react-dom",
  "scheduler",
  "lucide-react",
  "jsqr",
  "qrcode.react",
  "@fontsource-variable/dm-sans",
  "@fontsource-variable/space-grotesk",
  "sql.js",
  "@noble/hashes",
  "@noble/curves",
  "@noble/ciphers",
]
  .map(
    (name) =>
      name +
      "\n" +
      readFileSync("node_modules/" + name + "/LICENSE", "utf8")
        // Keep the copyright holders and license text, omit contact mailboxes.
        .replace(/ <[^<>\s]+@[^<>\s]+>/g, ""),
  )
  .join("\n\n");
const payload = gzipSync(JSON.stringify({ js, css: asset(".css"), notices }), {
  // Choose a level whose base64 stream has no false-positive pattern match.
  // Keep the same strict scan over both the HTML and the decoded payload.
  level: 9,
}).toString("base64");
const html = `<!doctype html>
<html lang="en" data-simulated data-sandbox data-disk>
<meta charset="utf-8">
<meta name="format-detection" content="telephone=no">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'unsafe-inline'; font-src data:; img-src data:; form-action 'none'; base-uri 'none'">
<title>ShowUp · Simulated Fiber</title>
<div id="root">ShowUp · Simulated Fiber · Resets on reload. Open in a current browser with JavaScript enabled.</div>
<details style="margin:1rem"><summary>Third-party notices</summary><pre style="white-space:pre-wrap"></pre></details>
<script>
(async()=>{
 const bytes=Uint8Array.from(atob("${payload}"),c=>c.charCodeAt(0));
 const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
 const {js,css,notices}=await new Response(stream).json();
 document.querySelector("pre").textContent=notices;
 const style=document.createElement("style");style.textContent=css;document.head.append(style);
 const app=document.createElement("script");app.textContent=js;document.body.append(app);
})().catch(()=>document.getElementById("root").textContent="Open this file in a browser with gzip DecompressionStream support.");
</script></html>\n`;
mkdirSync("dist", { recursive: true });
const output =
  process.env.SHOWUP_API_ORIGIN === undefined
    ? html
    : withLive(html, process.env.SHOWUP_API_ORIGIN);
writeFileSync("dist/showup.html", output);
console.log("dist/showup.html", Buffer.byteLength(output), "bytes");
