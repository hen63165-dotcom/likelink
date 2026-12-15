// 📣 Radar V2's feed (radar-v2/edge/feed.js): posts only from V2's own records (a sealed day, graded
// claims), the owner's tone (no exclamation mark, no hype word, no product named before its reveal),
// quiet on Saturday and on Friday from 15:00 in Israel, one post per event even when the schedule beats
// twice, Telegram counted as published only with Telegram's message id, a channel without its secrets
// named and skipped, the wording chosen from real clicks, and the schedule's door closed to anyone
// without the database's own token or the machine secret.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";

process.env.SUPABASE_URL = "https://db.test";
process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role-test";
process.env.AUTOPILOT_SECRET = "test-machine-secret-for-v2-feed";
process.env.BRAND_TELEGRAM_BOT = "123:bot-token";
process.env.BRAND_TELEGRAM_CHAT = "@likelink_test";

const feed = await import("../radar-v2/edge/feed.js");
const { handle } = await import("../radar-v2/edge/index.js");
const { FORBIDDEN } = await import("../radar-v2/edge/public.js");

const HYPE = /!|מטורף|מהפכני|סוד|הזדמנות של פעם|תותח|החלטה חכמה|מדהים|ענק/;
const sha = (t) => createHash("sha256").update(t).digest("hex");
const TOKEN = "a".repeat(64);

test("quiet hours: Saturday and Friday from 15:00, Israel time", () => {
  assert.equal(feed.quietNow(Date.parse("2026-12-05T10:00:00Z")), true, "Saturday");
  assert.equal(feed.quietNow(Date.parse("2026-12-04T13:30:00Z")), true, "Friday 15:30 in Israel");
  assert.equal(feed.quietNow(Date.parse("2026-12-04T10:00:00Z")), false, "Friday 12:00 in Israel");
  assert.equal(feed.quietNow(Date.parse("2026-11-29T09:00:00Z")), false, "Sunday");
});

test("the posts say only what the record says, in the owner's tone", () => {
  const seal = feed.sealFacts({ d: "2026-11-30", root: "f".repeat(64), books: { g7: { lines: 60 }, a7: { lines: 30 }, w: { lines: 4 }, k: { lines: 1 } }, ots: [{}, {}], sig: { b64: "x" } });
  assert.equal(seal.claims, 90, "claims are the g/a books' lines; the weights and the key are not claims");
  const graded = feed.gradeFacts([
    ...Array.from({ length: 20 }, (_, i) => ({ result: i < 6 ? "HIT" : "MISS", v2_predictions: { d: "2026-11-30", h: 7, contender: "v2" } })),
    ...Array.from({ length: 20 }, (_, i) => ({ result: i < 5 ? "HIT" : "MISS", v2_predictions: { d: "2026-11-30", h: 7, contender: "rank" } })),
    { result: "UNREAD", v2_predictions: { d: "2026-11-30", h: 7, contender: "random" } },
  ]);
  assert.equal(graded.length, 1);
  // Changed 15.12: every line names its kind of claim ("צמיחה ·"), since the traps get a line of their own
  // (tests/v2Measures.test.mjs: the 12.12 post had added them into V2's growth line). The counts are unchanged.
  assert.deepEqual(graded[0].lines, ["צמיחה · רדאר V2: 6 מתוך 20", "צמיחה · הדירוג הפשוט: 5 מתוך 20"], "an unread claim is never counted");
  for (const f of [seal, graded[0]]) for (const v of [0, 1]) {
    const t = feed.render(f, v);
    assert.ok(!HYPE.test(t.text_he), t.text_he);
    assert.ok(!FORBIDDEN.test(t.text_en), t.text_en);
    assert.match(t.text_he, /https:\/\/likelink2\.vercel\.app\/api\/v2\/f\//, "every post carries its own counted link");
    assert.ok(!/aliexpress|item\//i.test(t.text_he), "no product before its reveal");
  }
  assert.equal(feed.sealFacts({ d: "2026-11-30", root: "f".repeat(64), books: { w: { lines: 4 } } }), null, "a day with no claim makes no post");
});

test("the wording: untried variants first, then the one with more clicks per post wins most draws", () => {
  assert.equal(feed.chooseVariant([], 2), 0);
  assert.equal(feed.chooseVariant([{ variant: 0, clicks: 3 }], 2), 1);
  const stats = [...Array.from({ length: 10 }, () => ({ variant: 0, clicks: 0 })), ...Array.from({ length: 10 }, () => ({ variant: 1, clicks: 9 }))];
  let ones = 0;
  let seed = 1;
  const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 200; i++) if (feed.chooseVariant(stats, 2, r) === 1) ones++;
  assert.ok(ones > 180, `the clicked variant wins (${ones}/200)`);
});

test("the Atom feed escapes the text", () => {
  const xml = feed.atom([{ id: "seal-20261130", text_he: "a < b & c", link: "https://likelink2.vercel.app/api/v2/f/seal-20261130", created_at: "2026-11-30T06:00:00Z" }]);
  assert.match(xml, /a &lt; b &amp; c/);
  assert.match(xml, /^<\?xml version="1.0" encoding="utf-8"\?><feed xmlns="http:\/\/www\.w3\.org\/2005\/Atom"/);
});

// ── the whole beat against a stand-in database and Telegram ─────────────────────────────────────
const T = {
  v2_flags: [], v2_growth_posts: [], v2_daily_digests: [{ d: "2026-12-06" }], v2_config: [{ name: "feed_cron", value: { sha: sha(TOKEN) } }],
  v2_ledger: [{ d: "2026-11-30", root: "f".repeat(64), books: { g7: { lines: 60 }, a7: { lines: 30 } }, ots: [{}], sig: { b64: "x" } }],
  v2_outcomes: [{ result: "HIT", graded_on: "2026-12-07", v2_predictions: { d: "2026-11-30", h: 7, contender: "v2" } }, { result: "MISS", graded_on: "2026-12-07", v2_predictions: { d: "2026-11-30", h: 7, contender: "rank" } }],
};
const telegram = [];
let telegramOk = true;
let proofLive = true;
let clock = Date.parse("2026-12-07T08:00:00Z"); // the database's now() for rows the stand-in writes
const cmp = (a, b) => String(a).localeCompare(String(b));
function keep(row, q) {
  for (const [k, v] of q) {
    if (["select", "order", "limit", "on_conflict"].includes(k)) continue;
    const [op, ...rest] = v.split("."); const val = rest.join(".");
    const x = row[k];
    if (op === "eq" && String(x) !== val) return false;
    if (op === "is" && !(val === "true" ? x === true : x == null)) return false;
    if (op === "gte" && !(x != null && cmp(x, val) >= 0)) return false;
    if (op === "gt" && !(x != null && cmp(x, decodeURIComponent(val)) > 0)) return false;
    if (op === "lt" && !(x != null && Number(x) < Number(val))) return false;
  }
  return true;
}
globalThis.fetch = async (u, init = {}) => {
  const url = new URL(String(u));
  const method = init.method || "GET";
  const body = init.body ? JSON.parse(init.body) : null;
  if (url.host === "api.telegram.org") {
    telegram.push(body);
    return new Response(JSON.stringify(telegramOk ? { ok: true, result: { message_id: 100 + telegram.length } } : { ok: false }), { status: telegramOk ? 200 : 400 });
  }
  // Changed 15.12: the feed sends a post only once its /proof page is public (radar-v2/edge/feed.js evidenceLive), so
  // the stand-in site answers a proof page with its own id; `proofLive = false` shows the post waiting.
  if (url.pathname.startsWith("/proof/")) return proofLive ? new Response(`<html><a href="${url.pathname}">${url.pathname.slice(7)}</a></html>`, { status: 200 }) : new Response("", { status: 404 });
  if (url.host !== "db.test") return new Response("", { status: 404 });
  const rest = url.pathname.replace("/rest/v1/", "");
  if (rest === "rpc/v2_feed_step") { const p = T.v2_growth_posts.find((x) => x.id === body.p_id); if (p && body.p_stage === "click") p.clicks = (p.clicks || 0) + 1; return new Response(null, { status: 204 }); }
  if (rest === "rpc/v2_feed_click") { const p = T.v2_growth_posts.find((x) => x.id === body.p_id); if (p) p.clicks = (p.clicks || 0) + 1; return new Response(null, { status: 204 }); }
  const rows = T[rest];
  if (!rows) return new Response("", { status: 404 });
  const q = url.searchParams;
  if (method === "GET") {
    let r = rows.filter((x) => keep(x, q));
    if (q.get("order")?.startsWith("d.desc")) r = [...r].sort((a, b) => cmp(b.d, a.d));
    if (q.get("limit")) r = r.slice(0, Number(q.get("limit")));
    return new Response(JSON.stringify(r), { status: 200 });
  }
  if (method === "POST") {
    for (const x of Array.isArray(body) ? body : [body]) {
      const key = rest === "v2_config" ? "name" : "id";
      const dup = rows.find((p) => p[key] === x[key]);
      if (dup) { if ((init.headers?.prefer || "").includes("merge")) Object.assign(dup, x); continue; }
      rows.push({ clicks: 0, attempts: 0, sent: {}, created_at: new Date(clock).toISOString(), ...x });
    }
    return new Response("", { status: 201 });
  }
  if (method === "PATCH") { for (const x of rows.filter((r) => keep(r, q))) Object.assign(x, body); return new Response(null, { status: 204 }); }
  return new Response("", { status: 405 });
};
const req = (path, { method = "GET", headers = {} } = {}) => handle(new Request(`https://vjitiuirqfysexsxdxqx.supabase.co/functions/v1/radar-v2${path}`, { method, headers }));

test("the schedule's beat: one post per event, Telegram's own id, nothing twice, the door closed to others", async () => {
  assert.equal((await req("/api/v2/feed/run", { method: "POST" })).status, 404, "no token: the door does not exist");
  assert.equal((await req("/api/v2/feed/run", { method: "POST", headers: { "x-v2-cron": "b".repeat(64) } })).status, 404, "a wrong token");
  const now = Date.parse("2026-12-07T08:00:00Z"); // Monday
  proofLive = false;
  const r0 = await feed.runFeed(now);
  assert.deepEqual(r0.created.sort(), ["grade-20261130-h7"], "the sealed day of 30.11 is no longer fresh on 7.12; the grades are");
  assert.deepEqual(r0.sent, [], "while its proof page is not public nothing is sent");
  assert.ok(r0.skipped.some((s) => /:evidence_http_404$/.test(s)));
  assert.equal(T.v2_growth_posts[0].attempts, 0, "waiting spends no attempt");
  proofLive = true;
  const r1 = await feed.runFeed(now);
  assert.equal(r1.quiet, false);
  assert.deepEqual(r1.created, [], "made once, sent when its page is public");
  assert.equal(r1.sent[0].telegram, "PUBLISHED");
  assert.equal(T.v2_growth_posts[0].sent.telegram, 101, "published only with Telegram's message id");
  assert.equal(T.v2_growth_posts[0].sent.webhook_state, "webhook_not_connected", "a channel without its secret is named, never pretended");
  assert.equal(r0.digest, true, "her device is told the daily report is in the room (once a day, on the first beat)");
  clock = now + 3_600_000;
  const r2 = await feed.runFeed(now + 3_600_000);
  assert.deepEqual(r2.created, [], "the next beat makes nothing twice");
  assert.equal(telegram.length, 1, "and sends nothing twice");
  assert.equal(r2.digest, undefined, "the report is announced once a day");

  // A fresh sealed day through the schedule's own token.
  // The beat runs on the real clock, so the newest sealed day is the real clock's own Israel day (10.12: a fixed
  // "2026-12-07" stopped being fresh three days later and this test failed on every branch).
  clock = Date.now();
  const today = new Date(clock + 2 * 3_600_000).toISOString().slice(0, 10);
  T.v2_ledger.push({ d: today, root: "e".repeat(64), books: { g7: { lines: 60 } }, ots: [], sig: null });
  telegramOk = false;
  const res = await req("/api/v2/feed/run", { method: "POST", headers: { "x-v2-cron": TOKEN } });
  assert.equal(res.status, 200);
  // The beat runs on the real clock: on Shabbat it rightly does nothing (and then the public list below
  // holds one post, not two: until 4.12 that count was asserted as two at every hour, so this test failed
  // on every run between Friday 15:00 and Saturday night, Israel time; the feed itself was right).
  const beatWasQuiet = Boolean((await res.json()).quiet);
  if (!beatWasQuiet) {
    const post = T.v2_growth_posts.find((p) => p.id === `seal-${today.replaceAll("-", "")}`);
    assert.ok(post, "the newest sealed day is posted");
    assert.equal(post.sent.telegram, undefined, "a refused send is never counted as published");
    assert.equal(post.attempts, 1, "it is tried again on the next beats");
  }
  telegramOk = true;

  // Saturday: nothing at all.
  T.v2_ledger.push({ d: "2026-12-12", root: "d".repeat(64), books: { g7: { lines: 60 } }, ots: [], sig: null });
  const sat = await feed.runFeed(Date.parse("2026-12-12T09:00:00Z"));
  assert.equal(sat.quiet, true);
  assert.equal(T.v2_growth_posts.some((p) => p.id === "seal-20261212"), false);

  // The public side: the list, the Atom file, the counted link (a preview bot is not a click).
  const list = await (await req("/api/v2/feed")).json();
  assert.ok(list.posts.length >= (beatWasQuiet ? 1 : 2));
  assert.ok(!FORBIDDEN.test(JSON.stringify(list)), "no engine word in the public list");
  const xml = await req("/api/v2/feed.xml");
  assert.match(xml.headers.get("content-type"), /application\/atom\+xml/);
  const bot = await req("/api/v2/f/grade-20261130-h7", { headers: { "user-agent": "TelegramBot (like TwitterBot)" } });
  assert.equal(bot.status, 302);
  assert.equal(T.v2_growth_posts.find((p) => p.id === "grade-20261130-h7").clicks, 0);
  const person = await req("/api/v2/f/grade-20261130-h7", { headers: { "user-agent": "Mozilla/5.0" } });
  // A person lands on the answer-first proof page; the first-party cookie names only the post and the channel.
  assert.match(person.headers.get("location"), /^https:\/\/likelink2\.vercel\.app\/proof\/grade-20261130-h7\?utm_source=web&/);
  assert.match(person.headers.get("set-cookie") || "", /^ll2_src=grade-20261130-h7\.web; Path=\/api\/v2; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax$/);
  assert.equal(bot.headers.get("set-cookie"), null, "a preview bot gets no cookie");
  assert.equal(T.v2_growth_posts.find((p) => p.id === "grade-20261130-h7").clicks, 1);
  assert.equal((await req("/api/v2/f/unknown-post")).status, 404);
});
