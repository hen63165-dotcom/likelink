// 📡 The antenna (the owner, 16.12: "every check becomes a live antenna feeding data nobody else has into the API").
//
// A creator pastes their OWN store link (their affiliate link) and gets a short link on LikeLink's address. A buyer's
// press goes through LikeLink for an instant and lands on EXACTLY the link the creator pasted: the store, the item and
// the creator's own affiliate parameters are never read, rewritten or replaced (a test pins it). What stays is one
// anonymous count: this link was pressed today by this many different visitors. No address, no cookie, no name.
// The counts of every link of the same item add up to a signal no scraper sees: real buyers pressing it in closed
// channels (Telegram, WhatsApp, stories) before any ad or search shows it.
//
// Pure: no network, no clock, no storage.
export const ANTENNA = Object.freeze({
  maxLinks: 20_000,        // links kept on the server-only key (oldest leave first)
  keepDays: 30,            // daily counts kept for 30 days
  perLinkVisitors: 2_000,  // distinct visitors remembered per link per day (a bound on the key)
  maxUrl: 1_000,
  codeLength: 8,
});

// Only store addresses (never any website): a short link on LikeLink can never point anywhere else.
const STORE_HOSTS = [
  "aliexpress.com", "aliexpress.us", "aliexpress.ru", "s.click.aliexpress.com", "a.aliexpress.com",
  "amazon.com", "amazon.co.uk", "amazon.de", "amazon.fr", "amazon.it", "amazon.es", "amazon.ca", "amazon.com.au", "amazon.co.jp", "amzn.to", "a.co",
  "temu.com", "temu.to", "shein.com", "shein.top", "ebay.com", "ebay.co.uk", "etsy.com", "walmart.com", "iherb.com",
];
const hostAllowed = (host) => STORE_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));

/** The link exactly as the creator pasted it (trimmed), when it is an https store address; else null. */
export function targetOf(raw) {
  const s = String(raw || "").trim();
  if (!s || s.length > ANTENNA.maxUrl || /\s/.test(s)) return null;
  let u;
  try { u = new URL(s); } catch { return null; }
  if (u.protocol !== "https:" || u.username || u.password || u.port) return null;
  if (!hostAllowed(u.hostname.toLowerCase())) return null;
  return s;
}

/** The AliExpress item number the link names in its own path, when it does (a short s.click link names none). */
export function itemOf(link) {
  try {
    const u = new URL(String(link || ""));
    const m = /\/item\/(?:[^/]*\D)?(\d{9,20})\.html/.exec(u.pathname) || /^\/i\/(\d{9,20})\.html/.exec(u.pathname);
    return m && /aliexpress\./.test(u.hostname) ? m[1] : null;
  } catch { return null; }
}

export const CODE = /^[A-Za-z0-9]{8}$/;
/** A code from 8 random bytes (the caller passes the bytes, so this stays pure and testable). */
export function codeFrom(bytes) {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  return Array.from(bytes || [], (b) => abc[b % abc.length]).join("").slice(0, ANTENNA.codeLength);
}

/** The links map after one new link; the oldest leave beyond the bound. */
export function addLink(store, code, link) {
  const base = store && typeof store === "object" && store.links && typeof store.links === "object" ? store : { v: 1, links: {} };
  if (!CODE.test(code) || base.links[code]) return { store: base, added: false };
  const links = { ...base.links, [code]: link };
  const codes = Object.keys(links);
  if (codes.length > ANTENNA.maxLinks) {
    codes.sort((a, b) => String(links[a].at).localeCompare(String(links[b].at)));
    for (const c of codes.slice(0, codes.length - ANTENNA.maxLinks)) delete links[c];
  }
  return { store: { v: 1, links }, added: true };
}

/** One day's press ledger after a press: a visitor counts once per link per day. */
export function addPress(day, { code, visitor }) {
  const base = day && typeof day === "object" && day.codes && typeof day.codes === "object" ? day : { codes: {} };
  if (!CODE.test(code) || !/^[0-9a-f]{24}$/.test(String(visitor || ""))) return { day: base, counted: false };
  const cur = base.codes[code] || { n: 0, v: [] };
  if (cur.v.includes(visitor)) return { day: base, counted: false };
  const v = [...cur.v, visitor].slice(-ANTENNA.perLinkVisitors);
  return { day: { codes: { ...base.codes, [code]: { n: cur.n + 1, v } } }, counted: true };
}

/** A link's own counts for its creator: presses per day (distinct visitors), never who. */
export function linkStats(code, days = {}) {
  const rows = Object.entries(days || {}).filter(([d]) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort(([a], [b]) => (a < b ? 1 : -1))
    .map(([d, led]) => [d, Number(led?.codes?.[code]?.n) || 0]);
  return { code, total: rows.reduce((s, [, n]) => s + n, 0), days: rows.filter(([, n]) => n > 0).map(([d, n]) => ({ d, n })) };
}

/**
 * The buyer-click signal: per item, the distinct presses over the given days and how many different links carried
 * them (one creator's link alone is one channel; several links mean several channels). Anonymous counts only.
 */
export function clickSignal(links = {}, days = {}, { minPresses = 1 } = {}) {
  const per = {};
  for (const led of Object.values(days || {})) {
    for (const [code, c] of Object.entries(led?.codes || {})) {
      const item = links[code]?.item;
      if (!item) continue;
      const p = (per[item] ||= { item, presses: 0, links: new Set() });
      p.presses += Number(c?.n) || 0;
      p.links.add(code);
    }
  }
  return Object.values(per).filter((p) => p.presses >= minPresses).map((p) => ({ item: p.item, presses: p.presses, links: p.links.size }))
    .sort((a, b) => b.presses - a.presses || b.links - a.links || (a.item < b.item ? -1 : 1));
}

/** The line a creator may paste under the link: what IS only, the check's own day. */
export function badgeLine({ verdict = null, dayHe = "" } = {}) {
  const base = "🔎 נבדק בראדאר של LikeLink";
  const what = verdict === "REAL_LOW" || verdict === "LOWER" ? "מחיר מתחת למחיר הרגיל שהראדאר רשם"
    : verdict === "SAME" ? "המחיר הרגיל שהראדאר רשם" : null;
  return [base, what, dayHe ? `(${dayHe})` : null].filter(Boolean).join(" · ");
}
