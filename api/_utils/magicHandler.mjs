// /api/store?mode=magic&u=<pasted link or shared text> — "כפתור הקסם" (/magic).
// /api/store?mode=magic&link=<a short link>               — the name a short or shared link hides (amzn.to,
//   temu.to, s.shein.com…: SHORT_HOSTS in src/lib/v2/trapCheck.js; the owner, 1.12: "every link, from anywhere"):
//   only those hosts are asked, robots.txt first, one hop at a time with redirect: "manual"; only the redirect's
//   address is read (never a page), and the product words it names, or its AliExpress item, are answered.
// /api/store?mode=magic&name=<a product's name>          — the hype meter for the name itself (the owner, 1.12: "what
//   the radar says is really what happens"): typed words, or the words a link's own address names, become the
//   name's short product phrase (`namePhrase`; Hebrew through the find dictionary, only when every word is known) and
//   that phrase is measured — AliExpress's listings for it and Google's US suggestions — never another product's.
// /api/store?mode=magic&q=<Hebrew words>                 — "מצאי לי באלי" (src/lib/growth/findOnAli.js):
//   product.query on the owner's account (ILS, ship to IL, her tracking id), at
//   most two keyword attempts, only items that pass FIND_RULES, never a number
//   that chose them.
// Dispatched from api/store.mjs (12-function limit). Public, GET only, read-only:
// nothing is written anywhere. The rules live in src/lib/growth/magic.js.
//
//   1. the first address in what was pasted; only AliExpress addresses are read;
//   2. the store item it opens: named in the address, or in at most 3 redirect
//      answers that are read but never followed outside AliExpress;
//   3. the store's own facts from the owner's affiliate account
//      (productdetail.get, ILS, shipping to Israel) — never the store's page,
//      which answers servers with a slider check;
//   4. the buy link: a creator's link is kept; otherwise LikeLink2's own tracked
//      link (the same answer's promotion_link, else link.generate).
//
// A burst brake per IP (in memory, per instance) and a short cache per item keep
// the owner's API quota for people, not scripts. Credential names never reach the
// answer.
import { jsonCors, isApprovedOrigin } from "./cors.js";
import { aeBanSeconds, aeCall, aeEnv, aeErrorCode, aeStatus } from "./aliexpressAffiliate.mjs";
import { classifyAgent, clientIp, createRateLimiter } from "./botGuard.mjs";
import { brandTitle, firstLink, isCreatorLink, isStoreLink, itemIdIn, magicReport, storePage } from "../../src/lib/growth/magic.js";
import { guessCategory, hasBrandName, isNotListedKind } from "../../src/lib/growth/deals.js";
import { moreBrandName } from "../../src/lib/growth/storeGate.js";
import { shopResults, comparisonAttempts } from "../../src/lib/growth/shopAlternatives.js";
import { findAttempts, parseFind } from "../../src/lib/growth/findOnAli.js";
import { hypeOf, hypePhrase, measuredNumber, phraseCandidates, identityOf } from "../../src/lib/growth/hypeMeter.js";
import { SUGGEST_HOST, SUGGEST_PATH, parseSuggest, robotsAllows, suggestUrl } from "../../src/lib/growth/israelGap.js";
import { linkWords } from "../../src/lib/v2/trapCheck.js";

const arr = (v) => (Array.isArray(v) ? v : []);
const header = (req, name) => {
  const h = req?.headers || {};
  return (typeof h.get === "function" ? h.get(name) : h[name] || h[name.toLowerCase()]) || "";
};
const OWN_LINK = /^https:\/\/s\.click\.aliexpress\.com\/\S+$/;
const CACHE_MS = 30 * 60_000;
const CACHE_MAX = 400;

/**
 * Why the store gave nothing, in words the page can say: a frequency ban is
 * "busy, try in a minute", never "this product does not exist". `code` is the
 * store's own short code (aeErrorCode: never a key or a signature).
 */
function storeFailure(err) {
  const busy = aeBanSeconds(err) !== null;
  return { ok: false, reason: busy ? "store_busy" : "store_not_returned", code: aeErrorCode(err) };
}

/**
 * The store item a pasted link opens, and whether the link is already someone's
 * affiliate link. Redirects are read one hop at a time (redirect: "manual"),
 * only while they stay on AliExpress.
 */
export async function resolveMagicLink(link, { fetchImpl = globalThis.fetch, hops = 3 } = {}) {
  let current;
  try { current = new URL(String(link || "").trim()); } catch { return { itemId: "", creator: false }; }
  if (current.protocol === "http:") current.protocol = "https:";
  let creator = isCreatorLink(current.href);
  let itemId = itemIdIn(current.href);
  for (let i = 0; !itemId && i < hops && isStoreLink(current.href); i += 1) {
    let res;
    try {
      res = await fetchImpl(current.href, { redirect: "manual", signal: AbortSignal.timeout(8000), headers: { "user-agent": "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36", accept: "text/html,*/*;q=0.8" } });
    } catch {
      break;
    }
    const where = res.headers?.get?.("location") || "";
    if (!where) {
      const body = await res.text().catch(() => "");
      itemId = itemIdIn(String(body).slice(0, 20_000));
      break;
    }
    let next;
    try { next = new URL(where, current); } catch { break; }
    if (isCreatorLink(next.href)) creator = true;
    itemId = itemIdIn(next.href);
    current = next;
  }
  return { itemId, creator };
}

/**
 * The product a short or shared link hides (pure but for fetchImpl): only a SHORT_HOSTS address is ever asked, each
 * host's robots.txt first (`robotsOk`), one hop at a time with redirect: "manual", and only the Location header is
 * read — never a page body, never the address it ends at. Answers { ok, ali } for an AliExpress item, { ok, words,
 * host } when the final address names the product, else { ok: false, reason: "no_name" | "robots" }.
 */
export async function resolveShortLink(link, { fetchImpl = globalThis.fetch, hops = 3, robotsOk = async () => true } = {}) {
  let cur;
  try { cur = new URL(String(link || "").trim()); } catch { return { ok: false, reason: "no_name" }; }
  if (cur.protocol === "http:") cur.protocol = "https:";
  for (let i = 0; i < hops && linkWords(cur.href).kind === "short"; i += 1) {
    if (!(await robotsOk(cur))) return { ok: false, reason: "robots" };
    let res;
    try {
      res = await fetchImpl(cur.href, { redirect: "manual", signal: AbortSignal.timeout(6000), headers: { "user-agent": "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36", accept: "text/html,*/*;q=0.8" } });
    } catch { return { ok: false, reason: "no_name" }; }
    try { await res.body?.cancel?.(); } catch { /* nothing to read */ }
    const where = res.headers?.get?.("location") || "";
    if (!where) return { ok: false, reason: "no_name" };
    try { cur = new URL(where, cur); } catch { return { ok: false, reason: "no_name" }; }
  }
  // An address on a bare IP or an internal name is no store (it is never asked either: only short hosts are).
  if (/^(?:\d{1,3}(?:\.\d{1,3}){3}|\[.*\]|localhost)$/i.test(cur.hostname) || !cur.hostname.includes(".")) return { ok: false, reason: "no_name" };
  const item = isStoreLink(cur.href) ? itemIdIn(cur.href) : "";
  if (item) return { ok: true, ali: `https://www.aliexpress.com/item/${item}.html` };
  const lw = linkWords(cur.href);
  if (lw.kind === "words") return { ok: true, words: lw.words, host: lw.host };
  return { ok: false, reason: "no_name", host: lw.host };
}

/** The owner's own tracked link for a store item (link.generate), "" when the store gives none. */
async function ownLinkFor(itemId, { env, fetchImpl, now, sleep }) {
  try {
    const json = await aeCall("aliexpress.affiliate.link.generate", {
      tracking_id: env.ALIEXPRESS_TRACKING_ID, promotion_link_type: "0", source_values: storePage(itemId),
    }, { env, fetchImpl, now, sleep });
    const links = arr(json?.aliexpress_affiliate_link_generate_response?.resp_result?.result?.promotion_links?.promotion_link);
    const link = String(links[0]?.promotion_link || "");
    return OWN_LINK.test(link) ? link : "";
  } catch {
    return "";
  }
}

/**
 * מד ההייפ (hypeMeter.js): the item's English title (productdetail.get, EN) gives its two-word phrase;
 * the store counts the listings for it, and Google's public US suggestions show whether people add
 * "tiktok"/"viral"/"amazon". Google's robots.txt is read once a day per instance; a disallow or an
 * error means no suggestion read (the meter then says it is still measuring, never a guess).
 */
let robotsDay = { day: "", ok: false };
async function suggestionsFor(phrase, { fetchImpl, now }) {
  const day = new Date(now).toISOString().slice(0, 10);
  if (robotsDay.day !== day) {
    try {
      const r = await fetchImpl(`${SUGGEST_HOST}/robots.txt`, { signal: AbortSignal.timeout(6000) });
      robotsDay = { day, ok: robotsAllows(r.status, r.status === 200 ? await r.text() : "", SUGGEST_PATH) };
    } catch { robotsDay = { day, ok: false }; }
  }
  if (!robotsDay.ok) return null;
  try {
    const r = await fetchImpl(suggestUrl(phrase, { hl: "en", gl: "us" }), { signal: AbortSignal.timeout(6000) });
    return r.status === 200 ? parseSuggest(await r.text()) : null;
  } catch { return null; }
}
export async function measureHype(itemId, x, { env, fetchImpl, now, sleep }) {
  let candidates = [];
  let item = {};
  try {
    const en = await aeCall("aliexpress.affiliate.productdetail.get", { product_ids: itemId, target_currency: "USD", target_language: "EN", country: "IL", tracking_id: env.ALIEXPRESS_TRACKING_ID }, { env, fetchImpl, now, sleep });
    const p = arr(en?.aliexpress_affiliate_productdetail_get_response?.resp_result?.result?.products?.product).find((y) => String(y?.product_id) === itemId);
    candidates = p ? phraseCandidates(String(p.product_title || "")) : [];
    item = { c1: String(p?.first_level_category_id || ""), c2: String(p?.second_level_category_id || "") };
  } catch { candidates = []; }
  // Which name is this item's? Each candidate (the most specific first, three at most) is asked once, and the
  // first whose results sit mostly in the item's own store category is the one measured. When none does, the
  // answer says so (OTHER_KIND) instead of reporting another product's count as this one's.
  let phrase = null, listings = null, identity = null;
  for (const cand of candidates) {
    let count = null, id = { state: "NOT_CHECKED", same: null, of: null, by: null };
    try {
      const q = await aeCall("aliexpress.affiliate.product.query", { keywords: cand, tracking_id: env.ALIEXPRESS_TRACKING_ID, target_currency: "ILS", target_language: "EN", ship_to_country: "IL", page_size: "20" }, { env, fetchImpl, now, sleep });
      const rr = q?.aliexpress_affiliate_product_query_response?.resp_result;
      if (Number(rr?.resp_code) === 200) {
        count = measuredNumber(rr.result?.total_record_count);
        id = identityOf(item, arr(rr.result?.products?.product).map((y) => ({ c1: String(y?.first_level_category_id || ""), c2: String(y?.second_level_category_id || "") })));
      }
    } catch { count = null; }
    phrase = cand; listings = count; identity = id;
    if (id.state === "CONFIRMED") break;
  }
  const suggestions = phrase && identity?.state !== "OTHER_KIND" ? await suggestionsFor(phrase, { fetchImpl, now }) : null;
  // A missing order count stays missing (Number(null) is 0: it would read as a measured zero).
  const h = hypeOf({ phrase, suggestions, listings, orders: measuredNumber(x?.lastest_volume), identity });
  // Only what the page prints: the level, its words, the phrase, the networks and the listings count.
  return { level: h.level, he: h.he, en: h.en, hint: h.hint, phrase: h.phrase, buzz: h.buzz, listings: h.listings, demand: h.demand, identity: h.identity || identity || null, lines: h.lines, evidence: h.evidence, method: h.method, line: h.line, measuredAt: new Date(now).toISOString() };
}

/**
 * The short product phrase a typed name or a link's words stand for (pure): English words as they are, Hebrew only
 * when the find dictionary knows every word (an unknown word is never guessed); the phrase the hype meter reads
 * (`hypePhrase`, Hebrew order tried reversed first: "עגילי זהב" → "gold earrings"), a single word of 4+ letters
 * alone, else the first two words. null when nothing can be said for sure.
 */
export function namePhrase(text) {
  const t = String(text || "").replace(/\s+/g, " ").trim().slice(0, 120);
  if (!t) return null;
  const hebrew = /[\u05d0-\u05ea]/.test(t);
  let en;
  if (!hebrew && /[a-z]/i.test(t)) en = t.toLowerCase().replace(/[^a-z\s'-]/g, " ").replace(/\s+/g, " ").trim();
  else {
    const parsed = parseFind(t);
    if (!parsed.complete || !parsed.en) return null;
    en = parsed.en;
  }
  const words = en.split(" ").filter((w) => w.length >= 2).slice(0, 8);
  if (!words.length) return null;
  if (words.length === 1) return words[0].length >= 4 ? words[0] : null;
  const tries = hebrew ? [[...words].reverse(), words] : [words, [...words].reverse()];
  for (const w of tries) { const ph = hypePhrase(w.join(" ")); if (ph) return ph; }
  return hebrew ? [...words].reverse().slice(0, 2).join(" ") : words.slice(0, 2).join(" ");
}

/** The hype meter for a name's own phrase: listings and buzz measured; buyers are an item's, so they stay unsaid. */
export async function measureName(phrase, { env, fetchImpl, now, sleep }) {
  let listings = null;
  try {
    const q = await aeCall("aliexpress.affiliate.product.query", { keywords: phrase, tracking_id: env.ALIEXPRESS_TRACKING_ID, target_currency: "ILS", target_language: "EN", ship_to_country: "IL", page_size: "1" }, { env, fetchImpl, now, sleep });
    const rr = q?.aliexpress_affiliate_product_query_response?.resp_result;
    if (Number(rr?.resp_code) === 200) listings = measuredNumber(rr.result?.total_record_count);
  } catch { listings = null; }
  const suggestions = await suggestionsFor(phrase, { fetchImpl, now });
  const h = hypeOf({ phrase, suggestions, listings, orders: null });
  // Without an item, QUIET would say "few buyers", which nothing measured: the name's own level is FEW (few sellers).
  const level = h.level === "QUIET" || h.level === "EARLY" ? "FEW" : h.level;
  return { level, phrase: h.phrase, buzz: h.buzz, listings: h.listings, demand: "NOT_MEASURED", lines: h.lines, evidence: h.evidence, method: h.method, line: h.line, measuredAt: new Date(now).toISOString(), of: "name" };
}

export function createMagicHandler({ env: rawEnv, fetchImpl = globalThis.fetch, now = () => Date.now(), limiter = createRateLimiter({ windowMs: 60_000, max: 10 }), cache = new Map(), sleep } = {}) {
  const readEnv = () => aeEnv(rawEnv || process.env);
  const cached = (key) => {
    const hit = cache.get(key);
    if (!hit || now() - hit.at > CACHE_MS) { cache.delete(key); return null; }
    return hit.value;
  };
  const remember = (key, value) => {
    cache.set(key, { at: now(), value });
    if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
  };
  // Each short-link host's robots.txt, read once a day per instance (a disallow, or an unreadable file, closes it).
  const robotsByHost = new Map();
  async function shortRobots(u) {
    const day = new Date(now()).toISOString().slice(0, 10);
    const hit = robotsByHost.get(u.host);
    let rules = hit && hit.day === day ? hit : null;
    if (!rules) {
      try {
        // RFC 9309: the rules file's redirects are followed; a 4xx means no rules; a 5xx or no answer closes the host.
        const r = await fetchImpl(`https://${u.host}/robots.txt`, { signal: AbortSignal.timeout(5000) });
        const status = r.status >= 400 && r.status < 500 && r.status !== 429 ? 404 : r.status;
        const type = String(r.headers?.get?.("content-type") || "");
        const text = status === 200 ? (await r.text()).slice(0, 100_000) : "";
        if (status !== 200) { try { await r.body?.cancel?.(); } catch { /* nothing to read */ } }
        // A web page where the rules file should be is no rules file (an HTML 200 is read as none: open).
        rules = status === 200 && /html/i.test(type) && /<html|<!doctype/i.test(text) ? { day, status: 404, text: "" } : { day, status, text };
      } catch { rules = { day, status: 0, text: "" }; }
      robotsByHost.set(u.host, rules);
      if (robotsByHost.size > 64) robotsByHost.delete(robotsByHost.keys().next().value);
    }
    return robotsAllows(rules.status, rules.text, u.pathname || "/");
  }

  // "מצאי לי באלי": Hebrew words → the store's items that pass the site's rules.
  async function find(req, res, url, json) {
    const parsed = parseFind(url.searchParams.get("q") || "");
    const compare = url.searchParams.get("compare")==="1";
    const attempts = compare ? comparisonAttempts(parsed.text, findAttempts(parsed)) : findAttempts(parsed);
    if (!attempts.length) return json({ ok: false, reason: "no_words" });
    const env = readEnv();
    if (!aeStatus(env).configured) return json({ ok: false, reason: "store_connection_required" });
    const verdict = limiter(`find|${clientIp(req)}`);
    if (!verdict.allowed) {
      res.setHeader?.("Retry-After", String(verdict.retryAfter || 60));
      return json({ ok: false, reason: "rate_limited", retryAfter: verdict.retryAfter }, 429);
    }
    const key = `find|${compare}|${parsed.text}|${attempts.map((a) => a.keywords).join("|")}|${parsed.maxPrice}|${parsed.kind}`;
    const hit = cached(key);
    if (hit) return json({ ok: true, ...hit });
    let last = { items: [], left: {} };
    let used = null;
    let failed = 0;
    let failure = null;
    for (const attempt of attempts) {
      try {
        const answer = await aeCall("aliexpress.affiliate.product.query", {
          keywords: attempt.keywords, tracking_id: env.ALIEXPRESS_TRACKING_ID, target_currency: "ILS", target_language: attempt.listingLanguage || "HE",
          ship_to_country: "IL", page_size: "50", sort: "LAST_VOLUME_DESC",
          // In the store's smallest unit; every item is checked against the budget again below.
          ...(parsed.maxPrice > 0 ? { max_sale_price: String(parsed.maxPrice * 100) } : {}),
        }, { env, fetchImpl, now: now(), sleep });
        const result = answer?.aliexpress_affiliate_product_query_response?.resp_result;
        if (Number(result?.resp_code) !== 200) { failed += 1; failure = { ok: false, reason: "store_not_returned", code: `resp_${Number(result?.resp_code) || "none"}` }; continue; }
        last = shopResults(arr(result?.result?.products?.product), { query:parsed.text, compare, maxPrice: parsed.maxPrice, kind: parsed.kind, now: now() });
        used = attempt;
        if (last.items.length) break;
      } catch (err) {
        failed += 1;
        failure = storeFailure(err);
      }
    }
    if (!used && failed) return json(failure || { ok: false, reason: "store_not_returned" });
    const body = { query: { text: parsed.text, maxPrice: parsed.maxPrice || null, asked: used?.lang || null, unknown: parsed.unknown }, items: last.items };
    remember(key, body);
    return json({ ok: true, ...body });
  }

  /** One pasted AliExpress link → { body } (the magic report, or why the store gave nothing). Shared with WhatsApp. */
  async function check(pasted) {
    const env = readEnv();
    if (!aeStatus(env).configured) return { body: { ok: false, reason: "store_connection_required" } };
    try {
      const linkKey = `link|${pasted}`;
      const resolved = cached(linkKey) || await resolveMagicLink(pasted, { fetchImpl });
      if (!resolved.itemId) return { body: { ok: false, reason: "no_item" } };
      remember(linkKey, resolved);

      const itemKey = `item|${resolved.itemId}`;
      let store = cached(itemKey);
      if (!store) {
        let answer;
        try {
          answer = await aeCall("aliexpress.affiliate.productdetail.get", {
            product_ids: resolved.itemId, target_currency: "ILS", target_language: "HE", country: "IL", tracking_id: env.ALIEXPRESS_TRACKING_ID,
          }, { env, fetchImpl, now: now(), sleep });
        } catch (err) {
          return { body: storeFailure(err) };
        }
        const result = answer?.aliexpress_affiliate_productdetail_get_response?.resp_result;
        if (Number(result?.resp_code) !== 200) return { body: { ok: false, reason: "store_not_returned", code: `resp_${Number(result?.resp_code) || "none"}` } };
        const x = arr(result?.result?.products?.product).find((p) => String(p?.product_id) === resolved.itemId);
        if (!x) return { body: { ok: false, reason: "store_not_returned", code: "not_in_answer" } };
        store = { x, ownLink: OWN_LINK.test(String(x.promotion_link || "")) ? String(x.promotion_link) : "" };
        remember(itemKey, store);
      }
      const title = String(store.x.product_title || "");
      // The frozen list first, then the names it lacks (storeGate.js moreBrandName: Bratz and more).
      const brand = hasBrandName(brandTitle(title)) || Boolean(moreBrandName(title));
      const notListed = isNotListedKind(title);
      // LikeLink2's own link only when it will be offered (a plain link, nothing to warn about).
      if (!resolved.creator && !brand && !notListed && !store.ownLink) {
        store = { ...store, ownLink: await ownLinkFor(resolved.itemId, { env, fetchImpl, now: now(), sleep }) };
        if (store.ownLink) remember(itemKey, store);
      }
      const report = magicReport({ x: store.x, category: guessCategory(store.x), pasted, creator: resolved.creator, ownLink: store.ownLink, brand, notListed, now: now() });
      return { body: { ok: true, report } };
    } catch (err) {
      return { body: storeFailure(err) };
    }
  }

  /**
   * מד ההייפ for one item (GET mode=magic&hype=<item id>, asked by the page right after the report,
   * so the check itself stays as fast as before). Measured at most once per item per cache period.
   */
  async function hypeFor(itemId) {
    const env = readEnv();
    if (!aeStatus(env).configured) return { ok: false, reason: "store_connection_required" };
    const hypeKey = `hype|${itemId}`;
    const hit = cached(hypeKey);
    if (hit) return { ok: true, hype: hit };
    let x = cached(`item|${itemId}`)?.x || null;
    if (!x) {
      try {
        const answer = await aeCall("aliexpress.affiliate.productdetail.get", { product_ids: itemId, target_currency: "ILS", target_language: "HE", country: "IL", tracking_id: env.ALIEXPRESS_TRACKING_ID }, { env, fetchImpl, now: now(), sleep });
        x = arr(answer?.aliexpress_affiliate_productdetail_get_response?.resp_result?.result?.products?.product).find((p) => String(p?.product_id) === itemId) || null;
      } catch (err) { return storeFailure(err); }
      if (!x) return { ok: false, reason: "store_not_returned", code: "not_in_answer" };
    }
    const hype = await measureHype(itemId, x, { env, fetchImpl, now: now(), sleep });
    if (hype.level !== "MEASURING") remember(hypeKey, hype);
    return { ok: true, hype };
  }

  async function handler(req, res) {
    const json = (obj, status = 200) => jsonCors(res, obj, status, req);
    if (req.method === "OPTIONS") return json({ ok: true });
    const origin = header(req, "origin");
    if (origin && !isApprovedOrigin(origin)) return json({ ok: false, error: "origin_not_allowed" }, 403);
    if (req.method !== "GET") return json({ ok: false, error: "method_not_allowed" }, 405);
    if (classifyAgent(header(req, "user-agent")) === "scraper") return json({ ok: false, error: "automated_client" }, 403);

    const url = new URL(req.url, "https://x");
    if (url.searchParams.has("q")) return find(req, res, url, json);
    if (url.searchParams.has("hype")) {
      const id = String(url.searchParams.get("hype") || "");
      if (!/^\d{6,20}$/.test(id)) return json({ ok: false, reason: "no_item" });
      const v = limiter(`hype|${clientIp(req)}`);
      if (!v.allowed) {
        res.setHeader?.("Retry-After", String(v.retryAfter || 60));
        return json({ ok: false, reason: "rate_limited", retryAfter: v.retryAfter }, 429);
      }
      // 📡 One anonymous demand line (src/lib/antenna/signals.js): this item was checked by a seller, now. Never who.
      try { await logSignal(id, now()); } catch { /* the answer never waits on the signal */ }
      return json(await hypeFor(id));
    }
    if (url.searchParams.has("name")) {
      const phrase = namePhrase(url.searchParams.get("name"));
      if (!phrase) return json({ ok: false, reason: "no_words" });
      const env = readEnv();
      if (!aeStatus(env).configured) return json({ ok: false, reason: "store_connection_required" });
      const key = `name|${phrase}`;
      const hit = cached(key);
      if (hit) return json({ ok: true, hype: hit });
      const v = limiter(`name|${clientIp(req)}`);
      if (!v.allowed) { res.setHeader?.("Retry-After", String(v.retryAfter || 60)); return json({ ok: false, reason: "rate_limited", retryAfter: v.retryAfter }, 429); }
      const hype = await measureName(phrase, { env, fetchImpl, now: now(), sleep });
      if (hype.level !== "MEASURING") remember(key, hype);
      return json({ ok: true, hype });
    }
    if (url.searchParams.has("link")) {
      const v = limiter(`link|${clientIp(req)}`);
      if (!v.allowed) { res.setHeader?.("Retry-After", String(v.retryAfter || 60)); return json({ ok: false, reason: "rate_limited", retryAfter: v.retryAfter }, 429); }
      const link = String(url.searchParams.get("link") || "").slice(0, 600);
      const key = `short|${link}`;
      const hit = cached(key);
      if (hit) return json(hit);
      const out = await resolveShortLink(link, { fetchImpl, robotsOk: shortRobots });
      if (out.ok) remember(key, out);
      return json(out);
    }
    const pasted = firstLink(url.searchParams.get("u") || "");
    if (!pasted) return json({ ok: false, reason: "no_link" });
    if (!isStoreLink(pasted)) return json({ ok: false, reason: "not_aliexpress" });

    if (!aeStatus(readEnv()).configured) return json({ ok: false, reason: "store_connection_required" });

    const verdict = limiter(`magic|${clientIp(req)}`);
    if (!verdict.allowed) {
      res.setHeader?.("Retry-After", String(verdict.retryAfter || 60));
      return json({ ok: false, reason: "rate_limited", retryAfter: verdict.retryAfter }, 429);
    }

    const out = await check(pasted);
    return json(out.body, out.status || 200);
  }
  handler.check = check;
  handler.hype = hypeFor;
  handler.findWords = async (q, who = "whatsapp") => {
    // The same "מצאי לי באלי" search, for WhatsApp: a fake GET carrying only the words.
    let out = null;
    await find({ headers: {}, socket: { remoteAddress: who } }, { setHeader() {} }, new URL(`https://x/?q=${encodeURIComponent(q)}`), (obj) => { out = obj; return obj; });
    return out;
  };
  return handler;
}

/** The seller-side demand signal, written compare-and-swap into the day's ledger; a failure changes nothing. */
async function logSignal(itemId, at) {
  const [{ kvReadVersioned, kvSwapVersioned }, { addCheck }, { israelDay }] = await Promise.all([import("../autopilot.mjs"), import("../../src/lib/antenna/signals.js"), import("../../src/lib/growth/clickLedger.js")]);
  const key = `antenna:checks:${israelDay(at)}`;
  for (let i = 0; i < 3; i++) {
    const cur = await kvReadVersioned(key);
    if (!cur?.ok) return;
    const next = addCheck(cur.value, { key: itemId, at, source: "web_seller" });
    if (!next || (await kvSwapVersioned(key, next, cur.version))) return;
  }
}

export default createMagicHandler();
