// The watch list in the browser (api/_utils/watchHandler.mjs, src/lib/growth/watchlist.js): the device's own secret,
// made here once and kept here (localStorage); the server keeps only a hash of it. No e-mail, no password.
const KEY = "ll.watch.device";

export function deviceSecret() {
  try {
    const had = localStorage.getItem(KEY);
    if (had && /^[A-Za-z0-9_-]{32,128}$/.test(had)) return had;
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    const made = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    localStorage.setItem(KEY, made);
    return made;
  } catch {
    return null;
  }
}

async function call(op, { method = "GET", body = null } = {}) {
  const secret = deviceSecret();
  if (!secret) return { ok: false, error: "storage_blocked" };
  const res = await fetch(`/api/store?mode=watch&op=${op}`, {
    method,
    headers: { accept: "application/json", "x-watch": secret, ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  }).catch(() => null);
  if (!res) return { ok: false, error: "network" };
  return res.json().catch(() => ({ ok: false, error: `http_${res.status}` }));
}

export const watchList = () => call("list");
export const watchAdd = (item) => call("add", { method: "POST", body: { itemId: item.id, title: item.title || "", image: item.image || null, country: item.country || "IL" } });
export const watchRemove = (key) => call("remove", { method: "POST", body: { key, itemId: String(key || "").split("|")[0] } });

/** The country whose price the person follows: her own last choice, else her browser's region, else Israel. */
const COUNTRY_KEY = "ll.watch.country";
export function savedCountry(known = []) {
  try {
    const had = localStorage.getItem(COUNTRY_KEY);
    if (had && known.includes(had)) return had;
    const region = String(new Intl.Locale(navigator.language || "he-IL").maximize().region || "");
    return known.includes(region) ? region : "IL";
  } catch {
    return "IL";
  }
}
export function saveCountry(c) {
  try { localStorage.setItem(COUNTRY_KEY, c); } catch { /* the choice stays for this visit */ }
}

/** Turns on this phone's alerts (the site's own service worker and VAPID key). */
export async function watchAlertsOn() {
  try {
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || typeof Notification === "undefined") return { ok: false, error: "unsupported" };
    const permission = await Notification.requestPermission();
    if (permission !== "granted") return { ok: false, error: permission };
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      const { publicKey } = await fetch("/api/push?publicKey=1").then((r) => r.json());
      if (!publicKey) return { ok: false, error: "no_key" };
      const raw = atob(publicKey.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (publicKey.length % 4)) % 4));
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(raw, (c) => c.charCodeAt(0)) });
    }
    return call("subscribe", { method: "POST", body: { subscription: sub.toJSON() } });
  } catch (e) {
    return { ok: false, error: String(e?.message || e) };
  }
}
