// 🎬 Radar V2's creative factory: facts only from verified public records, versioned templates, a package with
// no link in any post's body, and a QA gate that refuses reversed Hebrew, hype, leaks, untraceable numbers or
// dates, a hash that is not the verified root, a missing trigger word or an over-long post.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  CHANNEL_CODES, CREATIVE, KINDS, LEAK, LIMITS, REEL_TEMPLATES, CAROUSEL_TEMPLATES, POST_TEMPLATES,
  buildPackage, cleanLink, creativeFacts, creativeQa, dm, factWhitelist, fitLines, ocrVerdict, parseCleanSlug,
  reversedWords, similarity, wornTemplates,
} from "../radar-v2/lib/creative.js";

const ROOT = "30d31d0afd8a2b67abe9fbef0a887b9c24a6b309256c1a7516e895d9a174ed3e";
const board = {
  ledger: { d: "2026-11-28", sha256: ROOT, count: 13 },
  anchors: { list: [{ d: "2026-11-27", height: 977779 }] },
  record: { calls: 3, graded: 0, hits: 0, pending: 3, nextDue: "2026-12-05" },
  fresh: { record: { calls: 6, graded: 0, hits: 0, pending: 6, nextDue: "2026-12-04" } },
};
const verified = { v1Root: true, v1Sig: true, anchor: true };
const facts = () => creativeFacts({ board, today: "2026-11-29", verified });

test("facts come only from verified records, never a day after today", () => {
  const f = facts();
  assert.equal(f.subject.system, "V1");
  assert.equal(f.subject.n, 13);
  assert.deepEqual(f.anchor, { d: "2026-11-27", height: 977779 });
  assert.deepEqual(f.open, { pending: 9, due: "2026-12-04", inDays: 5, products: 6, trends: 3 });
  assert.deepEqual([f.subject.name, f.subject.unit], ["הרדאר", "נעילות מאומתות"], "the system is named, and a lock is never a 'book'");
  assert.equal(f.graded, null);
  assert.deepEqual(f.test, { morning: 1, of: 30 });
  assert.equal(creativeFacts({ board, today: "2026-11-29", verified: { v1Root: true, v1Sig: false } }), null, "an unchecked signature is no subject");
  assert.equal(creativeFacts({ board: { ...board, ledger: { ...board.ledger, d: "2026-11-30" } }, today: "2026-11-29", verified }), null, "a future seal is refused");
  assert.equal(creativeFacts({ board, today: "2026-11-29", verified: { v1Root: true, v1Sig: true } }).anchor, null, "an unverified anchor is left out");
  // V2 wins once a locked day verifies; a NO_LOCK day or an unverified chain does not.
  const pulse = { sealedDays: 1, chainOk: true, latest: { d: "2026-11-30", root: ROOT, claims: 120, signed: true, lock: "LOCK" } };
  assert.equal(creativeFacts({ pulse, board, today: "2026-11-30", verified: { ...verified, v2: true } }).subject.system, "V2");
  assert.equal(creativeFacts({ pulse: { ...pulse, latest: { ...pulse.latest, lock: "NO_LOCK" } }, board, today: "2026-11-30", verified: { ...verified, v2: true } }).subject.system, "V1");
  assert.equal(creativeFacts({ pulse, board, today: "2026-11-30", verified }).subject.system, "V1");
});

test("a V2 package names no Bitcoin block: the board's anchors are the existing radar's (1.12)", async () => {
  const { ownAnchor } = await import("../scripts/radar-v2/creative.mjs");
  const pulse = { sealedDays: 2, chainOk: true, nextGrade: "2026-12-03", latest: { d: "2026-12-01", root: ROOT, claims: 387, signed: true, lock: "LOCK" } };
  const v2 = ownAnchor(creativeFacts({ pulse, board, today: "2026-12-01", verified: { ...verified, v2: true } }));
  assert.equal(v2.subject.system, "V2");
  assert.equal(v2.anchor, null);
  const pkg = buildPackage(v2);
  const texts = [...Object.values(pkg.posts), ...pkg.reel.scenes.map((x) => `${x.caption} ${x.say}`), ...pkg.carousel.slides.map((x) => `${x.title} ${x.body}`)];
  for (const text of texts) assert.doesNotMatch(text, /977,?779|בבלוק|בלוק \d|#ביטקוין/, text);
  const qa = creativeQa(pkg, v2);
  assert.ok(qa.ok, JSON.stringify(qa.checks.filter((x) => !x.ok)));
  // The existing radar keeps its own verified block.
  assert.deepEqual(ownAnchor(facts()).anchor, { d: "2026-11-27", height: 977779 });
  assert.equal(ownAnchor(null), null);
});

test("a V2 trap warning names V2's own checked block for its day, and passes the gate (2.12)", async () => {
  const { ownAnchor } = await import("../scripts/radar-v2/creative.mjs");
  // Wednesday 2.12: V2 sealed 10 trap warnings; its own run anchored 2.12 in block 978,400 (and 1.12 in 978,266).
  const pulse = { sealedDays: 3, chainOk: true, nextGrade: "2026-12-03", latest: { d: "2026-12-02", root: ROOT, claims: 400, traps: 10, signed: true, lock: "LOCK" } };
  const make = (list) => ownAnchor(creativeFacts({ pulse, board, today: "2026-12-02", verified: { ...verified, v2: true } }), { list });
  const anchors = [{ d: "2026-12-02", height: 978401 }, { d: "2026-12-02", height: 978400 }, { d: "2026-12-01", height: 978266 }];
  const f = make(anchors);
  assert.equal(f.subject.system, "V2");
  assert.deepEqual(f.anchor, { d: "2026-12-02", height: 978400 });
  const pkg = buildPackage(f);
  assert.equal(pkg.format, "trapwarn");
  const texts = [...Object.values(pkg.posts), ...pkg.reel.scenes.map((x) => `${x.caption} ${x.say}`), ...pkg.carousel.slides.map((x) => `${x.title} ${x.body}`)];
  for (const text of texts) assert.doesNotMatch(text, /977,?779|978,?266/, text);
  const qa = creativeQa(pkg, f);
  assert.ok(qa.ok, JSON.stringify(qa.checks.filter((x) => !x.ok)));
  // No block for its own day → no block at all, never another day's or the existing radar's.
  assert.equal(make([{ d: "2026-12-01", height: 978266 }]).anchor, null);
  assert.equal(make([]).anchor, null);
  // A live day keeps no block even when its day is anchored (its slide speaks of the previous day).
  const live = ownAnchor(creativeFacts({ pulse: { ...pulse, latest: { ...pulse.latest, traps: 0 } }, board, today: "2026-12-02", verified: { ...verified, v2: true } }), { list: anchors });
  assert.equal(live.anchor, null);
});

test("the system's own name is no number: a live V2 package passes on a day no fact equals 2 (2.12)", () => {
  // 2.12: the first grade 1 day away, no trap warning — the 2 of "רדאר V2" was counted as an untraced number.
  const pulse = { sealedDays: 3, chainOk: true, nextGrade: "2026-12-03", latest: { d: "2026-12-02", root: ROOT, claims: 400, traps: 0, signed: true, lock: "LOCK" } };
  const f = creativeFacts({ pulse, board, today: "2026-12-02", verified: { ...verified, v2: true } });
  f.anchor = null;
  const pkg = buildPackage(f);
  assert.equal(pkg.format, "live");
  assert.ok([...Object.values(pkg.posts), ...pkg.reel.scenes.map((x) => x.caption)].some((t) => t.includes("רדאר V2")));
  const qa = creativeQa(pkg, f);
  assert.ok(qa.ok, JSON.stringify(qa.checks.filter((x) => !x.ok)));
  // Only the name: a number nothing traces is still refused.
  const bad = { ...pkg, posts: { ...pkg.posts, telegram: pkg.posts.telegram.replace("רדאר V2", "רדאר V2 עם 7 תחזיות") } };
  assert.ok(creativeQa(bad, f).checks.some((x) => x.id === "numbers_traceable" && !x.ok));
});

test("every template builds a package that passes the gate, with no link or UTM in any post", () => {
  for (let r = 0; r < REEL_TEMPLATES.length; r++) for (let c = 0; c < CAROUSEL_TEMPLATES.length; c++) for (let p = 0; p < POST_TEMPLATES.length; p++) {
    const pkg = buildPackage(facts(), { variants: { reel: r, carousel: c, post: p } });
    const qa = creativeQa(pkg, facts());
    assert.ok(qa.ok, `${pkg.templates.reel} ${pkg.templates.carousel} ${pkg.templates.post}: ${JSON.stringify(qa.checks.filter((x) => !x.ok))}`);
    for (const [ch, text] of Object.entries(pkg.posts)) {
      assert.doesNotMatch(text, /https?:|utm_|www\./, ch);
      if (LIMITS[ch]) assert.ok([...text].length <= LIMITS[ch], ch);
    }
    assert.equal(pkg.carousel.slides.length, CREATIVE.slides);
    assert.match(pkg.pinned.reel, /^דף האימות 👈 https:\/\/likelink2\.vercel\.app\/l\/cr-20261129-r\.ig$/);
  }
  const pkg = buildPackage(facts());
  assert.equal(pkg.id, "cr-20261129");
  assert.equal(pkg.format, "live", "only the format whose facts exist: open, sealed forecasts (no graded hit or trap yet)");
  assert.match(pkg.posts.telegram, /הרדאר נעל 6 מוצרים חדשים ו־3 טרנדים/);
  assert.match(pkg.posts.telegram, /המעטפה הראשונה נפתחת ב־4\.12, גם אם זו החטאה/);
  assert.match(pkg.posts.telegram, /בבלוק 977,779/);
  assert.match(pkg.posts.instagram, /קריינות: קול ממוחשב/);
  // The 80/20 order: what is at stake first, the Bitcoin seal only at the end.
  const crypto = /SHA|ביטקוין|בלוק|[0-9a-f]{8}…/;
  assert.doesNotMatch(`${pkg.reel.scenes[0].caption} ${pkg.reel.scenes[0].say} ${pkg.reel.scenes[1].caption} ${pkg.reel.scenes[2].caption}`, crypto);
  assert.doesNotMatch(`${pkg.carousel.slides.slice(0, 4).map((x) => `${x.title} ${x.body}`).join(" ")}`, crypto);
  assert.doesNotMatch(pkg.posts.telegram.split("\n").slice(0, 3).join(" "), crypto);
  assert.match(`${pkg.reel.scenes[3].caption}`, /ביטקוין/);
  for (const t of [JSON.stringify(pkg.reel), JSON.stringify(pkg.carousel), ...Object.values(pkg.posts)]) assert.doesNotMatch(t, /ספרים|טביעה/);
});

test("the gate refuses each kind of fault", () => {
  const f = facts();
  const ok = buildPackage(f);
  const failed = (mut) => { const p = structuredClone(ok); mut(p); return creativeQa(p, f).checks.filter((c) => !c.ok).map((c) => c.id); };
  assert.ok(failed((p) => { const [first, ...rest] = p.posts.telegram.split("\n"); p.posts.telegram = [[...first].reverse().join(""), ...rest].join("\n"); }).includes("hebrew_direction"), "a line typed backwards (a non-final letter closes a word)");
  assert.ok(failed((p) => { p.reel.scenes[0].caption = "רדאר!"; }).includes("no_exclamation"));
  assert.ok(failed((p) => { p.posts.bluesky = `הכי טוב בעולם\n${p.posts.bluesky}`; }).includes("no_hype"));
  assert.ok(failed((p) => { p.carousel.slides[1].body = "the weights of the radar"; }).includes("no_leak"));
  assert.ok(failed((p) => { p.posts.mastodon = `${p.posts.mastodon}\nAUTOPILOT_SECRET`; }).includes("no_leak"));
  assert.ok(failed((p) => { p.posts.threads = `https://likelink2.vercel.app/?utm_source=x\n${p.posts.threads}`; }).includes("no_link_in_body"));
  assert.ok(failed((p) => { p.posts.facebook = `במסלול החינמי עד 5 מוצרים\n${p.posts.facebook}`; }).includes("no_limit_line"));
  assert.ok(failed((p) => { p.reel.scenes[3].say = "71 תחזיות פגעו"; }).includes("numbers_traceable"), "a number not in the facts");
  assert.ok(failed((p) => { p.carousel.slides[4].body = "הציון ב־9.12"; }).includes("dates_traceable"), "a date not in the facts");
  assert.ok(failed((p) => { p.carousel.slides[2].mono = "deadbeef…0000"; }).includes("hash_matches"), "a hash that is not the root");
  assert.ok(failed((p) => { p.subject.root = "0".repeat(64); }).includes("hash_verified"));
  assert.ok(failed((p) => { p.posts.telegram = p.posts.telegram.split("\n").slice(0, -1).join("\n"); }).includes("trigger_last"));
  assert.ok(failed((p) => { p.posts.bluesky = `${"א".repeat(320)}\nכתבו "רדאר"`; }).includes("lengths"));
  assert.ok(failed((p) => { p.reel.scenes[0].caption = "שורה אחת\nשורה שתיים\nשורה שלוש"; }).includes("captions_short"));
  assert.ok(failed((p) => { p.posts.instagram = p.posts.instagram.replace(CREATIVE.voiceLabel, ""); }).includes("voice_label"));
  // The renderer's own measurements: format, OCR direction, spelling, slides.
  // The owner's four Hebrew rules.
  assert.ok(failed((p) => { p.reel.scenes[1].caption = "13 ספרים\nננעלו לפני שהשוק זז"; }).includes("no_books_word"));
  assert.ok(failed((p) => { p.carousel.slides[4].body = "שינוי של אות אחת משנה את כל הטביעה."; }).includes("no_tviah_word"));
  assert.ok(failed((p) => { p.carousel.slides[0].body = "לא בדיעבד, ולא לפי מי שצעק הכי חזק."; }).includes("no_lo_word"), "the owner, 16.11: public copy says what is");
  assert.ok(failed((p) => { p.reel.scenes[1].caption = "מלאי שלא הוזמן\nהוא כסף בכיס"; }).includes("no_lo_word"), "with a prefix too");
  assert.ok(failed((p) => { p.posts.whatsapp = `28.11: 13 ננעלו\n${p.posts.whatsapp}`; }).includes("date_line_alone"), "a date beside another number reads as a clock");
  assert.ok(failed((p) => { p.reel.scenes[1].caption = "ננעלו לפני שהשוק\nזז"; }).includes("no_widow"));
  const m = { seconds: 15.2, width: 1080, height: 1920, codec: "h264", audio: "aac", slides: 6, unknownWords: [], widows: [], ocr: [ocrVerdict("hook", "ננעלו לפני שהשוק זז", "ננעלו לפני שהשוק זז")] };
  assert.ok(creativeQa(ok, f, { measured: m }).ok);
  assert.ok(creativeQa(ok, f, { measured: { ...m, widows: ["carousel.seal.body:זז"] } }).checks.find((c) => c.id === "no_widow_rendered").ok === false, "a word alone on the last rendered line");
  assert.ok(creativeQa(ok, f, { measured: { ...m, seconds: 24 } }).checks.find((c) => c.id === "duration").ok === false);
  assert.ok(creativeQa(ok, f, { measured: { ...m, unknownWords: ["תחזיתות"] } }).checks.find((c) => c.id === "spelling").ok === false);
  const rev = ocrVerdict("hook", "ננעלו לפני שהשוק זז", [..."ננעלו לפני שהשוק זז"].reverse().join(""));
  assert.ok(rev.backward > rev.forward, "a reversed render reads closer to the reversed words");
  assert.ok(creativeQa(ok, f, { measured: { ...m, ocr: [rev] } }).checks.find((c) => c.id === "ocr_hebrew").ok === false);
});

test("the gate's leak words are the function's own FORBIDDEN words", () => {
  const src = readFileSync(new URL("../radar-v2/edge/public.js", import.meta.url), "utf8");
  const m = /export const FORBIDDEN = \/(.+)\/i;/.exec(src);
  assert.ok(m, "FORBIDDEN found");
  assert.equal(LEAK.source, m[1]);
});

test("helpers: dates, links, slugs, fitting, direction, similarity, wear", () => {
  assert.equal(dm("2026-12-04"), "4.12");
  assert.equal(cleanLink("cr-20261129", "carousel", "telegram"), "https://likelink2.vercel.app/l/cr-20261129-c.tg");
  assert.deepEqual(parseCleanSlug("cr-20261129-r.ig"), { post: "cr-20261129-r", channel: "instagram" });
  assert.equal(parseCleanSlug("cr-20261129-r.zz"), null);
  assert.equal(parseCleanSlug("../etc"), null);
  assert.equal(Object.keys(CHANNEL_CODES).length, 9);
  assert.equal(fitLines(["אחת", "x".repeat(50), "שלוש", "כתבו \"רדאר\""], 30), "אחת\nשלוש\nכתבו \"רדאר\"");
  assert.deepEqual(reversedWords("הרדאר נעל ספרים"), []);
  assert.deepEqual(reversedWords("םירפס לענ"), ["םירפס", "לענ"]);
  assert.equal(similarity("שלום", "שלום"), 1);
  assert.ok(factWhitelist(facts()).numbers.has("977779"));
  const posts = [];
  for (let i = 0; i < 20; i++) posts.push({ angle: KINDS.reel, variant: 0, created_at: `2026-12-${String(i + 1).padStart(2, "0")}`, clicks: i < 10 ? 10 : 1 });
  assert.deepEqual(wornTemplates(posts, (p) => p.clicks), [{ angle: "cr_reel", variant: 0, early: 10, late: 1 }]);
  assert.deepEqual(wornTemplates(posts.slice(0, 15), (p) => p.clicks), [], "too few posts to call it worn");
});

test("a stored package is approved or published only if today's gate still passes it (29.11: the morning's '13 ספרים' reel)", async () => {
  const { gateNow } = await import("../radar-v2/edge/creative.js");
  const f = facts();
  const pkg = buildPackage(f);
  assert.equal(gateNow({ pkg, facts: f, qa: { ok: true } }).ok, true);
  const old = structuredClone(pkg);
  old.reel.scenes[0].caption = "13 ספרים\nננעלו לפני שהשוק זז";
  assert.equal(gateNow({ pkg: old, facts: f, qa: { ok: true, checks: [] } }).ok, false, "its old 'ok' is never enough");
  assert.equal(gateNow({ pkg, facts: null, qa: { ok: true } }).ok, false, "no stored facts: held");
  assert.equal(gateNow({ pkg, facts: f, qa: { ok: false } }).ok, false);
  const src = readFileSync("radar-v2/edge/creative.js", "utf8");
  assert.equal((src.match(/if \(!gateNow\(row\)\.ok\)/g) || []).length, 2, "both the approval and the publish run it");
});

test("the function's side: files on its own release, quiet hours equal to the feed's, no link in a post's body", async () => {
  const { filesOk, QUEUE } = await import("../radar-v2/edge/creative.js");
  const { quietNow, telegramBody } = await import("../radar-v2/edge/feed.js");
  const { quietIsrael } = await import("../radar-v2/lib/creative.js");
  const { postThenLink } = await import("../radar-v2/edge/channels.js");
  const u = (f) => `${QUEUE.release}${f}`;
  const files = { reel: u("cr-20261129-reel.mp4"), poster: u("cr-20261129-poster.jpg"), slides: [1, 2, 3, 4, 5, 6].map((i) => u(`cr-20261129-s${i}.png`)) };
  assert.ok(filesOk(files));
  assert.ok(!filesOk({ ...files, reel: "https://evil.example/x.mp4" }));
  assert.ok(!filesOk({ ...files, slides: files.slides.slice(0, 5) }));
  assert.ok(!filesOk({ ...files, reel: u("../x.mp4") }));
  for (const t of ["2026-12-04T12:00:00Z", "2026-12-04T13:30:00Z", "2026-12-05T10:00:00Z", "2026-12-06T08:00:00Z", "2026-12-04T11:59:00Z"]) assert.equal(quietIsrael(Date.parse(t)), quietNow(Date.parse(t)), t);
  assert.equal(telegramBody("שורה\nאימות: https://likelink2.vercel.app/api/v2/f/x\nסוף"), "שורה\nסוף");
  const calls = [];
  const fake = async (url, init) => { calls.push({ url, body: init?.body ? JSON.parse(init.body) : null }); return Response.json({ id: calls.length === 1 ? "111" : "222" }); };
  const r = await postThenLink("mastodon", { instance: "https://m.example", token: "t".repeat(30) }, "פוסט בלי קישור", "https://likelink2.vercel.app/l/cr-20261129-p.ma", fake);
  assert.deepEqual(r, { id: "111" });
  assert.doesNotMatch(calls[0].body.status, /https?:/);
  assert.equal(calls[1].body.in_reply_to_id, "111");
  assert.match(calls[1].body.status, /\/l\/cr-20261129-p\.ma$/);
});

test("the visuals: an envelope, a blurred locked card with its countdown, the stamp, a relative chart, the trap sign", async () => {
  const { heb, visualHtml } = await import("../scripts/radar-v2/creative.mjs");
  const hit = { d: "2026-11-30", h: 3, pct: 32, line: 10 };
  const trap = { d: "2026-11-30", h: 3, pct: 4, line: 10 };
  for (const v of ["envelope", "stamp", "question", "cta", "trap"]) assert.match(visualHtml(v, {}), /^<svg class="vis/);
  assert.match(visualHtml("blur", {}, { countdown: 5 }), /עוד <b>5<\/b> ימים/);
  assert.doesNotMatch(visualHtml("blur", {}, {}), /עוד/, "no countdown without a measured number of days");
  assert.match(visualHtml("curve", { hit }), /אחרי 3 ימים/);
  assert.match(visualHtml("curve", { trap }), /stroke-dasharray="10 8"/, "the trap's chart draws its line");
  // 24.12: a rise of 17% was drawn as a fall; the bars keep their true ratio and time runs from the right.
  const bar = (svg, k) => { const m = new RegExp(`data-bar="${k}" x="(\\d+)" y="([\\d.]+)" width="80" height="([\\d.]+)"`).exec(svg); return { x: +m[1], h: +m[3] }; };
  for (const pct of [4, 17, 60, 200]) {
    const svg = visualHtml("curve", { hit: { h: 3, pct } });
    assert.ok(Math.abs(bar(svg, "after").h / bar(svg, "base").h - (1 + pct / 100)) < 0.02, `${pct}% is drawn as ${pct}%`);
    assert.ok(bar(svg, "base").x > bar(svg, "after").x, "the seal's day on the right");
  }
  const fell = visualHtml("curve", { trap: { h: 3, pct: -20, line: 10 } });
  assert.ok(bar(fell, "after").h < bar(fell, "base").h, "a fall is drawn as a fall");
  assert.equal(heb("רדאר V2: 7 מתוך 10"), "רדאר <bdi>V2</bdi>: 7 מתוך 10");
  assert.equal(visualHtml("curve", {}), "", "no chart without a graded claim");
  for (const v of ["envelope", "blur", "stamp", "curve", "trap"]) assert.doesNotMatch(visualHtml(v, { hit }, { countdown: 2 }).replace(/font-weight/g, ""), /weight|threshold|score/i);
});

test("word is word: a silent reel's posts never carry the computer-voice label; a voiced one always does", async () => {
  const { withoutVoiceLabel } = await import("../radar-v2/lib/creative.js");
  const f = facts();
  const pkg = buildPackage(f);
  const m = { seconds: 15.2, width: 1080, height: 1920, codec: "h264", audio: "aac", slides: 6, unknownWords: [], widows: [], ocr: [ocrVerdict("hook", "שלום עולם", "שלום עולם")] };
  assert.equal(creativeQa(pkg, f, { measured: { ...m, voice: "he-IL-HilaNeural" } }).checks.find((c) => c.id === "voice_label").ok, true);
  assert.equal(creativeQa(pkg, f, { measured: { ...m, voice: "none" } }).checks.find((c) => c.id === "voice_label").ok, false, "a label on a silent reel is refused");
  const silent = withoutVoiceLabel(pkg);
  assert.equal(creativeQa(silent, f, { measured: { ...m, voice: "none" } }).checks.find((c) => c.id === "voice_label").ok, true);
  assert.ok(Object.values(silent.posts).every((t) => !t.includes(CREATIVE.voiceLabel)));
});

test("Telegram: the function's environment first, else the owner's bot from the vault (one service-role reader); an unreadable vault is 'not connected'", async () => {
  const { telegramCreds, vaultSecret } = await import("../radar-v2/edge/io.js");
  const saved = { b: process.env.BRAND_TELEGRAM_BOT, c: process.env.BRAND_TELEGRAM_CHAT };
  delete process.env.BRAND_TELEGRAM_BOT; delete process.env.BRAND_TELEGRAM_CHAT;
  try {
    const asked = [];
    const fake = async (path, init) => { asked.push([path, JSON.parse(init.body).n]); return { v2_tg_bot: "123456:" + "a".repeat(30), v2_tg_chat: "@likelink_deals" }[JSON.parse(init.body).n]; };
    const c = await telegramCreds(fake);
    assert.equal(c.chat, "@likelink_deals");
    assert.match(c.bot, /^123456:/);
    assert.deepEqual(asked.map(([p]) => p), ["rpc/v2_channel_secret", "rpc/v2_channel_secret"], "the one reader, nothing else");
    assert.equal(await vaultSecret("v2_tg_missing", async () => { throw new Error("db"); }), "", "a failed read is empty, never an error text");
    process.env.BRAND_TELEGRAM_BOT = "999999:" + "b".repeat(30); process.env.BRAND_TELEGRAM_CHAT = "@env_chat";
    assert.deepEqual(await telegramCreds(async () => { throw new Error("must not be asked"); }), { bot: process.env.BRAND_TELEGRAM_BOT, chat: "@env_chat" });
  } finally {
    if (saved.b === undefined) delete process.env.BRAND_TELEGRAM_BOT; else process.env.BRAND_TELEGRAM_BOT = saved.b;
    if (saved.c === undefined) delete process.env.BRAND_TELEGRAM_CHAT; else process.env.BRAND_TELEGRAM_CHAT = saved.c;
  }
  const sql = readFileSync("radar-v2/supabase/v2_telegram.sql", "utf8");
  assert.match(sql, /revoke all on function public\.v2_channel_secret\(text\) from public, anon, authenticated/);
  assert.match(sql, /n in \('v2_tg_bot', 'v2_tg_chat'\)/, "two names only");
  for (const f of ["radar-v2/edge/creative.js", "radar-v2/edge/feed.js"]) assert.doesNotMatch(readFileSync(f, "utf8"), /console\.\w+\([^)]*bot/, `${f}: the bot is never logged`);
});

test("Telegram gets the reel's bytes (GitHub serves release assets as octet-stream, which Telegram refuses by URL); text only if the upload fails", async () => {
  const { telegram, reelUpload, QUEUE } = await import("../radar-v2/edge/creative.js");
  const pkg = { links: { reel: { telegram: "https://likelink2.vercel.app/l/cr-20261129-r.tg" } }, posts: { telegram: "שורה\nכתבו \"רדאר\"" } };
  const files = { reel: `${QUEUE.release}cr-20261129-reel.mp4` };
  const creds = async () => ({ bot: "123456:" + "a".repeat(30), chat: "@likelink_deals" });
  const calls = [];
  const fake = async (url, init = {}) => {
    calls.push({ url: String(url).replace(/bot[^/]+/, "bot***"), form: init.body instanceof FormData, json: typeof init.body === "string" ? JSON.parse(init.body) : null });
    if (String(url).startsWith(QUEUE.release)) return new Response(new Uint8Array(4096), { headers: { "content-type": "application/octet-stream" } });
    return Response.json({ ok: true, result: { message_id: 726 } });
  };
  assert.deepEqual(await telegram(pkg, files, { fetchImpl: fake, creds }), { id: 726 });
  assert.equal(calls[0].url, files.reel, "the file is read from the package's own release");
  assert.ok(calls[1].form && /sendVideo$/.test(calls[1].url), "then uploaded as a video");
  assert.equal(await reelUpload("https://evil.example/x.mp4", fake), null, "never a file from anywhere else");
  // The upload refused: the text post with its button, never nothing.
  const refuse = async (url, init = {}) => (String(url).startsWith(QUEUE.release) ? new Response(new Uint8Array(4096)) : /sendMessage$/.test(url) ? Response.json({ ok: true, result: { message_id: 9 } }) : Response.json({ ok: false }, { status: 400 }));
  assert.deepEqual(await telegram(pkg, files, { fetchImpl: refuse, creds }), { id: 9 });
  assert.deepEqual(await telegram(pkg, files, { fetchImpl: fake, creds: async () => ({ bot: "", chat: "" }) }), { skip: "telegram_not_connected" });
});

test("every package's DM carries the verification page and then the owner's Telegram channel; never a post body", async () => {
  const pkg = buildPackage(facts());
  const [first, second] = pkg.dm.split("\n");
  assert.match(first, /דף האימות/);
  assert.match(second, /https:\/\/t\.me\/likelink_deals$/);
  for (const t of Object.values(pkg.posts)) assert.doesNotMatch(t, /t\.me\//, "the channel's link only in the DM");
  assert.ok(creativeQa(pkg, facts()).ok);
  assert.doesNotMatch(pkg.dm, /(^|[^א-ת])[ושכלבמה]{0,2}(לא|אין)([^א-ת]|$)/);
});

// 🎙️ The natural voice (the owner, 30.11: "she says Bitcoin wrong, everything sounds unnatural; clone my voice").
test("the voice reads what a person says: dates as words, 2–10 in the noun's gender, ביטקוין with its vowels; captions untouched", async () => {
  const { sayAs, SAY_AS } = await import("../scripts/radar-v2/voice.mjs");
  assert.equal(sayAs("ב־5.12 פותחים, גם את הטעויות."), "בחמישה בדצמבר פותחים, גם את הטעויות.");
  assert.equal(sayAs("נפתחת ב-21.1"), "נפתחת בעשרים ואחד בינואר");
  assert.equal(sayAs("ב־31.12"), "בשלושים ואחד בדצמבר");
  assert.equal(sayAs("הרדאר נעל 3 תחזיות"), "הרדאר נעל שלוש תחזיות");
  assert.equal(sayAs("4 מוצרים"), "ארבעה מוצרים");
  assert.equal(sayAs("1 תחזיות"), "1 תחזיות", "one stays a digit: its noun would have to turn singular");
  assert.equal(sayAs("בלוק 977,917"), "בלוק 977,917", "a big number is never rewritten");
  assert.equal(sayAs("כתבו \"רדאר\""), "כתבו רדאר");
  assert.equal(sayAs("חתום בביטקוין"), `חתום ${SAY_AS["בביטקוין"]}`);
  assert.equal(sayAs("חתום בביטקוין", { vowels: false }), "חתום בביטקוין", "the cloned voice gets the plain word (Dicta adds its vowels)");
  const src = readFileSync(new URL("../scripts/radar-v2/creative.mjs", import.meta.url), "utf8");
  assert.match(src, /"--text", sayAs\(text\)/, "the computer voice reads the spoken form");
  assert.doesNotMatch(src, /rate = "\+12%"/, "never sped up by default");
  assert.match(src, /for \(const rate of \["\+0%", "\+10%", "\+20%"\]\)/, "its natural pace first, faster only to fit");
});

test("her voice sample is sealed: ECIES to a key whose private half opens only with the workflows' secret; altered bytes refused", async () => {
  const { makeVoiceKey, openVoiceKey, sealSample, openSample, voiceWrapKeys } = await import("../scripts/radar-v2/voice.mjs");
  const env = { VOICE_MACHINE_SECRET: "machine-secret-for-tests" };
  const { pub, enc } = makeVoiceKey(env);
  const sample = Buffer.from("RIFF....WAVEfmt her voice");
  const sealed = sealSample(sample, pub);
  assert.ok(!sealed.includes(sample), "the sample never appears in the sealed file");
  const { privateKey, pub: pub2 } = openVoiceKey(enc, env);
  assert.equal(pub2, pub);
  assert.deepEqual(openSample(sealed, privateKey, pub), sample);
  assert.throws(() => openVoiceKey(enc, { VOICE_MACHINE_SECRET: "another-secret-entirely" }), /did not open/);
  const bad = Buffer.from(sealed); bad[bad.length - 1] ^= 1;
  assert.throws(() => openSample(bad, privateKey, pub));
  assert.equal(voiceWrapKeys({}).length, 0, "no secret: nothing can open it");
  const src = readFileSync(new URL("../scripts/radar-v2/creative.mjs", import.meta.url), "utf8");
  assert.match(src, /finally \{ rmSync\(ref, \{ force: true \}\); rmSync\(moved, \{ force: true \}\); \}/, "the opened sample is deleted when the voice step ends");
  assert.match(src, /rmSync\(join\(OUT, "own"\), \{ recursive: true, force: true \}\)/, "her cloned lines never reach the release");
  assert.match(src, /if \(!v\.pass\) \{ log\("voice: a line did not read back exactly/, "a line speech recognition did not hear exactly: the computer voice");
  const wf = readFileSync(new URL("../.github/workflows/radar-v2-creative.yml", import.meta.url), "utf8");
  assert.match(wf, /VOICE_MACHINE_SECRET: \$\{\{ secrets\.AUTOPILOT_SECRET \}\}/);
  assert.match(wf, /AUTOPILOT_SECRET: \$\{\{ github\.ref == 'refs\/heads\/main' && secrets\.AUTOPILOT_SECRET \|\| '' \}\}/, "queueing stays main-only");
});

test("the reel's frames keep text out of the edges a story covers (top 250 px, bottom 340 px of 1920)", () => {
  const src = readFileSync(new URL("../scripts/radar-v2/creative.mjs", import.meta.url), "utf8");
  const px = (re) => Number((re.exec(src) || [])[1]);
  assert.ok(px(/\.brand\{position:absolute;top:(\d+)px/) >= 250);
  assert.ok(px(/\.count\{position:absolute;top:(\d+)px/) >= 250);
  assert.ok(px(/\.label\{position:absolute;bottom:(\d+)px/) >= 340);
  assert.ok(px(/\.bar\{position:absolute;bottom:(\d+)px/) >= 340);
});

test("her voice is never cloned unchanged: 'disguised' always moves pitch and formants; until she chooses, the computer voice", async () => {
  const { voiceConfig, disguiseFilter, DISGUISE } = await import("../scripts/radar-v2/voice.mjs");
  const chosen = JSON.parse(readFileSync(new URL("../scripts/radar-v2/voice.json", import.meta.url), "utf8"));
  assert.ok(["edge", "model", "disguised"].includes(chosen.style));
  for (const p of [1, 1.0, 0.99, 1.01, 2, 0.5, "x"]) {
    const { pitch } = voiceConfig({ style: "disguised", pitch: p });
    const up = pitch >= 1 ? pitch : 1 / pitch;
    assert.ok(up >= DISGUISE.min && up <= DISGUISE.max, `pitch ${p} → ${pitch}`);
  }
  assert.match(disguiseFilter(1), /rubberband=pitch=1\.07:formant=shifted/, "an unchanged ratio becomes the default disguise");
  assert.equal(voiceConfig({}).style, "edge");
  const src = readFileSync(new URL("../scripts/radar-v2/creative.mjs", import.meta.url), "utf8");
  assert.match(src, /"-af", disguiseFilter\(choice\.pitch\)/, "the sample is disguised before the model hears it");
  assert.match(src, /args\.push\("--ref", moved\)/, "only the disguised sample is the reference");
  const wf = readFileSync(new URL("../.github/workflows/radar-v2-voice.yml", import.meta.url), "utf8");
  assert.doesNotMatch(wf, /--ref \$RUNNER_TEMP\/ref\.wav/, "the options never clone her unchanged sample");
});

test("a voice line enters the reel only when speech recognition hears it almost exactly (8% of letters at most)", () => {
  const src = readFileSync(new URL("../scripts/radar-v2/creative.mjs", import.meta.url), "utf8");
  assert.match(src, /LIKELINK_MAX_CER: "0\.08"/);
  const py = readFileSync(new URL("../scripts/media/voice/speak.py", import.meta.url), "utf8");
  assert.match(py, /MAX_CER = float\(os\.environ\.get\("LIKELINK_MAX_CER", "0\.25"\)\)/);
});

// 🎙️ Her sealed sample lives in her private database (the owner, 30.11: "if it is encrypted and protected, I approve").
test("the voice door: the machine's secret only, else the same 404 as an unknown address; the answer is still sealed", async () => {
  const { creativeRoute } = await import("../radar-v2/edge/creative.js");
  const req = (auth) => new Request("https://x/api/v2/creative/voice", { method: "POST", headers: auth ? { authorization: auth } : {} });
  for (const auth of [null, "Bearer wrong-secret", "Bearer "]) {
    const r = await creativeRoute(req(auth), "/api/v2/creative/voice", {});
    assert.equal(r.status, 404, `refused like an unknown address (${auth})`);
  }
  const sql = readFileSync(new URL("../radar-v2/supabase/v2_voice.sql", import.meta.url), "utf8");
  assert.match(sql, /revoke all on function public\.v2_owner_voice\(\) from public, anon, authenticated;/);
  assert.match(sql, /grant execute on function public\.v2_owner_voice\(\) to service_role;/);
  assert.doesNotMatch(sql, /create_secret\(/, "the sealed sample itself is never in the repository");
});

test("the runner fetches the sealed sample with the machine's secret, and keeps only bytes that are a sealed sample", async () => {
  const { fetchSealed, VOICE_DOOR } = await import("../scripts/radar-v2/voice.mjs");
  const sealed = Buffer.concat([Buffer.from("LLVC1"), Buffer.alloc(120, 7)]);
  const seen = [];
  const ok = async (url, init) => { seen.push({ url, auth: init.headers.authorization }); return Response.json({ sealed: sealed.toString("hex") }); };
  assert.deepEqual(await fetchSealed({ VOICE_MACHINE_SECRET: "machine-secret-1" }, ok), sealed);
  assert.equal(seen[0].url, VOICE_DOOR);
  assert.equal(seen[0].auth, "Bearer machine-secret-1");
  assert.equal(await fetchSealed({}, ok), null, "no secret: nothing is asked");
  assert.equal(await fetchSealed({ VOICE_MACHINE_SECRET: "machine-secret-1" }, async () => Response.json({ sealed: "00ff" })), null, "anything but a sealed sample is refused");
  assert.equal(await fetchSealed({ VOICE_MACHINE_SECRET: "machine-secret-1" }, async () => new Response("", { status: 404 })), null);
});

// 1.12, the radar's own records: the race against Google's search had it first on 0 of 9 sealed calls, the news on 0,
// the open blog feeds on 0. A timing claim ("before the market moves", "before everyone", "before anyone ordered
// stock") is said only once the record shows it; until then every text says what the seal proves: locked in advance.
test("no unproven timing claim: the gate refuses it, the active templates and every V2 surface say 'locked in advance'", async () => {
  const { UNPROVEN_LEAD, TEMPLATES, activeIndices } = await import("../radar-v2/lib/creative.js");
  const f = facts();
  const ok = buildPackage(f);
  assert.ok(creativeQa(ok, f).ok);
  for (const bad of ["נעל 46 תחזיות, לפני שהשוק זז.", "הוא ננעל לפני כולם.", "ננעלה לפני שמישהו הזמין מלאי.", "locked before the market moves"]) {
    const p = structuredClone(ok);
    p.reel.scenes[1].say = bad;
    assert.ok(creativeQa(p, f).checks.some((c) => c.id === "no_unproven_lead" && !c.ok), bad);
  }
  assert.doesNotMatch("ננעל ב־1.12 לפני יום הבדיקה", UNPROVEN_LEAD);
  // Every active template, with every format's facts, says nothing the gate refuses; the retired ones are never built.
  // Changed 15.12: a receipt now carries its measured counter, its sheet and its proofs (receipt@3), so the fixture has them.
  const all = { ...f, hit: { d: "2026-11-24", pct: 64, h: 7, graded: "2026-11-29", base: 100, final: 164, window: 30, sheet: { v2: { hits: 5, closed: 8 }, rank: { hits: 9, closed: 12 } }, proofPage: "https://likelink2.vercel.app/proof/grade-20261124-h7", bundle: "https://likelink2.vercel.app/api/v2/proof/2026-11-24/1" }, trap: { d: "2026-11-24", line: 10, h: 7, graded: "2026-11-29" } };
  for (const kind of ["reel", "carousel", "post"]) {
    for (const i of activeIndices(kind)) {
      const t = TEMPLATES[kind][i];
      if (t.format === "trapwarn") continue;
      const text = JSON.stringify(t.scenes?.(all) || t.slides?.(all) || t.lines?.(all));
      assert.doesNotMatch(text, UNPROVEN_LEAD, t.id);
    }
    for (const id of ["live@1", "receipt@1"]) assert.ok(TEMPLATES[kind].find((t) => t.id === `${kind}.${id}`).retired, `${kind}.${id} retired`);
  }
  for (const v of [0, 1, 2, 3, 4, 5, 6, 7, 8]) {
    const pkg = buildPackage(all, { variants: { reel: v, carousel: v, post: v } });
    assert.doesNotMatch(JSON.stringify(pkg), UNPROVEN_LEAD, pkg.templates.reel);
  }
  // The pages, the proof pages, the feed, the channels, the proof card, the Shorts and the Wix page.
  const files = ["public/v2.html", "public/en.html", "src/components/discover/luxe.jsx", "src/components/discover/radarHome.jsx", "src/lib/v2Home.js", "src/lib/v2/proofCard.js", "src/wix/WixRadar.jsx", "radar-v2/edge/geo.js", "radar-v2/edge/channels.js", "radar-v2/edge/feed.js", "scripts/radar-v2/shorts.mjs"];
  const said = /לפני\s+(?:ש?השוק|כולם|שכולם)|ללא אפשרות|before the market|before everyone|before they become|cannot be edited/i;
  for (const file of files) {
    const code = readFileSync(file, "utf8").split("\n").filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join("\n");
    assert.doesNotMatch(code, said, file);
  }
});
