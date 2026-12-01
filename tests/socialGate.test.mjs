// 📣 The social gate and the luxury frames (src/lib/social/postGate.js, templates.js; scripts/social/*;
// the owner, 30.11: "silence is 100x better than posting 'עוד שקט' five times in a row"). What it pins:
//   · a quiet day publishes nothing: today's real board (30.11.2026, locked, no graded call) → no post,
//     and thirty quiet mornings in a row → zero posts; the old quiet picture refuses to render;
//   · a post exists only for a verified, visual thing (a graded hit on its day, a find while calls are
//     open, a real deal on a product the radar keeps) with a real store photo;
//   · never the same template, headline or product back to back; ≤12 words on the frame; the photo covers
//     ≥70% of every frame; the words sit inside the Reels safe area;
//   · no "לא"/"אין"/"ללא", no brand name, no exclamation mark, no promise in any public word.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { sanitizeBoard } from "../src/lib/growth/radarBoard.js";
import { evidenceOf } from "../src/lib/growth/radarEvidence.js";
import { dealVerdict } from "../src/lib/growth/realDeal.js";
import { DISCLOSURE, HOOKS, SOCIAL, TEMPLATES, captionOf, candidates, heroOk, hooksFor, pickPost, planPost, surgeDays, words } from "../src/lib/social/postGate.js";
import { SIZES, frameHtml, geometry } from "../src/lib/social/templates.js";
import { NEGATION, collageOf, frameQa } from "../scripts/social/render-post.mjs";
import { hotIdsOf, morning } from "../scripts/social/luxury-post.mjs";

const json = (p) => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), "utf8"));
const RAW = json("tests/fixtures/social/board-2026-11-30.json");
const BOARD = sanitizeBoard(RAW);
const EVIDENCE = json("tests/fixtures/social/evidence-2026-11-30.json");
const SOAP = json("tests/fixtures/social/price-1005008742678061.json");
const PHOTO = "https://ae-pic-a1.aliexpress-media.com/kf/S7e1c97030abd4c8dacdc64eab1fe5273J.png";
const noNetwork = async () => { throw new Error("network_used_in_test"); };

test("today's real board is a quiet day: nothing is published", async () => {
  assert.equal(RAW.teaser, true);
  const plan = planPost({ board: BOARD, locked: true, evidence: EVIDENCE, anchors: BOARD.anchors.list, today: "2026-11-30", history: [] });
  assert.deepEqual(plan, { publish: false, reason: "quiet" });
  // The morning runner, as the publisher calls it, with the shop's real catalog and no network.
  const kv = json("public/snapshot/kv.json");
  const m = await morning({ board: BOARD, locked: true, evidence: EVIDENCE, catalog: kv.keys["marketplace:products"], today: "2026-11-30", fetchJson: noNetwork });
  assert.equal(m.publish, false);
});

test("thirty quiet mornings in a row produce zero posts", () => {
  let posts = 0;
  for (let i = 0; i < 30; i++) {
    const today = new Date(Date.parse("2026-12-01T00:00:00Z") + i * 86_400_000).toISOString().slice(0, 10);
    if (planPost({ board: BOARD, locked: true, evidence: EVIDENCE, today, history: [] }).publish) posts++;
  }
  assert.equal(posts, 0);
});

test("the old quiet-day picture refuses to render", () => {
  const r = spawnSync(process.execPath, ["scripts/marketing/bip-post.mjs", "quiet", "8", "120", "48", "900", "/tmp/never"], { encoding: "utf8" });
  assert.equal(r.status, 3);
  assert.match(r.stderr, /a quiet day makes no post/);
});

// A graded hit as the radar's own producer writes it.
const gradedHit = () => evidenceOf({
  freshCalls: [{ id: "1005000000000001", title: "Item A", at: "2026-11-20", due: "2026-12-04", base: 100, result: "HIT", growth: 80, gradedAt: "2026-12-04" }],
  items: { "1005000000000001": [["2026-11-20", 100], ["2026-11-22", 140], ["2026-11-23", 155], ["2026-12-04", 180]] },
  today: "2026-12-04",
});

test("a graded hit is revealed on its day, with its measured lead and its Bitcoin block, only with a real photo", () => {
  const ev = gradedHit();
  assert.equal(surgeDays(ev.calls[0]), 3);
  const plan = planPost({ evidence: ev, photos: { "1005000000000001": PHOTO }, anchors: BOARD.anchors.list, today: "2026-12-04", history: [] });
  assert.equal(plan.publish, true);
  assert.equal(plan.post.kind, "reveal");
  assert.equal(plan.post.head, "ננעל 3 ימים לפני הזינוק");
  assert.equal(plan.post.stamp, "נחתם 20.11 · בלוק ביטקוין 976,711");
  assert.equal(plan.post.cta, "הקישור בביו");
  assert.ok(plan.post.caption.startsWith(DISCLOSURE));
  // No verified photo, or a week later: nothing.
  assert.equal(planPost({ evidence: ev, photos: {}, today: "2026-12-04" }).publish, false);
  assert.equal(planPost({ evidence: ev, photos: { "1005000000000001": "https://example.com/x.jpg" }, today: "2026-12-04" }).publish, false);
  assert.equal(planPost({ evidence: ev, photos: { "1005000000000001": PHOTO }, today: "2026-12-11" }).publish, false);
});

test("a find is published only while the radar's calls are open, with 'before everyone' only when the world was read quiet", () => {
  const riser = { id: "1005000000000002", title: "A small lamp", image: PHOTO, weekPct: 64, called: "2026-12-01", due: "2026-12-15", known: { similar: 350, world: { before: true } } };
  const board = { fresh: { risers: [riser] } };
  assert.equal(planPost({ board, locked: true, today: "2026-12-01" }).publish, false, "behind the lock a find stays sealed");
  const open = planPost({ board, locked: false, today: "2026-12-01" });
  assert.equal(open.post.kind, "find");
  assert.equal(open.post.head, "תפסנו אותו כשהעולם עוד שקט");
  assert.equal(open.post.stamp, "נחתם היום בביטקוין · הציון בפומבי ב־15.12");
  const loud = planPost({ board: { fresh: { risers: [{ ...riser, known: { world: { before: false } } }] } }, locked: false, today: "2026-12-01" });
  assert.equal(loud.post.head, "המוצר שמתחיל לרוץ עכשיו");
});

test("a real deal: only a product the radar keeps, under its usual price, with the day's honest tally", () => {
  const product = { id: "ae-1005008742678061", title: "מתקן אוטומטי לסבון נוזלי קצף", image: PHOTO, images: [PHOTO] };
  const verdict = dealVerdict(SOAP.series, { today: "2026-11-30" });
  assert.equal(verdict.state, "REAL_LOW");
  const deals = [{ product, verdict }];
  const tally = { d: "2026-11-30", sales: 1967, real: 1528, raised: 301, dropped: 138 };
  assert.equal(planPost({ deals, hot: [], tally, today: "2026-11-30" }).publish, false, "a product the radar does not keep is never posted");
  const plan = planPost({ deals, hot: [product.id], tally, today: "2026-11-30" });
  assert.equal(plan.post.kind, "deal");
  assert.equal(plan.post.head, "המציאה האמיתית של היום");
  assert.equal(plan.post.sub, "301 „הנחות” היום אחרי העלאה");
  assert.equal(plan.post.chip, "₪33.77 במקום ₪37.78");
  assert.equal(plan.post.stamp, "המחיר נרשם כל בוקר מ־16.11 · חתום בביטקוין");
  // A brand's name in the title: never.
  assert.equal(planPost({ deals: [{ product: { ...product, title: "Nike soap dispenser" }, verdict }], hot: [product.id], tally, today: "2026-11-30" }).publish, false);
  // The hot list comes from the board's kept products only.
  assert.deepEqual(hotIdsOf({ site: { keep: [{ id: "ae-1" }, { id: "ae-2" }], hot: [{ id: "ae-3", state: "HOT" }] } }), ["ae-1", "ae-2"]);
});

test("never the same template, headline or product back to back", () => {
  const product = (id) => ({ id: `ae-${id}`, title: "מוצר", image: PHOTO, images: [PHOTO] });
  const verdict = dealVerdict(SOAP.series, { today: "2026-11-30" });
  const deals = [{ product: product("1005008742678061"), verdict }, { product: product("1005008742678062"), verdict }];
  const hot = deals.map((d) => d.product.id);
  const tally = { d: "2026-11-30", raised: 301 };
  const first = planPost({ deals, hot, tally, today: "2026-11-30", history: [] }).post;
  const history = [{ at: "2026-11-30", template: first.template, head: first.head, id: first.id }];
  const second = planPost({ deals, hot, tally, today: "2026-12-01", history }).post;
  assert.notEqual(second.template, first.template);
  assert.notEqual(second.head, first.head);
  assert.notEqual(second.id, first.id);
  // One product only, already posted this fortnight: silence.
  assert.equal(planPost({ deals: deals.slice(0, 1), hot, tally, today: "2026-12-01", history }).publish, false);
});

test("every hook fits the frame: ≤12 words with its chip and call to action, the stamp one short line", () => {
  const fields = { lead: "14 ימים", growth: "⁦+250%⁩", pace: "⁦+300%⁩", world: 1, raised: "1,967", since: "16.11", low: 1, off: "35%" };
  for (const [kind, hooks] of Object.entries(HOOKS)) {
    for (const h of hooksFor({ kind, fields })) {
      const n = words(h.head).length + words(h.sub).length + words(h.cta).length + (kind === "deal" ? words("₪133.77 במקום ₪137.78").length : 0);
      assert.ok(n <= SOCIAL.maxWords, `${kind}: ${h.head} / ${h.sub} = ${n} words`);
    }
    assert.ok(hooks.length >= 2, `${kind}: at least two hooks, for variety`);
  }
  for (const s of ["נחתם 20.11 · בלוק ביטקוין 976,711", "נחתם היום בביטקוין · הציון בפומבי ב־15.12", "המחיר נרשם כל בוקר מ־16.11 · חתום בביטקוין"]) assert.ok(words(s).length <= SOCIAL.stampWords, s);
});

test("the owner's editorial frames: the framed photo is the largest thing on every frame, the words in the safe area", () => {
  assert.equal(TEMPLATES.length, 6);
  assert.deepEqual(TEMPLATES.filter((t) => t.startsWith("deal.")), ["deal.editorial", "deal.gallery"]);
  for (const size of ["reel", "feed"]) for (const layout of ["editorial", "gallery"]) {
    const g = geometry(size, layout);
    const S = SIZES[size];
    assert.ok((g.photo[2] * g.photo[3]) / (S.w * S.h) >= SOCIAL.heroShare, `${size}.${layout}`);
    assert.ok(g.head[1] + g.head[3] <= g.photo[1], `${size}.${layout}: the headline ends above the photo`);
    assert.ok(g.photo[1] + g.photo[3] < g.rule && g.rule < g.foot, `${size}.${layout}: photo, rule, foot in order`);
    if (size === "reel") assert.ok(g.head[1] >= S.safeTop, `${size}.${layout}: under Instagram's top bar`);
  }
  const html = frameHtml({ kind: "deal", head: "המציאה האמיתית של היום", sub: "x", stamp: "y", disclosure: DISCLOSURE, image: PHOTO, layout: "editorial" }, { size: "feed" });
  assert.match(html, /#FAF9F7/);
  assert.match(html, /בדיקת הראדאר היומית/);
  assert.ok(!/#0b0b0b|#1f2937|עוד שקט/.test(html), "the dark quiet slide is gone");
  // The renderer's checks fail a frame that breaks a rule.
  const good = { natural: { w: 1000, h: 1000 }, loaded: true, heroVisible: 0.46 * 1080 * 1350, stampLines: 1, headLines: 2, wordsTop: 60, wordsBottom: 250, stampBottom: 1150 };
  const post = { head: "המציאה האמיתית של היום", sub: "301 „הנחות” היום אחרי העלאה", chip: "₪33.77 במקום ₪37.78", stamp: "המחיר נרשם כל בוקר מ־16.11 · חתום בביטקוין", caption: "" };
  assert.equal(frameQa(good, post, "feed").ok, true);
  assert.deepEqual(frameQa({ ...good, heroVisible: 0.3 * 1080 * 1350 }, post, "feed").fails, ["hero_under_share"]);
  assert.deepEqual(frameQa({ ...good, natural: { w: 300, h: 300 } }, post, "feed").fails, ["hero_small"]);
  assert.deepEqual(frameQa({ ...good, heroVisible: 0.5 * 1080 * 1920, wordsTop: 100, wordsBottom: 500, stampBottom: 1800 }, post, "reel").fails, ["outside_safe_area"]);
  assert.ok(frameQa(good, { ...post, head: "זה לא מבצע" }, "feed").fails.includes("negation_word"));
});

test("every public word: no לא / אין / ללא, no brand name, no exclamation mark, no promise, no tech jargon", async () => {
  const { hasBrandName } = await import("../src/lib/growth/deals.js");
  const texts = [DISCLOSURE, ...Object.values(HOOKS).flatMap((hs) => hs.flatMap((h) => [h.head, h.sub, h.cta || ""]))];
  const ev = gradedHit();
  const reveal = planPost({ evidence: ev, photos: { "1005000000000001": PHOTO }, anchors: BOARD.anchors.list, today: "2026-12-04" }).post;
  const deal = planPost({ deals: [{ product: { id: "ae-1005008742678061", title: "מתקן סבון", image: PHOTO, images: [PHOTO] }, verdict: dealVerdict(SOAP.series, { today: "2026-11-30" }) }], hot: ["ae-1005008742678061"], tally: { d: "2026-11-30", raised: 301 }, today: "2026-11-30" }).post;
  for (const p of [reveal, deal]) texts.push(p.head, p.sub, p.stamp, p.caption);
  const src = readFileSync(new URL("../src/lib/social/templates.js", import.meta.url), "utf8").replace(/^\s*\/\/.*$/gm, "");
  texts.push(...[...src.matchAll(/[֐-׿][^<>"`$]*/g)].map((m) => m[0]));
  for (const t of texts) {
    assert.ok(!NEGATION.test(t), `negation: ${t}`);
    assert.ok(!hasBrandName(t), `brand: ${t}`);
    assert.ok(!/!/.test(t.replace(/<!doctype/i, "")), `exclamation: ${t}`);
    assert.ok(!/עומד להתפוצץ|מובטח|הכי טוב|היחיד|100%|רדאר טרנדים שחותם|SHA|Merkle|מרקל/i.test(t), `promise or jargon: ${t}`);
  }
  assert.ok(heroOk(PHOTO) && !heroOk("http://ae01.alicdn.com/x.jpg") && !heroOk("https://evil.example/x.jpg"));
  assert.equal(reveal.preview, undefined, "planPost never makes a preview frame");
});

test("a collage is never a hero: a 2×2 grid, or a large photo beside a column of small ones", () => {
  const n = 480;
  const mk = (f) => { const g = new Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) g[y * n + x] = f(x, y); return g; };
  assert.equal(collageOf(mk((x, y) => Math.round(100 + 80 * Math.sin(x / 40) * Math.cos(y / 55)))), false, "one photo");
  assert.equal(collageOf(mk((x, y) => (((x < 240) !== (y < 240)) ? 200 : 60))), true, "a 2×2 grid");
  assert.equal(collageOf(mk((x, y) => (x < 360 ? 120 : y < 160 ? 220 : y < 320 ? 40 : 220))), true, "a photo beside three tiles");
  assert.equal(collageOf(mk((x, y) => (y < 300 ? 210 : 90))), false, "one straight edge (a table) is still one photo");
});
