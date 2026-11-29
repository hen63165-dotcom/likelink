#!/usr/bin/env node
// 🔐 V2's own encrypted state (shadow mode). The releases are public, so every V2 state file goes to
// the `radar-v2` release (or `radar-v2-preview` from a branch) as ONE file, state-v2.enc, sealed
// the way V1 seals its own (AES-256-GCM, key stretched by scrypt with a random salt: V1's
// radar-state.mjs sealStrong/open, imported read only) but with V2's OWN key labels, so a V2 key
// never opens V1's state and V1's never opens V2's:
//   a key derived by HKDF-SHA256 from the machine secret the workflows already have (v2Keys below):
//   nothing to set up by hand. Unpack tries every key, old ones included, so nothing is lost.
// Public files (written by run.mjs, never encrypted): v2-ledger-public.json, v2-record-public.json.
//   node scripts/radar-v2/state.mjs pack <dir>   → <dir>/state-v2.enc
//   node scripts/radar-v2/state.mjs unpack <dir> ← <dir>/state-v2.enc (none: nothing to do)
import { createHash, hkdfSync } from "node:crypto";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { open, sealStrong } from "../catalog/radar-state.mjs";

export const V2_STATE_FILE = "state-v2.enc";
export const V2_PUBLIC = Object.freeze(["v2-ledger-public.json", "v2-record-public.json"]);
export const V2_FILE = /^v2-[a-z0-9-]+\.json$/;

// Zero manual secrets (the owner, 28.11): V2's state key is derived, never typed in — HKDF-SHA256
// (RFC 5869) over the machine secret the workflows already have (AUTOPILOT_SECRET), with V2's own salt
// and info, so it can never equal a key of V1's. state-v2.enc is public, and the machine secret is
// short, so sealStrong adds scrypt (64 MiB a guess) on top, as V1 does. An owner's RADAR_V2_STATE_KEY,
// if one is ever set, is used first; it is optional. Older V2 files (sha256 labels) still open.
export const V2_SALT = "likelink-radar-v2|state|2026-11-28";
const hkdf = (ikm, info) => Buffer.from(hkdfSync("sha256", Buffer.from(String(ikm), "utf8"), Buffer.from(V2_SALT, "utf8"), Buffer.from(info, "utf8"), 32));
export function v2Keys(env = process.env) {
  const keys = [];
  const own = String(env.RADAR_V2_STATE_KEY || "").trim();
  const machine = env.AUTOPILOT_SECRET && String(env.AUTOPILOT_SECRET).length >= 8 ? String(env.AUTOPILOT_SECRET) : null;
  if (own.length >= 32) keys.push({ id: "v2-own-hkdf", key: hkdf(own, "state-v2|owner") });
  if (machine) keys.push({ id: "v2-hkdf", key: hkdf(machine, "state-v2|machine") });
  // Legacy (28.11, before HKDF): open only, never written.
  if (own.length >= 32) keys.push({ id: "v2-state-key-legacy", legacy: true, key: createHash("sha256").update(`likelink-radar-v2-state|${own}`).digest() });
  if (machine) keys.push({ id: "v2-machine-legacy", legacy: true, key: createHash("sha256").update(`likelink-radar-v2-state-machine|${machine}`).digest() });
  if (!keys.length) throw new Error("V2 state key needs AUTOPILOT_SECRET");
  return keys;
}

export function packV2(dir, { env = process.env } = {}) {
  const { key, id } = v2Keys(env).find((k) => !k.legacy);
  const names = readdirSync(dir).filter((f) => V2_FILE.test(f) && !V2_PUBLIC.includes(f));
  const files = Object.fromEntries(names.map((f) => [f, readFileSync(join(dir, f), "utf8")]));
  const enc = sealStrong(files, key);
  const back = open(enc, key);
  if (Object.keys(back).length !== names.length || names.some((f) => back[f] !== files[f])) throw new Error("V2 state round trip failed");
  writeFileSync(join(dir, V2_STATE_FILE), enc);
  return { files: names.length, key: id };
}

export function unpackV2(dir, { env = process.env } = {}) {
  const p = join(dir, V2_STATE_FILE);
  if (!existsSync(p)) return { files: 0 };
  const buf = readFileSync(p);
  let last = null;
  for (const k of v2Keys(env)) {
    try {
      const files = open(buf, k.key);
      for (const [f, text] of Object.entries(files)) if (V2_FILE.test(f)) writeFileSync(join(dir, f), text);
      return { files: Object.keys(files).length, key: k.id };
    } catch (e) { last = e; }
  }
  throw last || new Error("no key opens the V2 state");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [cmd, dir = "v2-state"] = process.argv.slice(2);
  const out = cmd === "pack" ? packV2(dir) : cmd === "unpack" ? unpackV2(dir) : null;
  if (!out) { console.error("usage: state.mjs pack|unpack <dir>"); process.exit(2); }
  console.log(`radar v2 state ${cmd}: ${JSON.stringify(out)}`);
}
