// 📡 Radar V2's own channels (the owner, 29.11: "Multi-Channel ₪0 Distribution", "a sealed field per channel in
// /admin; the moment a key is saved, the channel starts publishing"). Bluesky (an app password), Mastodon (an
// instance and an access token), Threads (a user id and a long-lived token) and YouTube (an OAuth client and a
// refresh token, used by the Shorts workflow). Each key is checked with the service's own read-only call before
// it is kept, kept only sealed (AES-256-GCM, a key derived from the machine secret) in v2_config `channels`, and
// never returned to anyone: the room sees only "connected", the account's public handle and the record.
// A post goes out only from V2's own records (feed.js), with the channel's own counted link (?c=<channel>).
import { SITE, config, db, openText, sealText, setConfig } from "./io.js";

export const CHANNELS = Object.freeze(["bluesky", "mastodon", "threads", "youtube", "ugc"]);
// The creative factory's adapter slot (the owner, 29.11: "works at ₪0 from the first moment, and an outside UGC
// provider's key can be connected later without changing the architecture"). The key is kept sealed like every
// channel's, never checked against the provider (a paid endpoint is never called just to test it) and never used
// while the paid lock is closed (PAID_GENERATION) and no provider integration has been approved and written; until
// then every package is made by the built-in ₪0 renderer.
export const UGC_PROVIDERS = Object.freeze(["heygen", "synthesia", "creatify", "arcads", "other"]);
const BSKY = "https://bsky.social";

/** The text for a channel with a length limit: the lines that fit, then the counted link (never cut mid-word). */
export function fitText(lines, link, max) {
  const keep = [];
  let used = link.length + 1;
  for (const l of lines.filter(Boolean)) {
    if (used + l.length + 1 > max) break;
    keep.push(l);
    used += l.length + 1;
  }
  return [...keep, link].join("\n");
}

/** The post's own lines without its "verify:" line (each channel adds its own counted link). */
export const linesOf = (text) => String(text || "").split("\n").filter((l) => l && !/https?:\/\//.test(l));
export const channelLink = (id, ch) => `${SITE}/api/v2/f/${id}?c=${ch}`;

/** A Bluesky post record with the link as a facet (byte offsets in UTF-8, as the AT protocol asks). */
export function bskyRecord(text, link, now = new Date()) {
  const enc = new TextEncoder();
  const start = enc.encode(text.slice(0, text.lastIndexOf(link))).length;
  return { $type: "app.bsky.feed.post", text, createdAt: new Date(now).toISOString(), langs: ["he"], facets: [{ index: { byteStart: start, byteEnd: start + enc.encode(link).length }, features: [{ $type: "app.bsky.richtext.facet#link", uri: link }] }] };
}

/** The shape each channel's details must have before anything is asked. */
export function cleanDetails(ch, b = {}) {
  const s = (x, n) => String(x ?? "").trim().slice(0, n);
  if (ch === "bluesky") {
    const d = { handle: s(b.handle, 120).replace(/^@/, ""), appPassword: s(b.appPassword, 40) };
    return /^[a-z0-9.-]{3,120}$/i.test(d.handle) && /^[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4}$/i.test(d.appPassword) ? d : null;
  }
  if (ch === "mastodon") {
    const d = { instance: s(b.instance, 120).replace(/\/+$/, ""), token: s(b.token, 200) };
    return /^https:\/\/[a-z0-9.-]{3,100}$/i.test(d.instance) && /^[A-Za-z0-9_-]{20,200}$/.test(d.token) ? d : null;
  }
  if (ch === "threads") {
    const d = { userId: s(b.userId, 30), token: s(b.token, 400) };
    return /^[0-9]{5,30}$/.test(d.userId) && /^[A-Za-z0-9._|-]{40,400}$/.test(d.token) ? d : null;
  }
  if (ch === "ugc") {
    const d = { provider: s(b.provider, 30).toLowerCase(), apiKey: s(b.apiKey, 200) };
    return UGC_PROVIDERS.includes(d.provider) && /^[A-Za-z0-9._:-]{16,200}$/.test(d.apiKey) ? d : null;
  }
  if (ch === "youtube") {
    const d = { clientId: s(b.clientId, 200), clientSecret: s(b.clientSecret, 120), refreshToken: s(b.refreshToken, 600) };
    return /^[0-9a-z-]{10,120}\.apps\.googleusercontent\.com$/i.test(d.clientId) && /^[A-Za-z0-9_-]{10,120}$/.test(d.clientSecret) && /^[A-Za-z0-9/._-]{20,600}$/.test(d.refreshToken) ? d : null;
  }
  return null;
}

/* ------------------------------------------------------------- the services' own calls */

async function bskySession(d, fetchImpl) {
  const r = await fetchImpl(`${BSKY}/xrpc/com.atproto.server.createSession`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ identifier: d.handle, password: d.appPassword }) });
  if (!r.ok) throw new Error(`bluesky_${r.status}`);
  const j = await r.json();
  if (!j?.accessJwt || !j?.did) throw new Error("bluesky_session");
  return j;
}
async function youtubeToken(d, fetchImpl) {
  const r = await fetchImpl("https://oauth2.googleapis.com/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: d.clientId, client_secret: d.clientSecret, refresh_token: d.refreshToken, grant_type: "refresh_token" }).toString() });
  if (!r.ok) throw new Error(`youtube_${r.status}`);
  const j = await r.json();
  if (!j?.access_token) throw new Error("youtube_token");
  return { access_token: j.access_token, expires_in: Number(j.expires_in) || 3600 };
}

/** A read-only check that the details work. Returns { ok, public } (public: what the room may show) or { ok:false, code }. */
export async function checkDetails(ch, d, fetchImpl = fetch) {
  try {
    if (ch === "bluesky") { const s = await bskySession(d, fetchImpl); return { ok: true, public: { handle: s.handle || d.handle } }; }
    if (ch === "mastodon") {
      const r = await fetchImpl(`${d.instance}/api/v1/accounts/verify_credentials`, { headers: { authorization: `Bearer ${d.token}` } });
      if (!r.ok) return { ok: false, code: `mastodon_${r.status}` };
      const j = await r.json();
      return { ok: true, public: { account: `@${String(j?.acct || "").slice(0, 60)}@${new URL(d.instance).host}` } };
    }
    if (ch === "threads") {
      const r = await fetchImpl(`https://graph.threads.net/v1.0/me?fields=id,username&access_token=${encodeURIComponent(d.token)}`);
      if (!r.ok) return { ok: false, code: `threads_${r.status}` };
      const j = await r.json();
      if (String(j?.id) !== d.userId) return { ok: false, code: "threads_other_user" };
      return { ok: true, public: { account: `@${String(j.username || "").slice(0, 60)}` } };
    }
    if (ch === "youtube") { await youtubeToken(d, fetchImpl); return { ok: true, public: {} }; }
    if (ch === "ugc") return { ok: true, public: { provider: d.provider, state: "saved_locked" } };
  } catch (e) { return { ok: false, code: /^[a-z]+_[a-z0-9_]{1,30}$/.test(e?.message || "") ? e.message : `${ch}_unreachable` }; }
  return { ok: false, code: "bad_request" };
}

/** A post with no link, then the clean link as its first reply (the pinned-comment pattern). */
export async function postThenLink(ch, d, text, link, fetchImpl = fetch) {
  const reply = `דף האימות 👈 ${link}`;
  try {
    if (ch === "bluesky") {
      const s = await fetchImpl("https://bsky.social/xrpc/com.atproto.server.createSession", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ identifier: d.handle, password: d.appPassword }) }).then((r) => (r.ok ? r.json() : null));
      if (!s?.accessJwt) return { error: "bluesky_session" };
      const h = { "content-type": "application/json", authorization: `Bearer ${s.accessJwt}` };
      const rec = (t, extra = {}) => ({ $type: "app.bsky.feed.post", text: t, createdAt: new Date().toISOString(), langs: ["he"], ...extra });
      const a = await fetchImpl("https://bsky.social/xrpc/com.atproto.repo.createRecord", { method: "POST", headers: h, body: JSON.stringify({ repo: s.did, collection: "app.bsky.feed.post", record: rec(text) }) }).then((r) => r.json().catch(() => null));
      if (!a?.uri) return { error: "bluesky_post" };
      const enc = new TextEncoder();
      const start = enc.encode(reply.slice(0, reply.indexOf(link))).length;
      const ref = { uri: a.uri, cid: a.cid };
      await fetchImpl("https://bsky.social/xrpc/com.atproto.repo.createRecord", { method: "POST", headers: h, body: JSON.stringify({ repo: s.did, collection: "app.bsky.feed.post", record: rec(reply, { reply: { root: ref, parent: ref }, facets: [{ index: { byteStart: start, byteEnd: start + enc.encode(link).length }, features: [{ $type: "app.bsky.richtext.facet#link", uri: link }] }] }) }) });
      return { id: a.uri };
    }
    if (ch === "mastodon") {
      const h = { authorization: `Bearer ${d.token}`, "content-type": "application/json" };
      const a = await fetchImpl(`${d.instance}/api/v1/statuses`, { method: "POST", headers: h, body: JSON.stringify({ status: text, visibility: "public", language: "he" }) }).then((r) => r.json().catch(() => null));
      if (!a?.id) return { error: "mastodon_post" };
      await fetchImpl(`${d.instance}/api/v1/statuses`, { method: "POST", headers: h, body: JSON.stringify({ status: reply, in_reply_to_id: a.id, visibility: "public", language: "he" }) });
      return { id: String(a.id) };
    }
    if (ch === "threads") {
      const base = `https://graph.threads.net/v1.0/${d.userId}`;
      const t = encodeURIComponent(d.token);
      const make = async (txt, replyTo) => {
        const c = await fetchImpl(`${base}/threads?media_type=TEXT&text=${encodeURIComponent(txt)}${replyTo ? `&reply_to_id=${encodeURIComponent(replyTo)}` : ""}&access_token=${t}`, { method: "POST" }).then((r) => r.json().catch(() => null));
        if (!c?.id) return null;
        const p = await fetchImpl(`${base}/threads_publish?creation_id=${encodeURIComponent(c.id)}&access_token=${t}`, { method: "POST" }).then((r) => r.json().catch(() => null));
        return p?.id ? String(p.id) : null;
      };
      const id = await make(text);
      if (!id) return { error: "threads_post" };
      await make(reply, id);
      return { id };
    }
  } catch { return { error: `${ch}_unreachable` }; }
  return { skip: `${ch}_not_connected` };
}

/** Sends one post to one channel. Returns { id } (the service's own id), { skip } or { error }. Never throws. */
export async function sendTo(ch, d, { id, text_he }, fetchImpl = fetch) {
  // The 29.11 audit: a link in a post's body costs reach, so the post goes out without it and the counted link
  // is its first reply (the pinned-comment pattern), on every channel that has replies.
  const link = channelLink(id, ch);
  const lines = linesOf(text_he);
  const max = ch === "bluesky" ? 290 : 480;
  if (!["bluesky", "mastodon", "threads"].includes(ch)) return { skip: `${ch}_not_connected` };
  return postThenLink(ch, d, fitLines(lines, max), link, fetchImpl);
}

/** The lines that fit a limit, in order (a line that does not fit is left out whole, never cut). */
export function fitLines(lines, max) {
  const keep = [];
  let used = 0;
  for (const l of lines.filter(Boolean)) { if (used + l.length + 1 > max) continue; keep.push(l); used += l.length + 1; }
  return keep.join("\n");
}

/* ------------------------------------------------------------- the sealed store */

/** Every connected channel's details (decrypted only in memory). */
export async function channelDetails() {
  const c = await config("channels");
  if (!c?.sealed) return {};
  try { return JSON.parse(await openText(c.sealed)) || {}; } catch { return {}; }
}
async function saveDetails(all, pub) {
  const conn = Object.fromEntries(Object.keys(all).map((k) => [k, true]));
  await setConfig("channels", { sealed: await sealText(JSON.stringify(all)), connected: conn, public: pub, saved_at: new Date().toISOString() });
}

/** The machine's doors for the Shorts workflow (cron auth is checked by the caller). */
export async function youtubeAccess(fetchImpl = fetch) {
  const d = (await channelDetails()).youtube;
  if (!d) return null;
  return youtubeToken(d, fetchImpl);
}

/** The command room's part (her session is checked before this is called). */
export async function channelsRoom(req, path, { ok, renew, fail, bodyJson }) {
  if (path === "/api/v2/admin/channels" && req.method === "GET") {
    const c = (await config("channels")) || {};
    const events = (await db("v2_growth_events?select=channel,stage,amount&order=id.desc&limit=20000")) || [];
    const record = {};
    for (const e of events) {
      const r = record[e.channel] || { clicks: 0, signups: 0, paid: 0, revenue: 0 };
      if (e.stage === "click") r.clicks++; else if (e.stage === "signup") r.signups++; else if (e.stage === "paid") { r.paid++; r.revenue = Math.round((r.revenue + (Number(e.amount) || 0)) * 100) / 100; }
      record[e.channel] = r;
    }
    return ok({ channels: Object.fromEntries(CHANNELS.map((k) => [k, { connected: c.connected?.[k] === true, ...(c.public?.[k] || {}) }])), saved: c.saved_at || null, record });
  }
  if (path === "/api/v2/admin/channels" && req.method === "POST") {
    const b = await bodyJson(req, 2048);
    const ch = CHANNELS.includes(b?.channel) ? b.channel : null;
    const d = ch ? cleanDetails(ch, b) : null;
    if (!d) return fail("admin", "bad_request", 400, renew);
    const chk = await checkDetails(ch, d);
    if (!chk.ok) return fail("admin", "channel_refused", 409, renew);
    const all = await channelDetails();
    const pub = (await config("channels"))?.public || {};
    await saveDetails({ ...all, [ch]: d }, { ...pub, [ch]: chk.public });
    await db("v2_security_audits", { method: "POST", body: JSON.stringify({ check_name: "channel_connected", ok: true, detail: { channel: ch }, action: `channel:${ch}` }), headers: { prefer: "return=minimal" } });
    return ok({ ok: true, channel: ch, ...chk.public });
  }
  if (path === "/api/v2/admin/channels/remove" && req.method === "POST") {
    const b = await bodyJson(req, 256);
    if (!CHANNELS.includes(b?.channel)) return fail("admin", "bad_request", 400, renew);
    const all = await channelDetails();
    delete all[b.channel];
    const pub = { ...((await config("channels"))?.public || {}) };
    delete pub[b.channel];
    await saveDetails(all, pub);
    await db("v2_security_audits", { method: "POST", body: JSON.stringify({ check_name: "channel_removed", ok: true, detail: { channel: b.channel }, action: `channel_off:${b.channel}` }), headers: { prefer: "return=minimal" } });
    return ok({ ok: true });
  }
  return null;
}

/* ------------------------------------------------------------- the Shorts workflow's doors (cron only) */

/** The Short of one graded horizon: what the video and its description say (commitments and results only). */
export function shortOf(post, e, g, { heDay, h }) {
  const who = { v2: "רדאר V2", rank: "הדירוג הפשוט", random: "הגרלה", twin: "התאום" };
  const lines = ["v2", "rank", "random", "twin"].filter((k) => g.by[k]).map((k) => `${who[k]}: ${g.by[k].hits} מתוך ${g.by[k].graded}`);
  const link = channelLink(post.id, "youtube");
  const title = `רדאר V2 · ציון ${h} ימים לתחזיות שננעלו ב־${heDay(e.d)}`.slice(0, 95);
  const description = [
    `התחזיות ננעלו ב־${heDay(e.d)}, לפני שהשוק זז. טביעת האצבע (SHA-256) של אותו יום: ${e.root}.`,
    `הציון אחרי ${h} ימים:`, ...lines,
    "ההחטאות נשארות בספר.",
    `ההוכחה המלאה: ${link}`,
    "כל תחזית ננעלת מראש לפני שהשוק זז — ללא אפשרות עריכה או שינוי בדיעבד. אין באמור ייעוץ השקעות.",
    "#Shorts",
  ].join("\n");
  return { id: post.id, d: e.d, h, root: e.root, chain: e.chain, lines, title, description, link, proof: `${SITE}/proof/${post.id}` };
}

export async function shortsRoute(req, path, { cron, fail, out, quiet, gradeOf, parseProofId, heDay }) {
  if (!path.startsWith("/api/v2/shorts/")) return null;
  if (req.method !== "POST" || !cron(req)) return fail("shorts", "not_found", 404);
  if (path === "/api/v2/shorts/next") {
    if (quiet()) return out({ quiet: true });
    if (!(await channelDetails()).youtube) return out({ connected: false });
    const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
    const posts = (await db(`v2_growth_posts?published=is.true&event_kind=eq.graded&created_at=gt.${encodeURIComponent(since)}&select=id,sent,created_at&order=created_at.asc&limit=20`)) || [];
    const post = posts.find((p) => !p.sent?.youtube && (Number(p.sent?.youtube_tries) || 0) < 3);
    if (!post) return out({ connected: true, next: null });
    const k = parseProofId(post.id);
    if (!k || k.kind !== "grade") return out({ connected: true, next: null });
    const [e] = (await db(`v2_ledger?d=eq.${k.d}&select=d,root,chain`)) || [];
    const rows = (await db(`v2_outcomes?select=result,lead_days,v2_predictions!inner(d,h,contender)&v2_predictions.d=eq.${k.d}&v2_predictions.h=eq.${k.h}&limit=5000`)) || [];
    const g = gradeOf(rows, k.d, k.h);
    if (!e || !g.by.v2?.graded) return out({ connected: true, next: null });
    return out({ connected: true, next: shortOf(post, e, g, { heDay, h: k.h }) });
  }
  if (path === "/api/v2/shorts/token") {
    try {
      const t = await youtubeAccess();
      return t ? out({ access_token: t.access_token, expires_in: t.expires_in }) : out({ connected: false });
    } catch { return fail("shorts", "channel_refused", 409); }
  }
  if (path === "/api/v2/shorts/done") {
    let b = {};
    try { b = await req.json(); } catch { b = {}; }
    if (!/^grade-\d{8}-h(7|14|30)$/.test(String(b?.id || ""))) return fail("shorts", "bad_request", 400);
    const [p] = (await db(`v2_growth_posts?id=eq.${b.id}&select=sent`)) || [];
    if (!p) return fail("shorts", "not_found", 404);
    const sent = { ...(p.sent || {}) };
    if (/^[A-Za-z0-9_-]{6,20}$/.test(String(b.videoId || ""))) sent.youtube = String(b.videoId);
    else sent.youtube_tries = (Number(sent.youtube_tries) || 0) + 1;
    await db(`v2_growth_posts?id=eq.${b.id}`, { method: "PATCH", body: JSON.stringify({ sent }), headers: { prefer: "return=minimal" } });
    return out({ ok: true });
  }
  return fail("shorts", "not_found", 404);
}
