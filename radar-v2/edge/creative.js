// 📦 The creative approval queue (the owner, 29.11: "every daily package goes, ready and verified, into a queue
// waiting for my approval in /admin; the moment I approve, it publishes by itself to every connected channel,
// with one-click download or copy for the platforms that need a native upload with a trending sound").
// - plan (machine): the template per kind, chosen by the bandit on the real funnel (feed.js chooseVariant over
//   value per post; a version the governed loop promoted is used 4 times in 5) and the worn templates.
// - ingest (machine): the renderer's package. The function checks it again before keeping it: the subject's
//   SHA-256 is the root it can read itself (V2's ledger, or the existing radar's public board, recomputed), the
//   text gate passes, the files are on the repository's own release. Then one alert to her device.
// - room (her session): the queue, approve or reject. Approve publishes at once unless it is Saturday or Friday
//   from 15:00 (then the hourly beat publishes it after); the machine door `approve` does the same for "מאשרת".
// - publish: Telegram gets the reel with a button to the clean link; Bluesky, Mastodon and Threads get the post
//   with no link and the clean link as the first reply; Instagram, TikTok, Facebook groups and WhatsApp are
//   handed to her ready (file, caption, first comment) because the trending sound is picked in the app.
// - /api/v2/l/<post>.<code>: the clean counted link (likelink2.vercel.app/l/…): a person's click is counted for
//   that post and channel, the first-party cookie names them for the funnel, and the visitor lands on the home.
import { SITE, cron, db, env, fail, out, patch, post, sha256hex, telegramCreds } from "./io.js";
import { channelDetails, postThenLink } from "./channels.js";
import { CHANNEL_CODES, KINDS, TEMPLATES, activeIndices, creativeQa, parseCleanSlug, postId, quietIsrael, wornTemplates } from "../lib/creative.js";

export const QUEUE = Object.freeze({ keep: 14, expireDays: 3, maxAttempts: 3, release: "https://github.com/hen63165-dotcom/likelink/releases/download/v2-creative/" });
const AUTO = Object.freeze(["telegram", "bluesky", "mastodon", "threads"]);
const BY_HAND = Object.freeze(["instagram", "tiktok", "facebook", "whatsapp", "youtube"]);
const ID = /^cr-\d{8}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/* ------------------------------------------------------------------------------ the checks on arrival */

/** The subject's root, read by the function itself: V2's ledger row, or the existing radar's board recomputed. */
export async function subjectHolds(facts, { v1Board, sha = sha256hex } = {}) {
  const s = facts?.subject;
  if (!s || !DAY.test(String(s.d)) || !/^[0-9a-f]{64}$/.test(String(s.root))) return false;
  if (s.system === "V2") {
    const [row] = (await db(`v2_ledger?d=eq.${s.d}&select=root`)) || [];
    return row?.root === s.root;
  }
  const b = v1Board ? await v1Board() : null;
  const L = b?.ledger;
  if (!L || L.d !== s.d || typeof L.text !== "string") return false;
  return L.sha256 === s.root && (await sha(L.text)) === s.root;
}

/** The files must be on the repository's own creative release, one reel and six slides. */
export function filesOk(files) {
  const ok = (u) => typeof u === "string" && u.startsWith(QUEUE.release) && /^[a-z0-9-]+\.(mp4|png|jpg)$/.test(u.slice(QUEUE.release.length));
  return Boolean(files && ok(files.reel) && ok(files.poster) && Array.isArray(files.slides) && files.slides.length === 6 && files.slides.every(ok));
}

/* ------------------------------------------------------------------------------ publishing */

/** The reel as an upload: GitHub serves a release asset as application/octet-stream, which Telegram refuses to
 *  fetch as a video by URL (29.11: the first V2 post went out as text only), so the function reads the file from
 *  the package's own release (filesOk) and sends the bytes. At most 20 MB (Telegram's bot upload limit). */
export async function reelUpload(url, fetchImpl = fetch) {
  if (!String(url || "").startsWith(QUEUE.release)) return null;
  const r = await fetchImpl(url, { redirect: "follow" });
  if (!r.ok) return null;
  const buf = await r.arrayBuffer();
  return buf.byteLength > 1000 && buf.byteLength <= 20 * 1024 * 1024 ? new Blob([buf], { type: "video/mp4" }) : null;
}

export async function telegram(pkg, files, { fetchImpl = fetch, creds = telegramCreds } = {}) {
  const { bot, chat } = await creds();
  if (!bot || !chat) return { skip: "telegram_not_connected" };
  const markup = { inline_keyboard: [[{ text: "דף האימות", url: pkg.links.reel.telegram }]] };
  const done = async (r) => { const j = await r.json().catch(() => null); return j?.ok && Number.isInteger(j.result?.message_id) ? { id: j.result.message_id } : { error: `telegram_${r.status}` }; };
  const call = async (method, body) => done(await fetchImpl(`https://api.telegram.org/bot${bot}/${method}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ chat_id: chat, reply_markup: markup, ...body }) }));
  const video = await reelUpload(files?.reel, fetchImpl).catch(() => null);
  if (video) {
    const form = new FormData();
    form.set("chat_id", chat); form.set("caption", pkg.posts.telegram); form.set("supports_streaming", "true");
    form.set("reply_markup", JSON.stringify(markup)); form.set("video", video, "reel.mp4");
    const v = await done(await fetchImpl(`https://api.telegram.org/bot${bot}/sendVideo`, { method: "POST", body: form }));
    if (v.id) return v;
  }
  const v = await call("sendVideo", { video: files.reel, caption: pkg.posts.telegram, supports_streaming: true });
  return v.id ? v : call("sendMessage", { text: pkg.posts.telegram, disable_web_page_preview: true });
}

/** The growth rows (one per kind) that count clicks, sign-ups and paid plans for the bandit and the governed loop. */
async function growthRows(row) {
  const pkg = row.pkg;
  for (const kind of Object.keys(KINDS)) {
    const r = { id: postId(pkg.id, kind), event_kind: "creative", angle: KINDS[kind], variant: Number(pkg.variants?.[kind]) || 0, text_he: pkg.posts.telegram, text_en: `${pkg.templates?.[kind] || kind} ${pkg.d}`, link: `${SITE}/l/${postId(pkg.id, kind)}`, published: true };
    await db("v2_growth_posts?on_conflict=id", { method: "POST", body: JSON.stringify(r), headers: { prefer: "resolution=ignore-duplicates,return=minimal" } });
  }
}

/** The page a package's "דף האימות" link opens (15.12, the owner: the clean link answered 404 before approval and, once
 *  published, landed on the home page): a receipt's evidence is the grade page of the claim it shows, any other
 *  package's the seal page of its subject's day. V1 subjects have no /proof page: their evidence is the radar's ledger. */
export function evidencePath(facts) {
  const compact = (d) => String(d || "").replaceAll("-", "");
  const hit = facts?.hit;
  if (hit && DAY.test(String(hit.d)) && [3, 7, 14].includes(Number(hit.h))) return `/proof/grade-${compact(hit.d)}-h${Number(hit.h)}`;
  const s = facts?.subject;
  if (s?.system === "V2" && DAY.test(String(s.d))) return `/proof/seal-${compact(s.d)}`;
  return "/radar#ledger";
}

/** Is the evidence public right now? The page itself is read: HTTP 200, HTML, and for a /proof page its own id in the
 *  text (a 200 from the app's fallback shell is not the evidence). */
export async function evidenceLive(path, fetchImpl = fetch) {
  try {
    const r = await fetchImpl(`${SITE}${path}`, { headers: { "user-agent": "likelink-evidence-check" }, signal: AbortSignal.timeout(15_000) });
    if (r.status !== 200) return { ok: false, why: `http_${r.status}` };
    const t = await r.text();
    const id = /^\/proof\/([a-z0-9-]+)$/.exec(path)?.[1];
    if (id && !t.includes(id) && !t.includes(`/proof/${id}`)) return { ok: false, why: "not_the_page" };
    return { ok: true };
  } catch { return { ok: false, why: "unreachable" }; }
}

/** The gate as it stands today, run again on a stored package: a package made before a rule joined the gate (29.11:
 *  the morning's "13 ספרים" reel, made before no_books_word) is held, never approved or published on its old result. */
export const gateNow = (row) => (row?.qa?.ok === true && row.pkg && row.facts ? creativeQa(row.pkg, row.facts, { measured: row.measured || null }) : { ok: false, checks: row?.qa?.checks || [] });

/** Publishes an approved package to every connected channel; the rest are ready by hand. Never on the quiet hours. */
export async function publish(row, now = Date.now(), { details = null } = {}) {
  if (quietIsrael(now)) return { deferred: "quiet" };
  if (!gateNow(row).ok) return { refused: "qa" };
  // Nothing goes out while the page its link opens is not public (15.12): the package waits, the next beat tries again.
  const ev = await evidenceLive(evidencePath(row.facts));
  if (!ev.ok) return { deferred: `evidence_${ev.why}` };
  await growthRows(row);
  const sent = { ...(row.sent || {}) };
  const det = details || (await channelDetails().catch(() => ({})));
  if (sent.telegram == null) { const t = await telegram(row.pkg, row.files).catch(() => ({ error: "telegram_unreachable" })); if (t.id) sent.telegram = t.id; else sent.telegram_state = t.skip || t.error; }
  for (const ch of ["bluesky", "mastodon", "threads"]) {
    if (sent[ch] != null) continue;
    if (!det[ch]) { sent[`${ch}_state`] = `${ch}_not_connected`; continue; }
    const r = await postThenLink(ch, det[ch], row.pkg.posts[ch], row.pkg.links.post[ch]);
    if (r.id) { sent[ch] = r.id; delete sent[`${ch}_state`]; } else sent[`${ch}_state`] = r.skip || r.error;
  }
  for (const ch of BY_HAND) sent[`${ch}_state`] ||= ch === "youtube" && det.youtube ? "queued_for_shorts" : "ready_by_hand";
  const attempts = (Number(row.attempts) || 0) + 1;
  const settled = AUTO.every((ch) => sent[ch] != null || /_not_connected$/.test(String(sent[`${ch}_state`] || "")));
  const status = settled || attempts >= QUEUE.maxAttempts ? "PUBLISHED" : "APPROVED";
  await patch(`v2_creative_queue?id=eq.${row.id}`, { sent, attempts, status, ...(status === "PUBLISHED" ? { published_at: new Date(now).toISOString() } : {}) });
  return { status, sent };
}

async function decide(id, decision, now = Date.now()) {
  if (!ID.test(String(id || "")) || !["approve", "reject"].includes(decision)) return { code: "bad_request", status: 400 };
  const [row] = (await db(`v2_creative_queue?id=eq.${id}&select=*`)) || [];
  if (!row) return { code: "not_found", status: 404 };
  if (row.status !== "PENDING") return { code: "already_decided", status: 409 };
  if (decision === "reject") { await patch(`v2_creative_queue?id=eq.${id}`, { status: "REJECTED", decided_at: new Date(now).toISOString() }); return { ok: true, status: "REJECTED" }; }
  if (!gateNow(row).ok) return { code: "qa_failed", status: 409 };
  await patch(`v2_creative_queue?id=eq.${id}`, { status: "APPROVED", decided_at: new Date(now).toISOString() });
  const res = await publish({ ...row, status: "APPROVED" }, now);
  return { ok: true, status: res.status || "APPROVED", deferred: res.deferred || null, sent: res.sent || null };
}

/* ------------------------------------------------------------------------------ the routes */

const SELECT = "id,d,status,pkg,files,qa,measured,facts,sent,attempts,run,decided_at,published_at,created_at";

/** The machine's doors and the clean link. `ctx`: { feedCron, chooseVariant, postValue, livePrefs, alert, v1Board, person }. */
export async function creativeRoute(req, path, ctx) {
  const slug = /^\/api\/v2\/l\/([a-z0-9.-]{8,40})$/.exec(path);
  if (slug && req.method === "GET") {
    if (!(await ctx.enabled("feed"))) return fail("creative", "paused", 503);
    const k = parseCleanSlug(slug[1]);
    if (!k) return fail("creative", "unknown_link", 404);
    // The link is active from the moment its package passed the gate (15.12: activation apart from distribution);
    // a click is counted only once the post is published.
    const [q] = (await db(`v2_creative_queue?id=eq.${k.post.slice(0, 11)}&status=in.(PENDING,APPROVED,PUBLISHED)&select=id,facts,qa`)) || [];
    if (!q || q.qa?.ok !== true) return fail("creative", "unknown_link", 404);
    const [p] = (await db(`v2_growth_posts?id=eq.${k.post}&published=is.true&select=id`)) || [];
    const person = !/bot|crawl|spider|preview|facebookexternalhit|whatsapp|telegram|slurp|bluesky|mastodon|discord|embed/i.test(req.headers.get("user-agent") || "");
    if (p && person) { try { await db("rpc/v2_feed_step", { method: "POST", body: JSON.stringify({ p_id: k.post, p_channel: k.channel, p_stage: "click" }) }); } catch { /* the redirect never waits on the count */ } }
    const dest = evidencePath(q.facts);
    const sep = dest.includes("#") ? dest.replace("#", `?utm_source=${k.channel}&utm_medium=radar_v2_creative&utm_campaign=${k.post}#`) : `${dest}?utm_source=${k.channel}&utm_medium=radar_v2_creative&utm_campaign=${k.post}`;
    const headers = { location: `${SITE}${sep}`, "cache-control": "no-store", "referrer-policy": "no-referrer" };
    if (p && person) headers["set-cookie"] = `ll2_src=${k.post}.${k.channel}; Path=/api/v2; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax`;
    return new Response(null, { status: 302, headers });
  }
  if (!path.startsWith("/api/v2/creative/")) return null;
  const route = "creative";
  if (req.method !== "POST") return fail(route, "not_found", 404);
  if (path === "/api/v2/creative/plan") {
    if (!cron(req)) return fail(route, "not_found", 404);
    const made = (await db(`v2_growth_posts?angle=in.(${Object.values(KINDS).join(",")})&select=angle,variant,clicks,signups,revenue,created_at&order=created_at.asc&limit=2000`)) || [];
    let prefs = {};
    try { prefs = await ctx.livePrefs(); } catch { prefs = {}; }
    // The bandit chooses among the active versions only (a retired version keeps its index and its record).
    const variants = Object.fromEntries(Object.entries(KINDS).map(([kind, angle]) => {
      const act = activeIndices(kind);
      const pref = act.indexOf(prefs[angle] ?? -1);
      const k = ctx.chooseVariant(made.filter((p) => p.angle === angle && act.includes(p.variant)).map((p) => ({ ...p, variant: act.indexOf(p.variant) })), act.length, Math.random, pref >= 0 ? pref : null);
      return [kind, act[k] ?? act[0]];
    }));
    // The adapter: the built-in ₪0 renderer, always; an outside provider's sealed key stays locked (see channels.js).
    const external = (await channelDetails().catch(() => ({}))).ugc ? "saved_locked" : "none";
    return out({ variants, worn: wornTemplates(made, ctx.postValue), adapter: { active: "builtin", external } });
  }
  if (path === "/api/v2/creative/ingest") {
    if (!cron(req)) return fail(route, "not_found", 404);
    let b = null;
    try { const t = await req.text(); if (t.length > 400_000) return fail(route, "bad_request", 413); b = JSON.parse(t); } catch { return fail(route, "bad_request", 400); }
    const pkg = b?.pkg;
    const today = ctx.israelDay();
    if (!pkg || !ID.test(String(pkg.id)) || pkg.d !== today || pkg.id !== `cr-${today.replace(/-/g, "")}`) return fail(route, "bad_request", 400);
    if (!filesOk(b.files)) return fail(route, "bad_files", 400);
    if (!(await subjectHolds(b.facts, { v1Board: ctx.v1Board }))) return fail(route, "subject_unverified", 409);
    const qa = creativeQa(pkg, b.facts, { measured: b.measured || null });
    if (!qa.ok) return out({ ok: false, code: "qa_failed", failed: qa.checks.filter((c) => !c.ok).map((c) => c.id) }, 422);
    const [have] = (await db(`v2_creative_queue?id=eq.${pkg.id}&select=status`)) || [];
    if (have && have.status !== "PENDING") return fail(route, "already_decided", 409);
    const row = { id: pkg.id, d: pkg.d, status: "PENDING", pkg, files: b.files, qa: { ok: true, checks: qa.checks }, measured: b.measured || {}, facts: b.facts, sent: {}, attempts: 0, run: typeof b.run === "string" && b.run.startsWith("https://github.com/hen63165-dotcom/likelink/actions/runs/") ? b.run : null };
    await db("v2_creative_queue?on_conflict=id", { method: "POST", body: JSON.stringify(row), headers: { prefer: "resolution=merge-duplicates,return=minimal" } });
    if (!have) { try { await ctx.alert("creative", pkg.d); } catch { /* the queue holds it either way */ } }
    return out({ ok: true, id: pkg.id, status: "PENDING", replaced: Boolean(have) });
  }
  // The owner's sealed voice sample (radar-v2/supabase/v2_voice.sql), for the creative runner only: the machine's
  // secret, else the same 404 as an unknown address. The answer is still sealed (only the runner's key opens it).
  if (path === "/api/v2/creative/voice") {
    if (!cron(req)) return fail(route, "not_found", 404);
    let hex = "";
    try { const r = await db("rpc/v2_owner_voice", { method: "POST", body: "{}" }); hex = typeof r === "string" ? r : ""; } catch { hex = ""; }
    if (!/^[0-9a-f]{200,}$/.test(hex)) return fail(route, "not_found", 404);
    return out({ sealed: hex }, 200, { "cache-control": "no-store" });
  }
  if (path === "/api/v2/creative/approve") {
    if (!(await ctx.feedCron(req))) return fail(route, "not_found", 404);
    let b = {};
    try { b = await req.json(); } catch { b = {}; }
    const r = await decide(b?.id, "approve");
    return r.ok ? out(r) : fail(route, r.code, r.status);
  }
  if (path === "/api/v2/creative/run") {
    if (!(await ctx.feedCron(req))) return fail(route, "not_found", 404);
    const now = Date.now();
    const res = { published: [], expired: 0, quiet: quietIsrael(now) };
    const old = new Date(now - QUEUE.expireDays * 86_400_000).toISOString();
    const stale = (await db(`v2_creative_queue?status=eq.PENDING&created_at=lt.${encodeURIComponent(old)}&select=id`)) || [];
    for (const s of stale) { await patch(`v2_creative_queue?id=eq.${s.id}`, { status: "EXPIRED" }); res.expired += 1; }
    if (!res.quiet) {
      const due = (await db(`v2_creative_queue?status=eq.APPROVED&attempts=lt.${QUEUE.maxAttempts}&select=${SELECT}&order=d.asc&limit=2`)) || [];
      for (const row of due) res.published.push({ id: row.id, ...(await publish(row, now)) });
    }
    return out({ ok: true, ...res });
  }
  return fail(route, "not_found", 404);
}

/** Her part of the room (her session is checked before this is called). */
export async function creativeRoom(req, path, { ok, renew, fail: failRoom, bodyJson, postValue }) {
  if (path === "/api/v2/admin/creative" && req.method === "GET") {
    const rows = (await db(`v2_creative_queue?select=${SELECT}&order=d.desc&limit=${QUEUE.keep}`)) || [];
    const posts = (await db(`v2_growth_posts?angle=in.(${Object.values(KINDS).join(",")})&select=id,angle,variant,clicks,signups,upgrades,revenue,created_at&order=created_at.asc&limit=2000`)) || [];
    const perf = {};
    for (const p of posts) {
      const k = `${p.angle}|${p.variant}`;
      const x = (perf[k] ||= { angle: p.angle, variant: p.variant, template: TEMPLATES[Object.keys(KINDS).find((kk) => KINDS[kk] === p.angle)]?.[p.variant]?.id || null, posts: 0, clicks: 0, signups: 0, paid: 0 });
      x.posts += 1; x.clicks += Number(p.clicks) || 0; x.signups += Number(p.signups) || 0; x.paid += Number(p.upgrades) || 0;
    }
    // Her tab shows today's gate on every waiting package (never the facts themselves).
    const queue = rows.map(({ facts, ...r }) => (r.status === "PENDING" ? { ...r, qa: (({ ok: k, checks }) => ({ ok: k, checks }))(gateNow({ ...r, facts })) } : r));
    return ok({ queue, perf: Object.values(perf), worn: wornTemplates(posts, postValue), channels: { auto: AUTO, byHand: BY_HAND }, codes: CHANNEL_CODES });
  }
  if (path === "/api/v2/admin/creative/decide" && req.method === "POST") {
    const b = await bodyJson(req, 256);
    const r = await decide(b?.id, b?.decision);
    if (!r.ok) return failRoom("admin", r.code, r.status, renew);
    await post("v2_security_audits", { check_name: "creative_decision", ok: true, detail: { id: b.id, decision: b.decision }, action: `creative:${b.decision}` });
    return ok(r);
  }
  return null;
}
