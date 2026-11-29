// 🔔 Web Push to the owner's own device, with no outside service (the owner, 29.11): VAPID keys made
// once by the function (the private half stored encrypted in v2_config), and a push with NO payload —
// the browser's push service learns nothing but "wake up"; the owner's service worker then reads the
// latest headline from /api/v2/push/latest with its own random token. The headline never names a
// person, an amount's payer or an address. Pure apart from crypto.subtle; `fetchImpl` is passed in.
import { b64u, fromB64u } from "./webauthn.js";

const enc = new TextEncoder();
const dec = new TextDecoder();

/** A new VAPID key pair: the public key as uncompressed P-256 (base64url) and the private one as JWK. */
export async function newVapid() {
  const k = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const pub = new Uint8Array(await crypto.subtle.exportKey("raw", k.publicKey));
  return { pub: b64u(pub), jwk: await crypto.subtle.exportKey("jwk", k.privateKey) };
}

/** AES-256-GCM with a key the caller derives (HKDF of the machine secret); the IV goes first. */
export async function seal(key, text) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(text)));
  const out = new Uint8Array(12 + ct.length); out.set(iv, 0); out.set(ct, 12);
  return b64u(out);
}
export async function open(key, sealed) {
  const b = fromB64u(sealed);
  return dec.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b.slice(0, 12) }, key, b.slice(12)));
}

/** The VAPID JWT (ES256) for one push service, valid 12 hours. */
export async function vapidJwt(endpoint, jwk, { sub = "https://likelink2.vercel.app", now = Date.now() } = {}) {
  const aud = new URL(endpoint).origin;
  const head = b64u(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const body = b64u(enc.encode(JSON.stringify({ aud, exp: Math.floor(now / 1000) + 12 * 3600, sub })));
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(`${head}.${body}`)));
  return `${head}.${body}.${b64u(sig)}`;
}

/** Wakes one subscription. Returns { ok, gone } (gone: the browser dropped it; delete the row). */
export async function wake(sub, vapid, fetchImpl = fetch) {
  const host = (() => { try { return new URL(sub.endpoint); } catch { return null; } })();
  if (!host || host.protocol !== "https:") return { ok: false, gone: true };
  const jwt = await vapidJwt(sub.endpoint, vapid.jwk);
  const r = await fetchImpl(sub.endpoint, { method: "POST", headers: { TTL: "86400", Urgency: "high", Authorization: `vapid t=${jwt}, k=${vapid.pub}`, "Content-Length": "0" } });
  return { ok: r.status >= 200 && r.status < 300, gone: r.status === 404 || r.status === 410, status: r.status };
}

/** A headline for the owner's device: short, a fixed kind, never a person. */
export const ALERTS = Object.freeze({
  payment: (tier) => ({ title: "תשלום חדש", body: `מנוי ${tier === "business" ? "Business" : "Pro"} שולם ונפתח.` }),
  cancel: () => ({ title: "מנוי בוטל", body: "הגישה נשארת עד סוף התקופה ששולמה." }),
  failed: () => ({ title: "חיוב נכשל", body: "PayPal דיווח על חיוב שלא עבר. הגישה הוקפאה." }),
  blocked: (what) => ({ title: "ניסיון גישה נבלם", body: `${what} נחסם ונרשם ביומן האבטחה.` }),
  isolated: (route) => ({ title: "נתיב הושהה", body: `בדיקת האבטחה השהתה את ${route} עד שתפעילי אותו מחדש.` }),
  test: () => ({ title: "התראות פעילות", body: "המכשיר הזה יקבל התראה על תשלום ועל אירוע אבטחה." }),
  digest: () => ({ title: "הדוח היומי מוכן", body: "הסיכום של אתמול נמצא בחדר הבקרה." }),
  creative: (d) => ({ title: "חבילת תוכן ממתינה לאישור", body: `החבילה של ${typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) ? `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}` : "היום"} מוכנה בחדר הבקרה: סרטון, קרוסלה ופוסטים, אחרי בדיקת האיכות.` }),
  nolock: (d, code) => ({ title: "NO-LOCK היום", body: `${typeof d === "string" ? `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}` : "היום"}: ${code === "stale_input" ? "הקלט של ריצת הבוקר לא היה עדכני" : "הקלט של ריצת הבוקר היה חלקי"}, ולכן היום נחתם בלי תחזיות. השרשרת נמשכת.` }),
});
