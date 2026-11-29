// 🧬 The running code's own fingerprint: SHA-256 over the source text of everything every module of
// the function exports (functions by their own source, values by their content, keys sorted). Node and
// Deno both return a function's exact source text, so the same files give the same fingerprint in the
// tests, in the repository and in the deployed function — /api/v2/pulse shows it, the hourly sentinel
// compares it with the repository's, and a function that runs anything else is seen within the hour.
import * as account from "./account.js";
import * as backup from "./backup.js";
import * as channels from "./channels.js";
import * as core from "./core.js";
import * as evolve from "./evolve.js";
import * as feed from "./feed.js";
import * as geo from "./geo.js";
import * as io from "./io.js";
import * as owner from "./owner.js";
import * as paypal from "./paypal.js";
import * as pub from "./public.js";
import * as session from "./session.js";
import * as webauthn from "./webauthn.js";
import * as webpush from "./webpush.js";
import * as watch from "./watch.js";
import * as manifest from "./manifest.js";
import * as ledger from "../lib/ledger.js";
import * as config from "../lib/config.js";
import * as gate from "../lib/gate.js";
import * as creative from "./creative.js";
import * as cr from "../lib/creative.js";
import * as registry from "../lib/registry.js";
import * as merkle from "../lib/merkle.js";
import * as bundle from "../lib/bundle.js";
import * as seats from "./seats.js";

const MODULES = { account, backup, bundle, channels, config, core, cr, creative, evolve, feed, gate, geo, io, ledger, manifest, merkle, owner, paypal, pub, registry, seats, session, watch, webauthn, webpush };

export function serialize(v, depth = 0) {
  if (depth > 6) return "…";
  if (typeof v === "function") return `fn:${v.toString()}`;
  if (v instanceof RegExp) return `re:${String(v)}`;
  if (Array.isArray(v)) return `[${v.map((x) => serialize(x, depth + 1)).join(",")}]`;
  if (v && typeof v === "object") return `{${Object.keys(v).sort().map((k) => `${k}:${serialize(v[k], depth + 1)}`).join(",")}}`;
  return JSON.stringify(v ?? null);
}

let cached = null;
export async function codeFingerprint(sha256hex, modules = MODULES) {
  if (modules === MODULES && cached) return cached;
  const fp = (await sha256hex(serialize(modules))).slice(0, 16);
  if (modules === MODULES) cached = fp;
  return fp;
}
