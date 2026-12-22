// /api/v1/gap (the owner, 22.12: "that in Israel they know what is going to rise before it arrived, and in the
// world too; that everyone takes keys from me"). The kinds the world's search boxes already complete and one
// country's do not yet, from the morning's reading. Rules pinned here: a measurement of search suggestions (never
// sales, never a forecast), unread is never quiet, a locked radar gives counts and never a kind, and a share of
// arrivals is not said before enough were observed.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { COMMERCIAL, GAP_VIEW, gapCountry, gapView } from "../src/lib/keys/commercial.js";
import { V1_PATHS } from "../src/lib/keys/apiV1.js";

const ALL = GAP_VIEW.countries;
const wg = (where, measured = ALL.length) => ({ d: "2026-12-22", state: "KNOWN", where, measured, confidence: "HIGH" });
const abroad = ALL.filter((c) => c !== "il" && c !== "br");
const board = { at: "2026-12-22T06:00:00Z", concepts: [
  { id: "a", he: "א", en: "a thing", worldGap: wg(abroad), gap: { state: "GAP", confidence: "HIGH" } },
  { id: "b", he: "ב", worldGap: wg([...abroad, "br"]), gap: { state: "ARRIVING", confidence: "LOW" } },
  { id: "c", he: "ג", worldGap: wg([...abroad, "br", "il"]), gap: { state: "ARRIVED", arrivedOn: "2026-12-21" } },
  { id: "d", he: "ד", worldGap: wg(abroad), gap: { state: "UNKNOWN" } },
  { id: "e", he: "ה", worldGap: wg(["us", "gb"]), gap: { state: "GAP" } },
  { id: "f", he: "ו", worldGap: wg(abroad.slice(0, 10), 20), gap: { state: "GAP" } },
] };

test("the address is wired: path, allowance list, rewrite", () => {
  assert.equal(V1_PATHS.gap, "/api/v1/gap");
  assert.ok(COMMERCIAL.memory.includes("gap"));
  const v = JSON.parse(fs.readFileSync("vercel.json", "utf8"));
  assert.ok(v.rewrites.some((r) => r.source === "/api/v1/gap" && r.destination === "/api/store?mode=keys&op=gap"));
});

test("Israel: quiet and first signs are listed, searched and unread are not, under three countries abroad is not a gap", () => {
  const v = gapView(board);
  assert.equal(v.status, "AVAILABLE");
  assert.equal(v.country, "il");
  assert.equal(v.board_day, "2026-12-22");
  assert.deepEqual(v.kinds.map((k) => [k.id, k.home]), [["a", "QUIET"], ["f", "QUIET"], ["b", "FIRST_SIGNS"]]);
  assert.deepEqual(v.tally, { kinds_searched_abroad_and_read_at_home: 4, quiet_at_home: 2, first_signs_at_home: 1 });
  assert.equal(v.record.arrivals_observed_on_this_board, 1);
  assert.equal(v.record.share_that_arrived.status, "NOT_AVAILABLE");
  assert.ok(v.kinds.every((k) => k.kind === "OBSERVED_SIGNAL"));
});

test("another country: quiet only when every country answered that morning; unread is never quiet", () => {
  const v = gapView(board, { country: "BR" });
  assert.equal(v.country, "br");
  // a and d: every country answered and Brazil is absent. f: only 20 answered, so Brazil is unread, never quiet.
  assert.deepEqual(v.kinds.map((k) => k.id).sort(), ["a", "d"]);
  assert.equal(v.record.status, "NOT_AVAILABLE");
});

test("a locked radar gives the counts and never a kind; an unknown country and a missing board are said", () => {
  const l = gapView(board, { locked: true, plans: "P" });
  assert.equal(l.status, "COUNTS_ONLY");
  assert.equal(l.kinds, null);
  assert.equal(l.tally.quiet_at_home, 2);
  assert.ok(!JSON.stringify(l).includes("a thing"));
  assert.equal(gapView(board, { country: "zz" }).status, "UNKNOWN_COUNTRY");
  assert.equal(gapCountry(""), "il");
  assert.equal(gapView(null).status, "NOT_AVAILABLE");
  assert.equal(gapView({ at: "x" }).status, "NOT_AVAILABLE");
  assert.equal(gapView({ at: "2026-12-22", concepts: [] }).status, "NONE_THIS_MORNING");
});

test("the words never promise: no sales, hit or forecast claim", () => {
  const text = JSON.stringify(gapView(board));
  assert.ok(!/will (arrive|rise|sell)|guarantee|sure to/i.test(text));
  assert.ok(/never sales/.test(text));
});
