// 🧾 The early receipts (radar-v3/lib/receipts.js; the owner, 12.12: "כן תבנה את הדף ותמזג"). The race's sheets
// are sealed before any outcome; this is their public record. These tests pin what may leave the hunter: a sheet's
// picks only from its opening day (7 days after its morning), the sealed text recomputing to the printed SHA-256,
// misses shown like hits, a lead only by the race's own rule, sealed sheets only in the totals, and a page whose
// Hebrew says what is (never "לא" / "אין" / "ללא").
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { RACE, raceSheetText } from "../radar-v3/lib/race.js";
import { RECEIPTS, receiptsHtml, receiptsOf } from "../radar-v3/lib/receipts.js";

const sha = (t) => createHash("sha256").update(t).digest("hex");
const pick = (side, id, base, early, extra = {}) => ({ side, id, name: "x", key: extra.key || "mushroom lamp", base, pace: 0.3, early, market: early ? "UNKNOWN" : "SATURATED", similar: early ? 400 : 9000, world: early ? "BEFORE_THE_WORLD" : "MARKET_CLOSED", at: {}, w: {}, ...extra });
function sheet(d, picks, { sealed = true } = {}) {
  const s = { d, v: 2, picks, triedGated: 5 };
  if (sealed) { s.sha = sha(raceSheetText(s)); s.ots = ["a", "b"]; }
  return s;
}
const OLD = "2026-12-09", NEW = "2026-12-14", TODAY = "2026-12-16";
const book = () => ({ v: 2, sheets: [
  sheet("2026-12-05", [pick("rank", "1005000000000001", 500, false)], { sealed: false }), // before the fingerprints: practice
  sheet(OLD, [
    pick("gated", "1005000000000011", 100, true, { at: { 3: { d: "2026-12-12", orders: 140 }, 7: { d: "2026-12-16", orders: 150 } }, w: { 7: { d: "2026-12-16", searched: 4, il: { d: "2026-12-16", has: true } } }, il: { d: OLD, has: false } }),
    pick("rank", "1005000000000012", 900, false, { key: "nike air shoes", at: { 3: { d: "2026-12-12", orders: 1000 }, 7: { d: "2026-12-16", orders: 2000 } } }),
    pick("doors", undefined, null, true, { key: "cloud night light", door: "story" }),
  ]),
  sheet(NEW, [pick("gated", "1005000000000021", 80, true, { key: "secret thing" }), pick("rank", "1005000000000022", 700, false)]),
] });

test("a sheet's picks leave the hunter only from its opening day; a younger sheet is its fingerprint and counts", () => {
  const r = receiptsOf(book(), TODAY);
  assert.equal(r.kind, RECEIPTS.kind);
  assert.deepEqual(r.sheets.map((s) => [s.d, s.opened, s.opens]), [[OLD, true, "2026-12-16"], [NEW, false, "2026-12-21"]]);
  const closed = r.sheets[1];
  assert.equal(closed.rows, undefined);
  assert.equal(closed.text, undefined);
  assert.deepEqual([closed.picks, closed.early], [2, 1]);
  const raw = JSON.stringify(r);
  assert.ok(!raw.includes("1005000000000021") && !raw.includes("1005000000000022") && !raw.includes("secret thing"), "an open sheet's pick is in the public file");
  // The day before its opening day the older sheet is closed too.
  assert.equal(receiptsOf(book(), "2026-12-15").sheets[0].opened, false);
  assert.equal(RECEIPTS.revealDays, RACE.ruled[0], "a sheet opens on its first ruled grading day");
});

test("an opened sheet carries its exact sealed text: anyone recomputes the SHA-256 printed that morning", () => {
  const s = receiptsOf(book(), TODAY).sheets[0];
  assert.equal(sha(s.text), s.sha256);
  assert.match(s.text, /^race\|2026-12-09\|v2\ngated\|1005000000000011\|100\|early\nrank\|1005000000000012\|900\|not\ndoors\|k:cloud night light\|\|early$/);
  assert.equal(s.bitcoinCalendars, 2);
});

test("every pick of an opened sheet is shown with its grades as they are, a miss like a hit; a brand name stays a number", () => {
  const rows = receiptsOf(book(), TODAY).sheets[0].rows;
  const g = rows.find((x) => x.side === "gated");
  assert.equal(g.store[3].grade, "HIT");
  assert.equal(g.store[7].grade, "MISS"); // +50% is under the 7-day line (doubled)
  assert.equal(g.store[14].grade, "OPEN");
  assert.deepEqual([g.worldAfter[7].grade, g.worldAfter[7].countries, g.worldAfter[7].israel], ["REACHED", 4, "ARRIVED"]);
  assert.equal(g.name, "mushroom lamp");
  const rank = rows.find((x) => x.side === "rank");
  assert.equal(rank.store[7].grade, "HIT");
  assert.equal(rank.name, null, "a brand name is never printed");
  assert.equal(rank.item, "1005000000000012");
  assert.deepEqual(rank.worldAfter, {}, "a pick that was known at the seal has no world grade");
  const door = rows.find((x) => x.side === "doors");
  assert.equal(door.item, undefined);
  assert.deepEqual(door.store, {});
});

test("the totals count sealed sheets only, and a lead is said only by the race's own rule", () => {
  const r = receiptsOf(book(), TODAY);
  assert.equal(r.since, OLD);
  const t7 = r.totals.find((t) => t.h === 7);
  assert.deepEqual([t7.sides.rank.graded, t7.sides.rank.hits, t7.sides.gated.graded, t7.sides.gated.hits], [1, 1, 1, 0]);
  assert.equal(r.totals.find((t) => t.h === 3).ruled, false);
  for (const t of r.totals) for (const v of Object.values(t.leads)) assert.equal(v, false, "one morning never leads");
  const html = receiptsHtml(r);
  assert.match(html, /בבדיקה/);
  assert.doesNotMatch(html, /מוביל לפי הכלל/);
});

test("the page: no script, the sealed fingerprint, the closed sheet without its picks, what-IS Hebrew", () => {
  const r = receiptsOf(book(), TODAY);
  const html = receiptsHtml(r);
  assert.doesNotMatch(html, /<script/i);
  assert.ok(html.includes(r.sheets[0].sha256));
  assert.ok(html.includes("https://www.aliexpress.com/item/1005000000000011.html"));
  assert.ok(!html.includes("1005000000000021") && !html.includes("secret thing"));
  assert.doesNotMatch(html, /s\.click/, "the page links the plain store page, never a tracked link");
  const words = html.replace(/<pre[\s\S]*?<\/pre>/g, "").replace(/<[^>]+>/g, " ");
  assert.doesNotMatch(words, /(^|[\s"'(>.,:;־-])(לא|אין|ללא)(?=$|[\s"').,:;<])/, "public copy says what is");
  assert.doesNotMatch(words, /!/);
  // Empty: the first sealed sheet is on its way.
  assert.match(receiptsHtml(receiptsOf({ sheets: [] }, TODAY)), /הגיליון החתום הראשון בדרך/);
});

test("it is wired: the run writes the file, main alone uploads it, the deploy makes the page, the site serves both", () => {
  const run = readFileSync("scripts/radar-v3/run.mjs", "utf8");
  assert.match(run, /if \(!mode\?\.dry && mine\.race\) \{\n\s+const rc = writeReceipts\(mine\.race, today, out\);/);
  const wf = readFileSync(".github/workflows/radar-v3.yml", "utf8");
  assert.match(wf, /if: \$\{\{ github\.ref == 'refs\/heads\/main' && !contains\(github\.event\.head_commit\.message, '\[probe\]'\) \}\}\n\s+continue-on-error: true\n[\s\S]{0,400}gh release upload radar-v3 hunter-out\/early-public\.json --clobber/);
  const dep = readFileSync(".github/workflows/deploy-frontend.yml", "utf8");
  assert.match(dep, /"Radar V3 hunter"\]/);
  assert.match(dep, /gh release download radar-v3 --pattern early-public\.json [^\n]+ node scripts\/radar-v3\/receipts\.mjs page dist\/radar\/early\.json dist\/early\.html/);
  const v = JSON.parse(readFileSync("vercel.json", "utf8"));
  assert.equal(v.rewrites.find((x) => x.source === "/early").destination, "https://hen63165-dotcom.github.io/likelink/early.html");
  assert.equal(v.rewrites.find((x) => x.source === "/early.json").destination, "https://hen63165-dotcom.github.io/likelink/radar/early.json");
  const spa = v.rewrites.findIndex((x) => x.source.startsWith("/(.*)") || x.source === "/:path*");
  if (spa >= 0) assert.ok(v.rewrites.findIndex((x) => x.source === "/early") < spa);
  assert.match(v.headers.find((h) => h.source === "/(audit|five|early|edge|decisions)").headers.find((x) => x.key === "Content-Security-Policy").value, /script-src 'none'/);
  assert.match(readFileSync("public/_redirects", "utf8"), /\/early\.json {2}https:\/\/hen63165-dotcom\.github\.io\/likelink\/radar\/early\.json {2}200\n\/early {2}https:\/\/hen63165-dotcom\.github\.io\/likelink\/early\.html {2}200/);
});
