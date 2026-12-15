// 📣 Radar V2's own feed (the owner, 29.11: "an autonomous engine that publishes cold, accurate,
// verified market updates from the radar's true events, to the live feed on the site and to the
// webhooks/RSS, running by itself 24/7 through Supabase Cron, on the channels V1 already uses").
// Every post is built from V2's own records only: a day the ledger sealed (how many claims, its root,
// its signature and Bitcoin timestamps) and the claims graded on their due day (hits of V2, the simple
// ranking and chance, misses included). No product is named before its reveal day, no number is
// invented, no exclamation mark, no hype word (skill-zero-hype-authority). Out: the site's feed
// (/api/v2/feed, /api/v2/feed.xml), the brand Telegram channel and the brand webhook V1 already uses
// (BRAND_TELEGRAM_BOT + BRAND_TELEGRAM_CHAT, BRAND_WEBHOOK_URL; a channel without its secrets is
// skipped and named). Nothing is sent on Saturday or on Friday from 15:00 (Israel time). The wording
// learns from real clicks on each post's own link: two variants per kind, chosen by Thompson sampling
// on clicks per post (Gamma-Poisson), never from a view count nobody measured.
import { SITE, config, cron, db, env, fail, out, post, setConfig, sha256hex, telegramCreds } from "./io.js";
import { rng } from "./core.js";
import { alert } from "./owner.js";
import { announce } from "./geo.js";
import { channelDetails, sendTo } from "./channels.js";
import { livePrefs } from "./evolve.js";
import { evidenceLive } from "./creative.js";
import { allRows, sheetLines, sheetOf } from "../../measures/v2.js";

export const FEED = Object.freeze({ keep: 60, perRun: 2, maxAttempts: 3, gradeDays: 3 });
export const CLICK_CHANNELS = Object.freeze(["web", "telegram", "bluesky", "mastodon", "threads", "youtube", "rss", "webhook", "instagram", "tiktok", "facebook", "whatsapp"]);
const WHO = Object.freeze({ v2: "רדאר V2", rank: "הדירוג הפשוט", random: "הגרלה", twin: "התאום" });
const WHO_EN = Object.freeze({ v2: "Radar V2", rank: "the simple ranking", random: "chance", twin: "the twin" });
const ORDER = ["v2", "rank", "random", "twin"];

export const heDate = (d) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`;
const short = (hex) => `${String(hex).slice(0, 8)}…${String(hex).slice(-8)}`;

/** Israel's quiet hours: Saturday, and Friday from 15:00. */
export function quietNow(now = Date.now()) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Jerusalem", weekday: "short", hour: "2-digit", hourCycle: "h23" }).formatToParts(new Date(now));
  const wd = parts.find((p) => p.type === "weekday")?.value;
  const h = Number(parts.find((p) => p.type === "hour")?.value);
  return wd === "Sat" || (wd === "Fri" && h >= 15);
}
export const israelDay = (now = Date.now()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(new Date(now));

/** The wording, two variants per kind. Each line is a fact from the record or a fixed rule. */
export const VARIANTS = Object.freeze({
  proof: Object.freeze([
    (x) => [`רדאר V2 · ${heDate(x.d)}`, `ננעלו מראש ${x.claims} תחזיות.`, `שורש היום: ${x.root}`, x.signed ? "חתום בחתימה הדיגיטלית של הרדאר." : null, x.bitcoin ? `נשלח ל־${x.bitcoin} יומני זמן של ביטקוין.` : null, "כל תחזית מקבלת ציון בפומבי ביום שנקבע לה, גם כשהיא מחטיאה.", `אימות: ${x.link}`],
    (x) => [`${heDate(x.d)} · ${x.claims} תחזיות חדשות נחתמו מראש ברדאר V2.`, "החתימה נבדקת בדפדפן, בלי לסמוך עלינו.", `שורש היום: ${x.root}`, `אימות: ${x.link}`],
  ]),
  log: Object.freeze([
    (x) => [`רדאר V2 · ציון ${x.h} ימים לתחזיות של ${heDate(x.d)}`, ...x.lines, "ההחטאות נשארות בספר.", `אימות: ${x.link}`],
    (x) => [`נבדקו היום ${x.graded} תחזיות שננעלו ב־${heDate(x.d)}, ${x.h} ימים קדימה.`, ...x.lines, `הספר המלא: ${x.link}`],
  ]),
});
const EN = Object.freeze({
  proof: (x) => [`Radar V2 · ${x.d}`, `${x.claims} forecasts sealed in advance.`, `Root: ${x.root}`, `Verify: ${x.link}`],
  log: (x) => [`Radar V2 · ${x.h}-day grades for ${x.d}`, ...x.linesEn, "Misses stay in the book.", `Verify: ${x.link}`],
});
const join = (lines) => lines.filter(Boolean).join("\n");

/** The post for the newest sealed day, or null. */
export function sealFacts(row) {
  if (!row || !/^\d{4}-\d{2}-\d{2}$/.test(String(row.d))) return null;
  const claims = Object.entries(row.books || {}).filter(([b]) => /^[gat]\d+$/.test(b)).reduce((s, [, x]) => s + (Number(x?.lines) || 0), 0);
  if (!claims) return null;
  return { id: `seal-${row.d.replace(/-/g, "")}`, angle: "proof", event_kind: "sealed_day", d: row.d, claims, root: short(row.root), signed: Boolean(row.sig?.b64), bitcoin: Array.isArray(row.ots) ? row.ots.length : 0 };
}

/** The graded claims per sealed day and horizon, counted by the one shared count (measures/v2.js sheetOf): growth per
 *  contender, V2's traps apart, UNREAD left out. 15.12: this used to put V2's growth and trap claims on one line
 *  ("7 of 16" on 12.12 at 3 days) while the proof page said growth 5 of 8 and traps 2 of 8. */
export function gradeFacts(rows = []) {
  const keys = new Map();
  for (const r of Array.isArray(rows) ? rows : []) {
    const p = r?.v2_predictions;
    if (!p || !ORDER.includes(p.contender) || r.result === "UNREAD") continue;
    keys.set(`${p.d}|${p.h}`, { d: p.d, h: Number(p.h) });
  }
  return [...keys.values()].map(({ d, h }) => ({ d, h, sheet: sheetOf(rows, { d, h }) }))
    .filter((x) => x.sheet.growth.v2?.closed || x.sheet.trap.closed)
    .sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : a.h - b.h))
    .map(({ d, h, sheet }) => {
      const { lines, linesEn } = sheetLines(sheet, { order: ORDER, who: WHO, whoEn: WHO_EN });
      const graded = ORDER.reduce((s, c) => s + (sheet.growth[c]?.closed || 0), 0) + sheet.trap.closed;
      return { id: `grade-${d.replace(/-/g, "")}-h${h}`, angle: "log", event_kind: "graded", d, h, graded, lines, linesEn };
    });
}

/** The outcome rows of the days some graded posts name (every page). */
async function rowsForPosts(posts) {
  const days = [...new Set((posts || []).map((p) => /^grade-(\d{4})(\d{2})(\d{2})-h\d+$/.exec(String(p?.id || ""))).filter(Boolean).map((m) => `${m[1]}-${m[2]}-${m[3]}`))];
  if (!days.length) return [];
  return allRows(db, `v2_outcomes?select=result,v2_predictions!inner(d,h,contender,kind)&v2_predictions.d=in.(${days.join(",")})&order=prediction_id.asc`);
}
/** Every graded post corrected by today's records; a failed read keeps the posts as stored. */
export async function corrected(posts) {
  try { const rows = await rowsForPosts(posts); return posts.map((p) => correctedPost(p, rows)); } catch { return posts; }
}

/** A graded post as every door shows it: its text rebuilt from today's records by the same count (the stored text of
 *  posts made before 15.12 mixed growth and traps). Its wording variant and link stay; nothing is stored. */
export function correctedPost(p, rows) {
  if (p?.event_kind !== "graded") return p;
  const m = /^grade-(\d{4})(\d{2})(\d{2})-h(\d+)$/.exec(String(p.id || ""));
  if (!m) return p;
  const f = gradeFacts(rows).find((x) => x.id === p.id);
  if (!f) return p;
  const t = render(f, Number.isInteger(p.variant) ? p.variant : 0);
  return { ...p, text_he: t.text_he, text_en: t.text_en };
}

// A Gamma(k, 1) draw for k ≥ 1 (Marsaglia–Tsang), enough for clicks + 1.
function gammaDraw(k, r) {
  const d = k - 1 / 3; const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    let x; let v;
    do { x = Math.sqrt(-2 * Math.log(r() || 1e-12)) * Math.cos(2 * Math.PI * r()); v = 1 + c * x; } while (v <= 0);
    v = v * v * v;
    const u = r();
    if (u < 1 - 0.0331 * x ** 4 || Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
  }
}
// The funnel's value of a post (the owner, 29.11: "Closed-Loop Revenue Attribution"): a person's click, a passkey
// sign-up it brought, and the shekels of the paid plans it brought, in click units. Wording that brings paying
// subscribers wins over wording that only brings clicks.
export const POST_VALUE = Object.freeze({ click: 1, signup: 25, ils: 0.2 });
export const postValue = (p) => Math.max(0, Number(p?.clicks) || 0) * POST_VALUE.click + Math.max(0, Number(p?.signups) || 0) * POST_VALUE.signup + Math.max(0, Number(p?.revenue) || 0) * POST_VALUE.ils;

/** The variant to use: value per post, Gamma(1 + value, 1 + posts) per variant; untried ones first. A wording the
 *  governed loop promoted (`prefer`, a signed live version in v2_brain_vault) is used 4 times in 5, and the bandit
 *  keeps exploring with the fifth. */
export function chooseVariant(stats = [], n = 2, r = Math.random, prefer = null) {
  const by = Array.from({ length: n }, (_, i) => ({ posts: 0, value: 0, i }));
  for (const s of stats) if (Number.isInteger(s?.variant) && by[s.variant]) { by[s.variant].posts += 1; by[s.variant].value += postValue(s); }
  const untried = by.filter((v) => v.posts === 0);
  if (untried.length) return untried[0].i;
  if (Number.isInteger(prefer) && by[prefer] && r() < 0.8) return prefer;
  let best = 0; let top = -1;
  for (const v of by) { const draw = gammaDraw(1 + v.value, r) / (1 + v.posts); if (draw > top) { top = draw; best = v.i; } }
  return best;
}

/** The text of a post (Hebrew and English) with its own tracked link. */
export function render(facts, variant) {
  const link = `${SITE}/api/v2/f/${facts.id}`;
  const x = { ...facts, link };
  const v = VARIANTS[facts.angle][variant] || VARIANTS[facts.angle][0];
  return { text_he: join(v(x)).slice(0, 3500), text_en: join(EN[facts.angle](x)).slice(0, 3500), link };
}

const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** The public Atom feed of the published posts. */
export function atom(posts = []) {
  const updated = posts[0]?.created_at || new Date(0).toISOString();
  const entries = posts.map((p) => `<entry><id>urn:likelink:radar-v2:${esc(p.id)}</id><title>${esc(String(p.text_he).split("\n")[0])}</title><updated>${esc(p.created_at)}</updated><link href="${esc(p.link ? `${p.link}?c=rss` : `${SITE}/v2`)}"/><content type="text">${esc(p.text_he)}</content></entry>`).join("");
  return `<?xml version="1.0" encoding="utf-8"?><feed xmlns="http://www.w3.org/2005/Atom" xml:lang="he"><id>${SITE}/v2</id><title>LikeLink · רדאר V2</title><subtitle>כל תחזית ננעלת מראש ומקבלת ציון בפומבי.</subtitle><link rel="self" href="${SITE}/api/v2/feed.xml"/><link rel="hub" href="https://pubsubhubbub.appspot.com/"/><link href="${SITE}/v2"/><updated>${esc(updated)}</updated>${entries}</feed>`;
}

// The schedule's own key: a random token made inside the database (Supabase Vault), sent by pg_cron;
// only its SHA-256 is kept in v2_config. The machine secret works too (the workflows).
export async function feedCron(req) {
  if (cron(req)) return true;
  const t = req.headers.get("x-v2-cron") || "";
  if (!/^[0-9a-f]{64}$/.test(t)) return false;
  const c = await config("feed_cron");
  return Boolean(c?.sha) && (await sha256hex(t)) === c.sha;
}

/** The post's text with its link counted for one channel (?c=<channel>). */
export const forChannel = (text, link, ch) => (link ? String(text).split(link).join(`${link}?c=${ch}`) : String(text));

/** Telegram's text: the post's lines without the link line (the 29.11 audit: no link in a post's body); the counted
 *  link rides on a button under the post instead. */
export const telegramBody = (text) => String(text || "").split("\n").filter((l) => l && !/https?:\/\//.test(l)).join("\n");
async function sendTelegram(text, link) {
  const { bot, chat } = await telegramCreds();
  if (!bot || !chat) return { skip: "telegram_not_connected" };
  const markup = link ? { reply_markup: { inline_keyboard: [[{ text: "אימות", url: link }]] } } : {};
  const r = await fetch(`https://api.telegram.org/bot${bot}/sendMessage`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ chat_id: chat, text: telegramBody(text), disable_web_page_preview: true, ...markup }) });
  const j = await r.json().catch(() => null);
  return j?.ok && Number.isInteger(j.result?.message_id) ? { id: j.result.message_id } : { error: `telegram_${r.status}` };
}
async function sendWebhook(p) {
  const url = env("BRAND_WEBHOOK_URL");
  if (!/^https:\/\//.test(url)) return { skip: "webhook_not_connected" };
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ source: "likelink-radar-v2", id: p.id, kind: p.event_kind, text: forChannel(p.text_he, p.link, "webhook"), text_en: forChannel(p.text_en, p.link, "webhook"), link: p.link ? `${p.link}?c=webhook` : null, proof: `${SITE}/proof/${p.id}`, at: p.created_at }) });
  return r.ok ? { status: r.status } : { error: `webhook_${r.status}` };
}

/** One beat of the schedule: new posts from the record, sends still owed, the daily report's alert. */
export async function runFeed(now = Date.now()) {
  const today = israelDay(now);
  const res = { quiet: quietNow(now), created: [], sent: [], skipped: [] };
  if (res.quiet) return res;
  const made = (await db("v2_growth_posts?event_kind=neq.creative&select=id,angle,variant,clicks,signups,upgrades,revenue,published&order=created_at.desc&limit=200")) || [];
  let prefs = {};
  try { prefs = await livePrefs(); } catch { prefs = {}; }
  const have = new Set(made.map((p) => p.id));
  const facts = [];
  const [last] = (await db("v2_ledger?select=d,root,books,ots,sig&order=d.desc&limit=1")) || [];
  const seal = sealFacts(last);
  // Only the newest sealed day, and only while it is fresh: a catch-up never posts a run of old days.
  if (seal && !have.has(seal.id) && seal.d >= israelDay(now - 2 * 86_400_000)) facts.push(seal);
  const since = israelDay(now - FEED.gradeDays * 86_400_000);
  const graded = await allRows(db, `v2_outcomes?graded_on=gte.${since}&select=result,graded_on,v2_predictions(d,h,contender,kind)&order=prediction_id.asc`);
  for (const g of gradeFacts(graded)) if (!have.has(g.id)) facts.push(g);
  for (const f of facts.slice(0, FEED.perRun)) {
    const variant = chooseVariant(made.filter((p) => p.angle === f.angle), VARIANTS[f.angle].length, rng(now ^ f.id.length), prefs[f.angle] ?? null);
    const text = render(f, variant);
    const row = { id: f.id, event_kind: f.event_kind, angle: f.angle, variant, ...text, published: true };
    try { await db("v2_growth_posts?on_conflict=id", { method: "POST", body: JSON.stringify(row), headers: { prefer: "resolution=ignore-duplicates,return=minimal" } }); res.created.push(f.id); } catch { res.skipped.push(`${f.id}:db`); }
  }
  // Sends still owed (a channel that failed is tried again on the next beats, at most 3 times).
  const owed = (await db(`v2_growth_posts?published=is.true&event_kind=neq.creative&attempts=lt.${FEED.maxAttempts}&created_at=gt.${encodeURIComponent(new Date(now - 2 * 86_400_000).toISOString())}&select=id,event_kind,variant,text_he,text_en,link,sent,attempts,created_at&order=created_at.asc&limit=${FEED.perRun}`)) || [];
  const owedNow = await corrected(owed);
  owed.splice(0, owed.length, ...owedNow);
  let details = {};
  if (owed.length) { try { details = await channelDetails(); } catch { details = {}; } }
  for (const p of owed) {
    // A post goes out only once its proof page is public (15.12: grade-20261212-h3 was sent while /proof/<id> answered
    // 404; the pages are saved by their own workflow). It waits without spending an attempt.
    const ev = await evidenceLive(`/proof/${p.id}`);
    if (!ev.ok) { res.skipped.push(`${p.id}:evidence_${ev.why}`); continue; }
    const sent = { ...(p.sent || {}) };
    if (sent.telegram == null) { const t = await sendTelegram(p.text_he, p.link ? `${p.link}?c=telegram` : null).catch(() => ({ error: "telegram_unreachable" })); if (t.id) sent.telegram = t.id; else if (t.skip) sent.telegram_state = t.skip; else sent.telegram_error = t.error; }
    if (sent.webhook == null) { const w = await sendWebhook(p).catch(() => ({ error: "webhook_unreachable" })); if (w.status) sent.webhook = w.status; else if (w.skip) sent.webhook_state = w.skip; else sent.webhook_error = w.error; }
    // Search and answer engines hear at once (IndexNow → Bing, Yandex, Seznam, Naver; WebSub → feed readers).
    if (sent.indexnow == null) { const a = await announce([`${SITE}/proof/${p.id}`, `${SITE}/v2`, `${SITE}/`]); sent.indexnow = a.indexnow ?? "skipped"; sent.websub = a.websub ?? "skipped"; }
    // V2's own channels: each with its own counted link; a channel without saved details is named, never faked.
    for (const ch of ["bluesky", "mastodon", "threads"]) {
      if (sent[ch] != null) continue;
      if (!details[ch]) { sent[`${ch}_state`] = `${ch}_not_connected`; continue; }
      const r = await sendTo(ch, details[ch], p);
      if (r.id) { sent[ch] = r.id; delete sent[`${ch}_error`]; delete sent[`${ch}_state`]; } else if (r.skip) sent[`${ch}_state`] = r.skip; else sent[`${ch}_error`] = r.error;
    }
    const settled = (ch) => sent[ch] != null || sent[`${ch}_state`];
    const done = ["telegram", "webhook", "bluesky", "mastodon", "threads"].every(settled);
    await db(`v2_growth_posts?id=eq.${encodeURIComponent(p.id)}`, { method: "PATCH", body: JSON.stringify({ sent, attempts: done ? FEED.maxAttempts : (Number(p.attempts) || 0) + 1 }), headers: { prefer: "return=minimal" } });
    const state = (ch, ok) => (sent[ch] != null ? ok : sent[`${ch}_state`] || sent[`${ch}_error`] || "pending");
    res.sent.push({ id: p.id, telegram: state("telegram", "PUBLISHED"), webhook: state("webhook", "DELIVERED"), bluesky: state("bluesky", "PUBLISHED"), mastodon: state("mastodon", "PUBLISHED"), threads: state("threads", "PUBLISHED"), indexnow: sent.indexnow });
  }
  // The daily report is in the command room: her device is told once a day when it is there.
  const st = (await config("feed")) || {};
  if (st.digestAlerted !== today) {
    const [dg] = (await db(`v2_daily_digests?d=gte.${israelDay(now - 86_400_000)}&select=d&limit=1`)) || [];
    if (dg) { await alert("digest"); await setConfig("feed", { ...st, digestAlerted: today }); res.digest = true; }
  }
  return res;
}

export async function feedRoute(req, path, ctx) {
  if (!/^\/api\/v2\/(feed(\.xml|\/run)?|f\/[a-z0-9-]{6,64})$/.test(path)) return null;
  const route = "feed";
  if (path === "/api/v2/feed/run") {
    if (req.method !== "POST" || !(await feedCron(req))) return fail(route, "not_found", 404);
    return out({ ok: true, ...(await runFeed()) });
  }
  if (!(await ctx.enabled("feed"))) return fail(route, "paused", 503);
  const click = /^\/api\/v2\/f\/([a-z0-9-]{6,64})$/.exec(path);
  if (click) {
    const [p] = (await db(`v2_growth_posts?id=eq.${click[1]}&published=is.true&select=id,event_kind`)) || [];
    if (!p) return fail(route, "unknown_link", 404);
    const ch = CLICK_CHANNELS.includes(new URL(req.url).searchParams.get("c")) ? new URL(req.url).searchParams.get("c") : "web";
    const person = !/bot|crawl|spider|preview|facebookexternalhit|whatsapp|telegram|slurp|bluesky|mastodon|discord|embed/i.test(req.headers.get("user-agent") || "");
    if (person) {
      try { await db("rpc/v2_feed_step", { method: "POST", body: JSON.stringify({ p_id: p.id, p_channel: ch, p_stage: "click" }) }); } catch { /* the redirect never waits on the count */ }
    }
    // The first-party attribution cookie: which post and channel brought the visit (no person, no IP), 30 days,
    // read only by V2's own sign-up and payment routes (Path=/api/v2).
    const headers = { location: `${SITE}/proof/${p.id}?utm_source=${ch}&utm_medium=radar_v2_feed&utm_campaign=${p.event_kind === "graded" ? "grade" : "seal"}`, "cache-control": "no-store", "referrer-policy": "no-referrer" };
    if (person) headers["set-cookie"] = `ll2_src=${p.id}.${ch}; Path=/api/v2; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax`;
    return new Response(null, { status: 302, headers });
  }
  const posts = (await db(`v2_growth_posts?published=is.true&event_kind=neq.creative&select=id,event_kind,angle,variant,text_he,text_en,link,created_at&order=created_at.desc&limit=${FEED.keep}`)) || [];
  const shown = await corrected(posts);
  if (path === "/api/v2/feed.xml") return new Response(atom(shown), { status: 200, headers: { "content-type": "application/atom+xml; charset=utf-8", "cache-control": "public, max-age=600", "x-content-type-options": "nosniff", "access-control-allow-origin": "*" } });
  return out({ posts: shown.map((p) => ({ id: p.id, kind: p.event_kind, text: p.text_he, text_en: p.text_en, link: p.link, at: p.created_at })) }, 200, { "cache-control": "public, max-age=300" });
}
