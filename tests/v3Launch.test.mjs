// 🚀 The launch door (radar-v3/lib/launch.js; the owner, 9.12, over a luxury house's blue blush the radar never saw).
// A house's name is recognised and never kept; a call needs two sources; the base is the store's listing count; a
// saturated phrase is never a call; the grade and the rule were written before the first sheet; the misses are kept.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  HOUSES, LAUNCH, MISSES, dupePhrase, gradeLaunches, launchCandidates, launchDue, launchSheet, launchSheetText, launchSignals,
  launchTables, mergeSignals, namesHouse, launchLeads,
} from "../radar-v3/lib/launch.js";

const D = "2026-12-09";

test("a launch title gives the look in plain words, never the house's name", () => {
  assert.equal(dupePhrase("Dior launches a blue blush that changes colour"), "blue blush");
  assert.equal(dupePhrase("Dior Rosy Glow Ice Blue Blush is everywhere"), "ice blue blush");
  assert.equal(dupePhrase("Miu Miu jelly sandals are back"), "jelly sandal");
  assert.equal(dupePhrase("Prada unveils woven leather tote"), "woven leather tote");
  for (const t of ["Dior launches a blue blush", "Miu Miu jelly sandals", "Prada woven leather tote"]) {
    const p = dupePhrase(t);
    assert.ok(p && !namesHouse(p), p);
    for (const h of HOUSES) assert.ok(!new RegExp(`\\b${h}\\b`, "i").test(p), `${h} in ${p}`);
  }
});

test("too wide, or no house: no phrase", () => {
  assert.equal(dupePhrase("The viral Dior blush"), null, "a bare kind is too wide to be a look");
  assert.equal(dupePhrase("Chanel new lipstick"), null);
  assert.equal(dupePhrase("blue blush trend"), null, "no house: not a launch");
  assert.equal(dupePhrase(""), null);
});

test("a call needs two different sources in the window; one source is the control pool", () => {
  const sig = launchSignals({
    articles: [
      { title: "Dior launches a blue blush", domain: "vogue.com", d: D },
      { title: "The Dior blue blush everyone wants", domain: "allure.com", d: D },
      { title: "Prada woven leather tote unveiled", domain: "vogue.com", d: D },
    ],
    boxes: [{ q: "dior new", completions: ["dior blue blush", "dior new perfume"], d: D }],
  });
  const kept = mergeSignals([], sig, D);
  const c = launchCandidates(kept, {}, D);
  assert.deepEqual(c.calls.map((x) => x.key), ["blue blush"]);
  assert.equal(c.calls[0].sources, 3);
  assert.deepEqual(c.singles, ["woven leather tote"]);
  // older than the window drops
  assert.equal(mergeSignals([{ key: "x y", source: "box", d: "2026-11-01" }], [], D).length, 0);
});

test("the sheet: the store's base, a saturated phrase is never a call, an unread base waits", () => {
  const sh = launchSheet(D, { calls: [{ key: "blue blush", sources: 3 }, { key: "pink blush", sources: 2 }, { key: "red bag", sources: 2 }], singles: ["woven tote"] },
    { "blue blush": 12, "pink blush": 9000, "red bag": null, "woven tote": 40 });
  assert.deepEqual(sh.entries.map((e) => `${e.role}:${e.key}:${e.base}`), ["call:blue blush:12", "control:woven tote:40"]);
  assert.equal(sh.saturated, 1);
  assert.equal(sh.unread, 1);
  assert.match(launchSheetText(sh), /^launch\|2026-12-09\|launch-1\.0\ncall\|blue blush\|12\ncontrol\|woven tote\|40$/);
});

test("the grade: arrived at max(1.5 × base, base + 30), unread past the slack, never edited", () => {
  let book = { sheets: { [D]: { d: D, version: LAUNCH.version, entries: [{ key: "blue blush", role: "call", base: 12 }, { key: "woven tote", role: "control", base: 100 }] } } };
  assert.deepEqual(launchDue(book, "2026-12-12"), [], "nothing due in the first days");
  assert.deepEqual(launchDue(book, "2026-12-23").sort(), ["blue blush", "woven tote"]);
  book = gradeLaunches(book, { "blue blush": 42, "woven tote": 149 }, "2026-12-23");
  assert.equal(book.sheets[D].entries[0].grades[14].g, "ARRIVED");
  assert.equal(book.sheets[D].entries[1].grades[14].g, "QUIET");
  const again = gradeLaunches(book, { "blue blush": 0 }, "2026-12-24");
  assert.equal(again.sheets[D].entries[0].grades[14].g, "ARRIVED", "a grade is never edited");
  const late = gradeLaunches(book, {}, "2027-01-11");
  assert.equal(late.sheets[D].entries[0].grades[28].g, "UNREAD");
});

test("the rule: works only with 20 a side, a larger share and Fisher p ≤ 0.05", () => {
  const mk = (role, arrived, n) => Array.from({ length: n }, (_, i) => ({ key: `${role}${i}`, role, base: 1, grades: { 14: { g: i < arrived ? "ARRIVED" : "QUIET" } } }));
  const small = launchTables({ sheets: { [D]: { d: D, entries: [...mk("call", 5, 5), ...mk("control", 0, 5)] } } });
  assert.equal(small[14].works, false, "five a side is measuring");
  const big = launchTables({ sheets: { [D]: { d: D, entries: [...mk("call", 15, 20), ...mk("control", 3, 20)] } } });
  assert.equal(big[14].works, true);
  assert.ok(big[14].p <= 0.05);
  const even = launchTables({ sheets: { [D]: { d: D, entries: [...mk("call", 6, 20), ...mk("control", 6, 20)] } } });
  assert.equal(even[14].works, false);
});

test("the misses ledger keeps the blue blush and the watch, each with its door", () => {
  assert.ok(MISSES.some((m) => m.seen === "2026-12-09" && m.door === "launch"));
  assert.ok(MISSES.every((m) => /^\d{4}-\d{2}-\d{2}$/.test(m.seen) && m.door));
});

test("the runner logs no phrase or house and touches neither frozen radar", () => {
  const src = readFileSync("scripts/radar-v3/launch.mjs", "utf8");
  assert.doesNotMatch(src, /console\.log\([^)]*\b(key|phrase|title|house)\b[^)]*\)/, "the log prints counts and the hash only");
  assert.doesNotMatch(src, /radar-v2\/|writeFileSync\([^)]*state\.enc/);
});

test("a box completion that asks for a dupe is its own source; a print look is a look", () => {
  const s = launchSignals({ boxes: [{ d: D, completions: ["dior newspaper bag", "dior blue blush dupe"] }] });
  assert.deepEqual(s.map((x) => `${x.key}|${x.source}`), ["newspaper bag|box", "blue blush|box-dupe"]);
});

test("the lead to saturation: read weekly after the seal, the crossing day stamped once", () => {
  let book = { sheets: { [D]: { d: D, version: LAUNCH.version, entries: [{ key: "blue blush", role: "call", base: 12 }, { key: "pink bag", role: "call", base: 900 }] } } };
  assert.deepEqual(launchDue(book, "2026-12-15"), []);
  assert.deepEqual(launchDue(book, "2026-12-16").sort(), ["blue blush", "pink bag"]);
  book = gradeLaunches(book, { "blue blush": 150, "pink bag": 1000 }, "2026-12-16");
  assert.deepEqual(launchDue(book, "2026-12-20"), [], "read this week already");
  book = gradeLaunches(book, { "blue blush": 2500 }, "2026-12-30");
  assert.equal(book.sheets[D].entries[0].saturatedOn, "2026-12-30");
  book = gradeLaunches(book, { "blue blush": 9000 }, "2027-01-06");
  assert.equal(book.sheets[D].entries[0].saturatedOn, "2026-12-30", "stamped once");
  const lead = launchLeads(book);
  assert.equal(lead.atBirth, 1, "a 900-listing base is not a birth");
  assert.equal(lead.saturated, 1);
  assert.equal(lead.median, 21);
});

test("worldwide: every house in the US daily, a rotating quarter elsewhere; two countries are two sources", async () => {
  const { housesFor } = await import("../radar-v3/lib/launch.js");
  assert.equal(housesFor("us", D).length, HOUSES.length);
  const seen = new Set();
  for (let i = 0; i < LAUNCH.slices; i += 1) for (const h of housesFor("kr", new Date(Date.parse(`${D}T00:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10))) seen.add(h);
  assert.equal(seen.size, HOUSES.length, "every house in every country within four days");
  const s = launchSignals({ boxes: [{ d: D, gl: "us", completions: ["dior blue blush"] }, { d: D, gl: "kr", completions: ["dior blue blush"] }] });
  const c = launchCandidates(mergeSignals([], s, D), {}, D);
  assert.deepEqual(c.calls.map((x) => `${x.key}:${x.sources}`), ["blue blush:2"]);
});

test("the trend register keeps every launch, the house included, from one source up; the first day never moves", async () => {
  const { trendName, trendMentions, registerTrends, findTrend, registerSealText } = await import("../radar-v3/lib/launch.js");
  assert.equal(trendName("Dior launches a blue blush that changes colour"), "dior blue blush");
  assert.equal(trendName("The viral Dior blush"), "dior blush", "a bare kind is kept in the register");
  assert.equal(trendName("Cult Gaia x Bratz: fuzzy doll bag charms"), "cult gaia x bratz fuzzy doll");
  let r = registerTrends({}, trendMentions({ articles: [{ title: "Dior launches a blue blush", domain: "a.com", d: D }] }), D);
  assert.deepEqual(r.fresh, ["dior blue blush"]);
  r = registerTrends(r.register, trendMentions({ boxes: [{ d: "2026-12-12", gl: "kr", completions: ["dior blue blush"] }] }), "2026-12-12");
  assert.deepEqual(r.fresh, []);
  assert.equal(r.register["dior blue blush"].first, D, "never moved");
  assert.equal(r.register["dior blue blush"].sources.length, 2);
  assert.deepEqual(findTrend(r.register, "blue blush").map((x) => x.first), [D]);
  assert.equal(registerSealText(D, ["b", "a"]), `trends|${D}\na\nb`);
});

test("find prints a day, a book and a fingerprint per hit, never the name (the run log is public)", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync(new URL("../scripts/radar-v3/launch.mjs", import.meta.url), "utf8");
  const body = src.slice(src.indexOf("export function find("));
  const prints = body.match(/console\.log\(`  \$\{h\.d\}[^\n]*/g) || [];
  assert.equal(prints.length, 1);
  assert.ok(!/h\.name\}|h\.more\}/.test(prints[0]), "no name or look in the public log");
  assert.ok(/sha256/.test(prints[0]));
});

test("the press door: each feed after its own robots.txt, in parallel; one that fails or is closed is one row, never the door", async () => {
  const { launchPress } = await import("../scripts/radar-v3/launch.mjs");
  const rss = (t, d) => `<rss><channel><item><title>${t}</title><link>https://a.example/x</link><pubDate>${d}</pubDate></item></channel></rss>`;
  const feeds = [["open", "https://open.example", "/feed"], ["closed", "https://closed.example", "/feed"], ["down", "https://down.example", "/feed"], ["old", "https://old.example", "/feed"]];
  const f = async (url) => {
    const u = new URL(String(url));
    if (u.hostname === "closed.example" && u.pathname === "/robots.txt") return new Response("User-agent: *\nDisallow: /", { status: 200 });
    if (u.pathname === "/robots.txt") return new Response("", { status: 404 });
    if (u.hostname === "down.example") throw new TypeError("fetch failed");
    if (u.hostname === "old.example") return new Response(rss("Dior unveils a blue blush", "Mon, 01 Jan 2024 10:00:00 GMT"), { status: 200 });
    return new Response(rss("Dior unveils a new blue blush", "Wed, 09 Dec 2026 08:00:00 GMT"), { status: 200 });
  };
  const got = await launchPress(f, "2026-12-09", { feeds });
  const st = Object.fromEntries(got.doors.map((d) => [d.id, d.state]));
  assert.equal(st.open, "OK");
  assert.equal(st.closed, "CLOSED_BY_ITS_RULES");
  assert.equal(st.down, "TypeError");
  assert.equal(st.old, "EMPTY", "an entry older than the window is no news this week");
  assert.equal(got.articles.length, 1);
  assert.equal(got.articles[0].domain, "open.example");
});

test("the register's clock: looks sealed under the line are followed every few days; the crossing day is stamped once; a late look is never counted", async () => {
  const { syncLooks, looksDue, recordLooks, lookLeads, LOOK_WATCH } = await import("../radar-v3/lib/launch.js");
  const register = {
    "dior blue blush": { first: "2026-12-01", look: "blue blush", base: 120 },
    "house x bag": { first: "2026-12-01", look: "fuzzy bag", base: 5000 },
    "no look": { first: "2026-12-01", look: null, base: 3 },
  };
  let looks = syncLooks({}, register);
  assert.deepEqual(Object.keys(looks), ["blue blush"], "only a look sealed at or under the line");
  assert.deepEqual(looksDue(looks, "2026-12-02"), [], "not before every few days");
  assert.deepEqual(looksDue(looks, "2026-12-04"), ["blue blush"]);
  looks = recordLooks(looks, { "blue blush": null }, "2026-12-04");
  assert.equal(looks["blue blush"].reads.length, 0, "an unread look waits");
  looks = recordLooks(looks, { "blue blush": 900 }, "2026-12-04");
  looks = recordLooks(looks, { "blue blush": 2500 }, "2026-12-10");
  looks = recordLooks(looks, { "blue blush": 3000 }, "2026-12-13");
  assert.equal(looks["blue blush"].fullOn, "2026-12-10", "stamped once, never moved");
  assert.deepEqual(looksDue(looks, "2026-12-20"), [], "a look past the line is not read again");
  const l = lookLeads(looks, "2026-12-20");
  assert.equal(l.crossed, 1);
  assert.equal(l.median, 9);
  assert.equal(LOOK_WATCH.perRun, 25);
});
