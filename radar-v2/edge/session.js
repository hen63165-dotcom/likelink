// 🍪 Sessions for radar-v2: a signed value in an HttpOnly, Secure, SameSite=Strict cookie — never in
// the page's storage, never readable by a script. The owner's cookie lives 15 minutes from the last
// request (renewed on each one) and only on /api/v2/admin; a user's lives 30 days on /api/v2. The value
// is the payload and an HMAC (a key derived from the machine secret); "sign out everywhere" bumps the
// account's epoch so every older cookie stops working. Pure: the HMAC function is passed in.
import { b64u, fromB64u } from "./webauthn.js";

export const SESSION = Object.freeze({
  owner: { name: "ll2_owner", path: "/api/v2/admin", idleSec: 15 * 60 },
  user: { name: "ll2_user", path: "/api/v2", idleSec: 30 * 24 * 3600 },
});

const enc = new TextEncoder();
const dec = new TextDecoder();

/** A session value: base64url(JSON payload) + "." + base64url(HMAC of it). */
export async function makeSession(kind, { account = null, epoch = 0, now = Date.now() } = {}, hmac) {
  const spec = SESSION[kind];
  if (!spec) throw new Error("session_kind");
  const body = b64u(enc.encode(JSON.stringify({ k: kind, a: account, e: epoch, x: Math.floor(now / 1000) + spec.idleSec })));
  return `${body}.${b64u(await hmac(`session|${body}`))}`;
}

/** The session in a cookie value, or null (bad signature, expired, other kind, malformed). */
export async function readSession(value, kind, hmac, { now = Date.now() } = {}) {
  const m = /^([A-Za-z0-9_-]{10,600})\.([A-Za-z0-9_-]{20,90})$/.exec(String(value || ""));
  if (!m) return null;
  const expect = b64u(await hmac(`session|${m[1]}`));
  if (expect.length !== m[2].length) return null;
  let diff = 0;
  for (let i = 0; i < expect.length; i++) diff |= expect.charCodeAt(i) ^ m[2].charCodeAt(i);
  if (diff !== 0) return null;
  let p;
  try { p = JSON.parse(dec.decode(fromB64u(m[1]))); } catch { return null; }
  if (p?.k !== kind || !Number.isFinite(p.x) || p.x * 1000 <= now) return null;
  return { kind: p.k, account: p.a ?? null, epoch: Number(p.e) || 0, expires: p.x * 1000 };
}

export function setCookie(kind, value, { clear = false } = {}) {
  const s = SESSION[kind];
  return `${s.name}=${clear ? "" : value}; Path=${s.path}; Max-Age=${clear ? 0 : s.idleSec}; HttpOnly; Secure; SameSite=Strict`;
}

export function cookieOf(req, kind) {
  const name = SESSION[kind]?.name;
  for (const part of String(req.headers.get("cookie") || "").split(/;\s*/)) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i) === name) return part.slice(i + 1);
  }
  return null;
}
