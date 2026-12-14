// Node-only storage and crypto. The file sandbox replaces this module at build time.
import { DatabaseSync } from "node:sqlite";
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
export { rpc as defaultRpc } from "./fiber.ts";
export { ledgerSigner } from "./ledger.ts";

export function engineKey(dir: string) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const keyfile = dir + "/engine.key";
  if (!existsSync(keyfile)) {
    if (existsSync(dir + "/events.sqlite"))
      throw new Error("Restore the original engine key before restarting");
    writeFileSync(keyfile, randomBytes(32), { mode: 0o600, flag: "wx" });
  }
  const key = readFileSync(keyfile);
  if (key.length !== 32) throw Error("Invalid engine key length");
  return key;
}
export const database = (dir: string) =>
  new DatabaseSync(dir + "/events.sqlite");
export const token = () => randomBytes(24).toString("base64url");
export const digest = (value: Uint8Array | string) =>
  createHash("sha256").update(value).digest("hex");
export const receiptHash = (proof: string) =>
  "0x" + digest(Buffer.from(proof.slice(2), "hex"));
export const equal = (a: string, b: string) =>
  timingSafeEqual(Buffer.from(a), Buffer.from(b));
export const mac = (key: Uint8Array, value: string) =>
  createHmac("sha256", key)
    .update(value)
    .digest()
    .subarray(0, 24)
    .toString("base64url");

export function seal(key: Uint8Array) {
  const secret = randomBytes(32),
    hash = "0x" + digest(secret),
    iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(hash));
  const body = Buffer.concat([cipher.update(secret), cipher.final()]);
  return { hash, sealed: Buffer.concat([iv, cipher.getAuthTag(), body]) };
}
export function unseal(key: Uint8Array, hash: string, data: Uint8Array) {
  const cipher = createDecipheriv("aes-256-gcm", key, data.subarray(0, 12));
  cipher.setAAD(Buffer.from(hash));
  cipher.setAuthTag(data.subarray(12, 28));
  return (
    "0x" +
    Buffer.concat([cipher.update(data.subarray(28)), cipher.final()]).toString(
      "hex",
    )
  );
}
