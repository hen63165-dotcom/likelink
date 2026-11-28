#!/usr/bin/env node
// 🔐 V2's own encrypted state (shadow mode). The releases are public, so every V2 state file goes to
// the `radar-v2` release (or `radar-v2-preview` from a branch) as ONE file, state-v2.enc, sealed
// the way V1 seals its own (AES-256-GCM, key stretched by scrypt with a random salt: V1's
// radar-state.mjs sealStrong/open, imported read only) but with V2's OWN key labels, so a V2 key
// never opens V1's state and V1's never opens V2's:
//   RADAR_V2_STATE_KEY (≥ 32 characters, the owner's GitHub secret) when it exists, else a key from
//   AUTOPILOT_SECRET under V2's own label. Unpack tries both, so the first run with the owner's key
//   moves the state over and nothing is lost. Never delete the owner's key once used.
// Public files (written by run.mjs, never encrypted): v2-ledger-public.json, v2-record-public.json.
//   node scripts/radar-v2/state.mjs pack <dir>   → <dir>/state-v2.enc
//   node scripts/radar-v2/state.mjs unpack <dir> ← <dir>/state-v2.enc (none: nothing to do)
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { open, sealStrong } from "../catalog/radar-state.mjs";

export const V2_STATE_FILE = "state-v2.enc";
export const V2_PUBLIC = Object.freeze(["v2-ledger-public.json", "v2-record-public.json"]);
export const V2_FILE = /^v2-[a-z0-9-]+\.json$/;

export function v2Keys(env = process.env) {
  const keys = [];
  const own = String(env.RADAR_V2_STATE_KEY || "").trim();
  if (own.length >= 32) keys.push({ id: "v2-state-key", key: createHash("sha256").update(`likelink-radar-v2-state|${own}`).digest() });
  if (env.AUTOPILOT_SECRET && String(env.AUTOPILOT_SECRET).length >= 8) keys.push({ id: "v2-machine", key: createHash("sha256").update(`likelink-radar-v2-state-machine|${env.AUTOPILOT_SECRET}`).digest() });
  if (!keys.length) throw new Error("V2 state key needs RADAR_V2_STATE_KEY or AUTOPILOT_SECRET");
  return keys;
}

export function packV2(dir, { env = process.env } = {}) {
  const { key, id } = v2Keys(env)[0];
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
