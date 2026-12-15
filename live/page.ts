import { readFileSync } from "node:fs";

export function httpsOrigin(raw: string | undefined) {
  if (
    !raw ||
    !/^https:\/\/[a-z0-9.-]+(?::\d+)?$/.test(raw) ||
    new URL(raw).origin !== raw
  )
    throw Error("Expected an exact HTTPS origin without a path.");
  return raw;
}
export function withLive(html: string, origin: string) {
  const api = httpsOrigin(origin);
  const client = readFileSync(new URL("./client.js", import.meta.url), "utf8");
  const style = readFileSync(new URL("./style.css", import.meta.url), "utf8");
  if (
    !html.includes("default-src 'none';") ||
    html.includes("connect-src") ||
    !html.includes("</html>")
  )
    throw Error("Expected a simulation-only disk build.");
  return html
    .replace(
      "default-src 'none';",
      "default-src 'none'; connect-src " + api + ";",
    )
    .replace(
      "</html>",
      () =>
        "<style>" +
        style +
        '</style><script data-live="' +
        api +
        '">' +
        client +
        "</script></html>",
    );
}
