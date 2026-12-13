// The memory's file format (pure but for node:crypto and zlib): JSON → gzip → AES-256-GCM, the key stretched by
// scrypt with a random salt in the file. "LLPM1" | salt 16 | iv 12 | tag 16 | ciphertext. The files are private:
// they sit on a release as the radar's own state does, readable only with the key.
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";

const MAGIC = Buffer.from("LLPM1");
const keyOf = (secret, salt) => scryptSync(`product-memory|${secret}`, salt, 32, { N: 2 ** 15, r: 8, p: 1, maxmem: 128 * 1024 * 1024 });

export function seal(value, secret) {
  if (!secret || String(secret).length < 8) throw new Error("memory_key_missing");
  const salt = randomBytes(16), iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", keyOf(secret, salt), iv);
  const body = Buffer.concat([c.update(gzipSync(Buffer.from(JSON.stringify(value)))), c.final()]);
  return Buffer.concat([MAGIC, salt, iv, c.getAuthTag(), body]);
}

export function open(buf, secret) {
  if (!Buffer.isBuffer(buf) || buf.length < 49 || !buf.subarray(0, 5).equals(MAGIC)) throw new Error("memory_file_not_recognised");
  const salt = buf.subarray(5, 21), iv = buf.subarray(21, 33), tag = buf.subarray(33, 49);
  const d = createDecipheriv("aes-256-gcm", keyOf(secret, salt), iv);
  d.setAuthTag(tag);
  return JSON.parse(gunzipSync(Buffer.concat([d.update(buf.subarray(49)), d.final()])).toString("utf8"));
}
