// 📣 Radar V2's reach (the owner, 29.11): answer-first proof pages and a sitemap built only from commitments and
// results, IndexNow and WebSub on every seal or grade, the channels' sealed details and their own counted links,
// the funnel credited from click to paid plan, and the governed evolution's gate (replay → p ≤ 0.05 with the
// security checks → a signed vault version → automatic rollback), whose notes carry rules and counts only.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

process.env.AUTOPILOT_SECRET ||= "test-machine-secret";
process.env.SUPABASE_URL ||= "https://db.test";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "srk";

const geo = await import("../radar-v2/edge/geo.js");
const ch = await import("../radar-v2/edge/channels.js");
const ev = await import("../radar-v2/edge/evolve.js");
const feed = await import("../radar-v2/edge/feed.js");
const { FORBIDDEN } = await import("../radar-v2/edge/public.js");
const sha = (t) => createHash("sha256").update(t).digest("hex");

const day = { d: "2026-11-30", root: sha("root"), prev: "0".repeat(64), chain: sha("chain"), books: { g7: { sha: sha("g7"), lines: 40 }, a7: { sha: sha("a7"), lines: 6 }, w: { sha: sha("w"), lines: 3 } }, ots: [{ cal: "a", b64: "x" }], sig: { alg: "Ed25519", kid: "0123456789abcdef", b64: "c2ln" } };

test("proof pages: the answer, the number and the SHA-256 first; Dataset + FAQPage; nothing of the engine", () => {
  assert.deepEqual(geo.parseProofId("seal-20261130"), { kind: "seal", d: "2026-11-30" });
  assert.deepEqual(geo.parseProofId("grade-20261130-h7"), { kind: "grade", d: "2026-11-30", h: 7 });
  assert.equal(geo.parseProofId("grade-20261130-h9"), null);
  assert.equal(geo.parseProofId("../../etc"), null);
  assert.equal(geo.claimsOf(day.books), 46, "growth and arrival lines only, never the weights book");
  const html = geo.sealPage(day);
  const top = html.slice(0, Math.ceil(html.length * 0.3));
  assert.ok(top.includes(day.root.slice(0, 16)) || html.indexOf(day.root) < html.length * 0.6, "the SHA-256 sits in the first part of the page");
  assert.match(html, /<h1>רדאר V2 נעל 46 תחזיות/);
  const ld = JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)[1]);
  assert.deepEqual(ld["@graph"].map((x) => x["@type"]), ["Dataset", "FAQPage"]);
  assert.equal(ld["@graph"][0].identifier, day.root);
  for (const q of ld["@graph"][1].mainEntity) assert.ok(html.includes(q.name), "the FAQ JSON-LD is the visible FAQ");
  assert.doesNotMatch(html, FORBIDDEN, "no engine word on a public page");
  assert.doesNotMatch(html.replace(/<!doctype[^>]*>/i, "").replace(/<style>[\s\S]*?<\/style>/, "").replace(/<[^>]+>/g, " "), /!/, "no exclamation mark in what the page says");
  assert.match(html, /content-security-policy|<meta name="robots" content="index,follow/);

  const rows = [
    ...Array.from({ length: 20 }, (_, i) => ({ result: i < 7 ? "HIT" : "MISS", lead_days: i < 7 ? 3 + i : null, v2_predictions: { d: "2026-11-30", h: 7, contender: "v2" } })),
    ...Array.from({ length: 20 }, (_, i) => ({ result: i < 4 ? "HIT" : "MISS", v2_predictions: { d: "2026-11-30", h: 7, contender: "rank" } })),
    { result: "UNREAD", v2_predictions: { d: "2026-11-30", h: 7, contender: "v2" } },
  ];
  const g = geo.gradeOf(rows, "2026-11-30", 7);
  assert.deepEqual(g.by.v2, { hits: 7, graded: 20 }, "an unread claim is never counted");
  assert.equal(g.leadMedian, 6);
  const gh = geo.gradePage(day, 7, g);
  assert.match(gh, /נבדקו 20 אחרי 7 ימים: 7 פגעו/);
  assert.doesNotMatch(gh, FORBIDDEN);
});

test("the sitemap lists every proof once, on the site's own host; IndexNow refuses any other host", () => {
  const xml = geo.sitemap([day, { d: "bad", root: "x" }], [{ id: "grade-20261130-h7", created_at: "2026-12-07T10:00:00Z" }, { id: "nope" }]);
  assert.equal((xml.match(/<loc>/g) || []).length, 7, "/, /v2, /en and each proof in Hebrew and in English");
  assert.match(xml, /en\/proof\/seal-20261130/);
  assert.match(xml, /proof\/seal-20261130/);
  assert.match(xml, /proof\/grade-20261130-h7<\/loc><lastmod>2026-12-07/);
  const body = geo.indexNowBody(["https://likelink2.vercel.app/proof/seal-20261130", "https://evil.example/x", "https://likelink2.vercel.app/proof/seal-20261130"]);
  assert.deepEqual(body.urlList, ["https://likelink2.vercel.app/proof/seal-20261130"]);
  assert.equal(body.keyLocation, `https://likelink2.vercel.app/${geo.GEO.indexNowKey}.txt`);
  assert.ok(readFileSync(`public/${geo.GEO.indexNowKey}.txt`, "utf8").includes(geo.GEO.indexNowKey), "the key file is on the site");
  assert.equal(geo.indexNowBody(["https://evil.example/"]), null);
});

test("announce: IndexNow and the WebSub hub are asked, a failure is a code, never a throw", async () => {
  const calls = [];
  const r = await geo.announce(["https://likelink2.vercel.app/proof/seal-20261130"], async (url, init) => { calls.push([url, init.body]); return new Response(null, { status: url.includes("indexnow") ? 202 : 204 }); });
  assert.deepEqual(r, { indexnow: 202, websub: 204 });
  assert.match(calls[1][1], /hub\.mode=publish&hub\.url=https%3A%2F%2Flikelink2\.vercel\.app%2Fapi%2Fv2%2Ffeed\.xml/);
  const down = await geo.announce(["https://likelink2.vercel.app/"], async () => { throw new Error("down"); });
  assert.deepEqual(down, { indexnow: "unreachable", websub: "unreachable" });
});

test("channels: details are checked before they are kept, each post carries its own counted link", async () => {
  assert.equal(ch.cleanDetails("bluesky", { handle: "@likelink.bsky.social", appPassword: "abcd-efgh-ijkl-mnop" }).handle, "likelink.bsky.social");
  assert.equal(ch.cleanDetails("bluesky", { handle: "x", appPassword: "my real password" }), null, "never the account's own password");
  assert.equal(ch.cleanDetails("mastodon", { instance: "http://plain.example", token: "a".repeat(40) }), null, "https only");
  assert.ok(ch.cleanDetails("youtube", { clientId: "123456789012-abc123def456ghi.apps.googleusercontent.com", clientSecret: "GOCSPX-abcdef123", refreshToken: "1//0abcdefghijklmnopqrstuv" }));
  const text = ch.fitText(["שורה ראשונה", "שורה שנייה ארוכה ".repeat(30)], "https://likelink2.vercel.app/api/v2/f/seal-20261130?c=bluesky", 120);
  assert.ok(text.length <= 120 && text.endsWith("?c=bluesky"));
  const rec = ch.bskyRecord("שלום https://x.test/a", "https://x.test/a");
  const bytes = new TextEncoder().encode(rec.text);
  assert.equal(new TextDecoder().decode(bytes.slice(rec.facets[0].index.byteStart, rec.facets[0].index.byteEnd)), "https://x.test/a", "the link facet points at the link's own bytes");
  const sent = [];
  const fake = async (url, init) => {
    sent.push(url);
    if (url.endsWith("createSession")) return Response.json({ accessJwt: "jwt", did: "did:plc:x", handle: "likelink.bsky.social" });
    if (url.endsWith("createRecord")) {
      // The owner, 29.11: no link in a post's body. The post goes out without it; the counted link is its first reply.
      const rec = JSON.parse(init.body).record;
      if (!rec.reply) { assert.doesNotMatch(rec.text, /https?:/); return Response.json({ uri: "at://did:plc:x/app.bsky.feed.post/1", cid: "c1" }); }
      assert.match(rec.text, /\?c=bluesky$/);
      assert.equal(rec.reply.root.uri, "at://did:plc:x/app.bsky.feed.post/1");
      return Response.json({ uri: "at://did:plc:x/app.bsky.feed.post/2", cid: "c2" });
    }
    return new Response(null, { status: 500 });
  };
  const r = await ch.sendTo("bluesky", { handle: "likelink.bsky.social", appPassword: "abcd-efgh-ijkl-mnop" }, { id: "seal-20261130", text_he: "רדאר V2 · 30.11.2026\nננעלו 46 תחזיות.\nאימות: https://likelink2.vercel.app/api/v2/f/seal-20261130" }, fake);
  assert.deepEqual(r, { id: "at://did:plc:x/app.bsky.feed.post/1" });
  const refused = await ch.checkDetails("mastodon", { instance: "https://m.example", token: "t".repeat(30) }, async () => new Response(null, { status: 401 }));
  assert.deepEqual(refused, { ok: false, code: "mastodon_401" });
});

test("the funnel decides the wording: a paid plan outweighs clicks, and a promoted version is preferred 4 in 5", () => {
  assert.equal(feed.postValue({ clicks: 10 }), 10);
  assert.equal(feed.postValue({ clicks: 2, signups: 1, revenue: 149 }), 2 + 25 + 149 * 0.2);
  const stats = [
    ...Array.from({ length: 30 }, () => ({ variant: 0, clicks: 6 })),
    ...Array.from({ length: 30 }, (_, i) => ({ variant: 1, clicks: 2, signups: i % 3 === 0 ? 1 : 0, revenue: i % 6 === 0 ? 149 : 0 })),
  ];
  let ones = 0;
  for (let i = 0; i < 200; i++) if (feed.chooseVariant(stats, 2, Math.random) === 1) ones++;
  assert.ok(ones > 140, `the variant that brings paying subscribers wins (${ones}/200)`);
  let pref = 0;
  for (let i = 0; i < 400; i++) if (feed.chooseVariant([{ variant: 0, clicks: 50 }, { variant: 1, clicks: 0 }], 2, Math.random, 1) === 1) pref++;
  assert.ok(pref > 280 && pref < 360, `a promoted version is used about 4 times in 5 (${pref}/400)`);
  assert.equal(feed.forChannel("אימות: https://l.test/f/x", "https://l.test/f/x", "telegram"), "אימות: https://l.test/f/x?c=telegram");
});

test("the governed gate: replay needs p ≤ 0.05 on enough posts; rollback only on a clear fall; the canary's sign test", () => {
  const few = ev.replay([{ angle: "proof", variant: 0, clicks: 9 }, { angle: "proof", variant: 1, clicks: 1 }], feed.postValue);
  assert.equal(few.proof.verdict, "INSUFFICIENT");
  const many = ev.replay([
    ...Array.from({ length: 25 }, (_, i) => ({ angle: "proof", variant: 0, clicks: 8 + (i % 3) })),
    ...Array.from({ length: 25 }, (_, i) => ({ angle: "proof", variant: 1, clicks: 2 + (i % 2) })),
  ], feed.postValue);
  assert.equal(many.proof.verdict, "BETTER");
  assert.equal(many.proof.best, 0);
  assert.ok(many.proof.p <= 0.05);
  assert.equal(ev.shouldRollBack({ n: 12, mean: 2, var: 1 }, { n: 30, mean: 8, var: 2 }), true);
  assert.equal(ev.shouldRollBack({ n: 4, mean: 0, var: 0 }, { n: 30, mean: 8, var: 2 }), false, "too few posts since the promotion");
  assert.equal(ev.signTest(9, 1) < 0.05, true);
  assert.equal(ev.signTest(5, 5), 1);
  const morning = (d, c, v2) => [...Array.from({ length: 10 }, (_, i) => ({ result: i < c ? "HIT" : "MISS", v2_predictions: { d, h: 7, contender: "canary" } })), ...Array.from({ length: 10 }, (_, i) => ({ result: i < v2 ? "HIT" : "MISS", v2_predictions: { d, h: 7, contender: "v2" } }))];
  const rows = Array.from({ length: 12 }, (_, i) => morning(`2026-12-${String(i + 1).padStart(2, "0")}`, 6, 3)).flat();
  assert.equal(ev.canaryVerdict(rows).verdict, "PROMOTION_DUE");
  assert.equal(ev.canaryVerdict(rows.slice(0, 40)).verdict, "INSUFFICIENT");
  const notes = ev.notesText({ at: "2026-12-14T02:41:00Z", replay: many, canary: ev.canaryVerdict(rows), versions: [{ version: "copy-proof-20261214-v0", kind: "copy", status: "live", sha: sha("c"), at: "2026-12-14T02:41:00Z" }] });
  assert.match(notes, /variant 0 leads on value per post/);
  assert.doesNotMatch(notes, /₪|\brevenue\b|ILS|\d+\.\d+ ₪/, "no amount of money in notes that reach the public repository");
});

test("wiring: the funnel's RPC, the cookie read on sign-up, the paid step in shekels only, the new doors routed", () => {
  const account = readFileSync("radar-v2/edge/account.js", "utf8");
  assert.match(account, /src_post: src\.post, src_channel: src\.channel/);
  assert.match(account, /if \(src\) await step\(src\.post, src\.channel, "signup"\)/);
  assert.match(account, /fx\.currency === CURRENCY && fx\.amount > 0/);
  assert.deepEqual(account.match(/export function sourceOf[\s\S]*?\n}/)[0].includes("ll2_src="), true);
  const index = readFileSync("radar-v2/edge/index.js", "utf8");
  for (const r of ["geoRoute", "shortsRoute", "evolveRoute"]) assert.match(index, new RegExp(`await ${r}\\(`));
  const sql = readFileSync("radar-v2/supabase/v2_growth.sql", "utf8");
  assert.match(sql, /force row level security/);
  assert.match(sql, /revoke all on public\.v2_growth_events from public, anon, authenticated/);
  assert.match(sql, /v2_growth_events_no_change before update or delete/);
  const vercel = JSON.parse(readFileSync("vercel.json", "utf8"));
  const rw = (src) => (vercel.rewrites || []).find((r) => r.source === src);
  // The pages are the site's own static files (a function's HTML reaches the browser as text/plain): tests/v2Pages.test.mjs.
  assert.equal(rw("/proof/:id")?.destination, "https://hen63165-dotcom.github.io/likelink/proof/:id");
  assert.equal(rw("/sitemap-v2.xml")?.destination, "https://hen63165-dotcom.github.io/likelink/sitemap-v2.xml");
});
