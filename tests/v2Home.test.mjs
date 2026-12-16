// 🏠 The home page is Radar V2 (the owner, 29.11: "החלף אוטומטית את דף הבית הראשי"): the exact proof
// sentence, the badge only after the server recomputed the chain, the technical spec isolated left to right,
// the plans in shekels equal to what PayPal is asked to charge, the passkey sign-in, and the creators' home
// kept whole at /shop. The voice is skill-zero-hype-authority: no exclamation mark, no hype word.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { HOME, HOME_PLANS, envelopeLines, hashGroups, homeStaticMain, plansFrom, priceNote, withHomeMain, yearly } from "../src/lib/v2Home.js";
import { V2_PLANS } from "../radar-v2/edge/paypal.js";
import { parsePath } from "../src/utils/routing.js";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const HYPE = /!|מדהים|מטורף|ענק|מהפכני|חסר תקדים|הכי טוב|מספר 1|מובטח|היחיד בעולם|the only one|guarantee/i;

test("home: the plans in shekels are exactly the ones PayPal charges", () => {
  assert.equal(HOME_PLANS.pro.m, V2_PLANS.pro_m.price);
  assert.equal(HOME_PLANS.pro.y, V2_PLANS.pro_y.price);
  assert.equal(HOME_PLANS.biz.m, V2_PLANS.biz_m.price);
  assert.equal(HOME_PLANS.biz.y, V2_PLANS.biz_y.price);
  assert.equal(HOME_PLANS.free.m, 0);
  assert.deepEqual(yearly(149, 1390), { pct: 22, perMonth: 116 });
  assert.deepEqual(yearly(399, 3790), { pct: 21, perMonth: 316 });
  assert.match(priceNote(HOME_PLANS.pro, "y"), /כ־22%.*₪116 לחודש.*בלי חידוש אוטומטי/);
  assert.match(priceNote(HOME_PLANS.pro, "m"), /מתחדש כל חודש עד ביטול/);
  // The function's own answer wins; a missing or broken price falls back to the constants.
  const live = plansFrom({ plans: { pro_m: { price: 150 }, pro_y: { price: "x" } } });
  assert.equal(live.pro.m, 150);
  assert.equal(live.pro.y, 1390);
  assert.equal(plansFrom(null).biz.y, 3790);
});

test("home: the exact proof sentence and badge, the spec left to right, no hype", () => {
  // 1.12: "before the market moved" left the sentence (an outside audit: the radar's own Google race shows calls the
  // market already searched), and so did "ללא" (the owner's rule, 16.11).
  assert.equal(HOME.sentence, "כל תחזית ננעלת מראש, ונשארת בדיוק כפי שנכתבה, בלי שום שינוי בדיעבד.");
  assert.equal(HOME.badge, "מאומת קריפטוגרפית מראש");
  assert.equal(HOME.spec, "מפרט אימות טכני");
  const page = read("src/components/discover/radarHome.jsx");
  const lib = read("src/lib/v2Home.js");
  for (const [name, src] of [["radarHome.jsx", page], ["v2Home.js", lib]]) {
    const words = src.replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/!==?|!\(|!\w|!\[|!Number|!\/|!==/g, "");
    const strings = [...words.matchAll(/(["'`])((?:\\.|(?!\1).)*)\1/g)].map((m) => m[2]).join("\n");
    assert.doesNotMatch(strings, HYPE, `${name}: no exclamation mark or hype word in what the page says`);
  }
  assert.match(page, /const verified = Number\(pulse\?\.sealedDays\) > 0 && pulse\?\.chainOk === true;/, "the badge only after the server recomputed the chain");
  assert.match(page, /\{verified\s*\?\s*\(?\s*<button type="button" className="v2h-badge"/); // the owner's Gemini design, 9.12 (her approval to update this test)
  assert.match(page, /<dl dir="ltr">/, "the technical spec is isolated left to right");
  assert.match(page, /<summary>\{L\(HOME\.spec/);
  assert.match(readFileSync(new URL("../src/components/discover/signin.jsx", import.meta.url), "utf8"), /\/v2-account/, "the passkey sign-in is one click away, on /signin (7.12)");
  // 16.12, the owner: the plans left the home (they stay on /v2-account and /radar-pro), so the home reads no plans.
  assert.doesNotMatch(page, /<SB name="Plans"/);
  assert.doesNotMatch(page, /localStorage|sessionStorage/);
});

test("home: the seal shows a real root or placeholders, and envelopes never say what is inside", () => {
  const h = "0123456789abcdef".repeat(4);
  assert.deepEqual(hashGroups(h), h.match(/.{8}/g));
  assert.deepEqual(hashGroups("nope"), Array(8).fill(null));
  const lines = envelopeLines({ envelopes: [{ book: "fresh", sealed: "2026-11-28", due: "2026-12-12", dayN: 2, change: 12, similar: 840, concept: "secret-kind", title: "Secret" }, { book: "unknown", sealed: "2026-11-28" }] });
  assert.equal(lines.length, 1);
  assert.deepEqual(Object.keys(lines[0]).sort(), ["change", "countries", "dayN", "due", "kind", "measured", "sealed", "similar"]);
  assert.equal(lines[0].kind, "מוצר חדש");
  assert.equal(JSON.stringify(lines).includes("secret"), false, "the call itself never reaches the home");
});

test("home: the first paint says the home's own words, and the creators' home lives at /shop", () => {
  const main = homeStaticMain();
  assert.ok(main.includes(HOME.title) && main.includes(HOME.sentence) && main.includes('href="/api-keys"') && !main.includes("₪149")); // 16.12: the doors, no price
  assert.match(main, /href="\/shop"/);
  const html = withHomeMain("<html><body><main>old</main></body></html>");
  assert.ok(html.includes(HOME.title) && !html.includes("old"));
  const shell = read("index.html");
  assert.match(shell, /<title>LikeLink · רדאר V2: תחזיות מוצר שננעלות מראש<\/title>/);
  assert.match(read("scripts/prerender-products.mjs"), /writeFileSync\(shellPath, withHomeMain\(shell\)\)/);
  assert.deepEqual(parsePath("/shop"), { type: "shop" });
  assert.deepEqual(parsePath("/"), { type: "landing" });
  const pages = read("src/components/discover/pages.jsx");
  assert.match(pages, /export function HomePage\(\) \{[\s\S]*?return <RadarHome \/>;/);
  assert.match(pages, /export function ShopHomePage\(\{ graph \}\) \{[\s\S]*?<LuxeHome graph=\{graph\}/);
  assert.match(read("vercel.json"), /"source": "\/shop"/);
});

test("cancel any time, in one click: shown next to every price, with the real terms (the owner, 1.12)", async () => {
  const { CANCEL } = await import("../src/lib/v2Home.js");
  const { cancelTerms } = await import("../radar-v2/edge/paypal.js");
  const NO = /(^|[^֐-׿])(?:ו|ש|וש|כש|ה|ב|ל)?(?:לא|אין|ללא)(?=[^֐-׿]|$)/;
  assert.equal(CANCEL.badge, "ביטול בכל רגע, בלחיצה אחת");
  for (const t of [CANCEL.badge, CANCEL.line]) assert.doesNotMatch(t, NO, t);
  const home = read("src/components/discover/radarHome.jsx");
  assert.match(home, /className="v2h-cancel"/);
  assert.match(home, /L\(CANCEL\.line, CANCEL\.lineEn\)/);
  const account = read("public/v2-account.html");
  assert.match(account, /data-cancel-badge>ביטול בכל רגע, בלחיצה אחת</);
  assert.ok(account.includes(CANCEL.line), "the account page says the same terms");
  // 16.12, the owner: the first paint shows no price, so it carries no cancel terms; the account page does (above).
  assert.doesNotMatch(homeStaticMain(), /₪149|₪399|149 ₪|399 ₪/, "no price on the first paint");
  // The words match what the code applies (radar-v2/edge/paypal.js cancelTerms).
  const day = 86_400_000, t0 = Date.parse("2026-12-01T10:00:00Z");
  const early = cancelTerms({ planKey: "pro_m", startedAt: new Date(t0).toISOString(), now: t0 + 3 * day });
  assert.equal(early.refund.reason, "cooling_off_14d");
  assert.ok(early.refund.fee <= 100 && early.refund.fee > 0);
  const monthly = cancelTerms({ planKey: "pro_m", startedAt: new Date(t0).toISOString(), nextBillingAt: new Date(t0 + 45 * day).toISOString(), now: t0 + 20 * day });
  assert.equal(monthly.refund, null);
  assert.equal(monthly.accessUntil, new Date(t0 + 45 * day).toISOString(), "access to the end of the paid month");
  const year = cancelTerms({ planKey: "pro_y", startedAt: new Date(t0).toISOString(), now: t0 + 40 * day });
  assert.equal(year.refund.reason, "yearly_unused_months", "the months left are refunded");
});

// 1.12, an audit of the live home: while the pulse was on its way the seal card said "waiting for the first daily
// seal" on a day two were sealed. Each state says only what is true of it.
test("the seal card's state: loading, unread and a refused record never read as 'waiting for the first seal'", async () => {
  const { sealState, sealStateLine, waitingLine } = await import("../src/lib/v2Home.js");
  const now = Date.parse("2026-12-01T10:00:00Z");
  const sealedPulse = { sealedDays: 2, first: "2026-11-30", latest: { d: "2026-12-01", chain: "a".repeat(40) + "1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e" } };
  assert.equal(sealState(undefined, now), "loading");
  assert.equal(sealState(null, now), "unread");
  assert.equal(sealState({ sealedDays: 0, latest: null, guarded: true }, now), "checking");
  assert.equal(sealState(sealedPulse, now), "sealed");
  assert.equal(sealState({ sealedDays: 0, latest: null }, now), "waiting");
  assert.equal(sealState({ sealedDays: 0, latest: null }, Date.parse("2026-11-29T10:00:00Z")), "before");
  for (const s of ["loading", "unread", "checking"]) {
    const line = sealStateLine(s);
    assert.ok(line && line.he && line.en, s);
    assert.doesNotMatch(line.he, /ממתין לנעילה היומית הראשונה/, s);
    assert.doesNotMatch(line.he, /(^|[^א-ת])(לא|אין|ללא)([^א-ת]|$)/, s);
  }
  assert.equal(sealStateLine("waiting"), null);
  assert.equal(sealStateLine("sealed"), null);
  assert.match(waitingLine({ sealedDays: 0 }, now).he, /ממתין/);
  const src = (await import("node:fs")).readFileSync(new URL("../src/components/discover/radarHome.jsx", import.meta.url), "utf8");
  assert.match(src, /sealStateLine\(state\)/, "the seal card asks the state first");
});

// 1.12, the owner: "complete the anchoring to a block and update me with proof the moment it is verified". The seal
// card names the block only from the pulse's anchor (written after the block's own Merkle root matched).
test("the anchor line: the newest anchored day's block and when it was mined, linked to the block; nothing invented", async () => {
  const { anchorLine } = await import("../src/lib/v2Home.js");
  const block = "0000000000000000000134b4d83cbec0fb14282b7c38fc6d65bae69dbfeca577";
  const p = { latest: { d: "2026-12-01" }, anchor: { d: "2026-12-01", height: 978266, block, time: "2026-12-01T01:09:42+00:00" } };
  const a = anchorLine(p);
  assert.equal(a.height, 978266);
  assert.equal(a.href, `https://mempool.space/block/${block}`);
  assert.equal(a.he, "היום הזה נמצא בתוך בלוק ביטקוין 978,266 (נכרה ב־1.12 03:09), נבדק מול הבלוק עצמו");
  assert.match(a.en, /inside Bitcoin block 978,266 \(mined 2026-12-01 01:09 UTC\)/);
  const older = anchorLine({ latest: { d: "2026-12-02" }, anchor: { ...p.anchor, d: "2026-11-30", height: 978221 } });
  assert.match(older.he, /^היום 30\.11\.2026 נמצא בתוך בלוק ביטקוין 978,221/);
  for (const bad of [null, {}, { latest: { d: "2026-12-01" } }, { latest: { d: "2026-11-30" }, anchor: p.anchor }, { latest: p.latest, anchor: { ...p.anchor, height: 0 } }, { latest: p.latest, anchor: { ...p.anchor, block: "f".repeat(64) } }, { latest: p.latest, anchor: { ...p.anchor, d: "2026-11-01" } }]) {
    assert.equal(anchorLine(bad), null, JSON.stringify(bad));
  }
  assert.doesNotMatch(a.he, /(^|[^א-ת])(לא|אין|ללא)([^א-ת]|$)|!/);
});
