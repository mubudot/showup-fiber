// Build-time replacement for runtime.ts in the disk sandbox only.
import initSqlJs, { type SqlJsStatic, type SqlValue } from "sql.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { hmac } from "@noble/hashes/hmac.js";
import {
  bytesToHex,
  hexToBytes,
  concatBytes,
  utf8ToBytes,
  randomBytes,
} from "@noble/hashes/utils.js";
import { gcm } from "@noble/ciphers/aes.js";
import { ed25519 } from "@noble/curves/ed25519.js";
import { checkpoints } from "../checkpoint.ts";

const base64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const urlToken = (bytes: Uint8Array) =>
  base64(bytes).replaceAll("+", "-").replaceAll("/", "_");
export function defaultRpc(): never {
  throw Error("No live RPC in the disk sandbox.");
}
export const engineKey = () => randomBytes(32);
export const token = () => urlToken(randomBytes(24));
export const digest = (value: string | Uint8Array) =>
  bytesToHex(sha256(typeof value === "string" ? utf8ToBytes(value) : value));
export const receiptHash = (proof: string) =>
  "0x" + digest(hexToBytes(proof.slice(2)));
export const equal = (a: string, b: string) => a === b;
export const mac = (key: Uint8Array, value: string) =>
  urlToken(hmac(sha256, key, utf8ToBytes(value)).slice(0, 24));
export function seal(key: Uint8Array) {
  const secret = randomBytes(32),
    hash = "0x" + digest(secret),
    iv = randomBytes(12);
  const bytes = gcm(key, iv, utf8ToBytes(hash)).encrypt(secret);
  return {
    hash,
    sealed: concatBytes(iv, bytes.slice(-16), bytes.slice(0, -16)),
  };
}
export function unseal(key: Uint8Array, hash: string, data: Uint8Array) {
  const cipher = gcm(key, data.slice(0, 12), utf8ToBytes(hash));
  return (
    "0x" +
    bytesToHex(cipher.decrypt(concatBytes(data.slice(28), data.slice(12, 28))))
  );
}
export function ledgerSigner() {
  // Ephemeral signer, never serialized. Web Crypto independently verifies the SPKI.
  const seed = randomBytes(32);
  const spki = concatBytes(
    hexToBytes("302a300506032b6570032100"),
    ed25519.getPublicKey(seed),
  );
  return checkpoints(base64(spki), (message) =>
    base64(ed25519.sign(utf8ToBytes(message), seed)),
  );
}

let sql: SqlJsStatic;
export async function initDatabase(wasmBinary: ArrayBuffer) {
  sql = await initSqlJs({ wasmBinary });
}

// Adapt only the synchronous SQL operations used by Engine. Every prepared
// statement is freed before returning, including on a constraint failure.
export function database() {
  const db = new sql.Database();
  return {
    exec: (query: string) => db.exec(query),
    prepare(query: string) {
      function read(values: SqlValue[], first = false) {
        const stmt = db.prepare(query);
        try {
          stmt.bind(values);
          const rows = [];
          while (stmt.step()) {
            rows.push(stmt.getAsObject());
            if (first) break;
          }
          return rows;
        } finally {
          stmt.free();
        }
      }
      return {
        all: (...values: SqlValue[]) => read(values),
        get: (...values: SqlValue[]) => read(values, true)[0],
        run(...values: SqlValue[]) {
          db.run(query, values);
          return {
            changes: db.getRowsModified(),
            lastInsertRowid: db.exec("SELECT last_insert_rowid()")[0]
              .values[0][0],
          };
        },
      };
    },
  };
}
