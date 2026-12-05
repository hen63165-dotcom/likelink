// 🎪 The campaign study (radar-v3/lib/campaign.js; the owner, 5.12 night: "find a way ahead even of Meta"): the
// store's own dated campaigns, followed from before they start and graded against pace-matched twins from the
// radar's readings. These tests pin the rules written before the first reading: which campaigns are followed (never
// Top Brands), how the base days and the twins are chosen (never by the outcome), the sign-test verdict, that only a
// morning run keeps the file, and that the log prints counts only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CAMPAIGN, addReadings, baseDays, campaignLines, campaignOf, campaignPairs, campaignVerdict, pruneStudy, upcoming } from "../radar-v3/lib/campaign.js";

const D0 = Date.parse("2026-12-01T00:00:00Z");
const day = (i) => new Date(D0 + i * 86_400_000).toISOString().slice(0, 10);

test("the rules are fixed before the first reading", () => {
  assert.deepEqual([...CAMPAIGN.kinds], ["Bestsellers", "Big Save"]);
  assert.deepEqual(CAMPAIGN.lines.map((l) => [l.h, l.line]), [[3, 10], [7, 25]], "the duel's own lines");
  assert.equal(CAMPAIGN.ahead, 7);
  assert.equal(CAMPAIGN.p, 0.05);
});

test("a dated campaign is read from its own name, in the year nearest today", () => {
  assert.deepEqual(campaignOf("1207-1213 Gift Season- Big Save", "2026-12-05"), { name: "1207-1213 Gift Season- Big Save", event: "Gift Season", kind: "Big Save", start: "2026-12-07", end: "2026-12-13" });
  assert.equal(campaignOf("1229-0104 New Year- Bestsellers", "2026-12-25").end, "2027-01-04", "a window across the new year");
  assert.equal(campaignOf("AEB_ PhoneAccessories_EG", "2026-12-05"), null, "an undated list is never a campaign");
  const names = ["1130-1203 Cyber Monday - Bestsellers", "1207-1213 Gift Season- Bestsellers", "1207-1213 Gift Season- Big Save", "1207-1213 Gift Season- Top Brands", "1225-1231 Later - Bestsellers"];
  assert.deepEqual(upcoming(names, "2026-12-05").map((c) => c.name), ["1207-1213 Gift Season- Bestsellers", "1207-1213 Gift Season- Big Save"], "started, too far, or brand goods: never followed");
});

// A campaign of 20 products and 200 items the radar measures, all read on days 5 (E) and 6 (P). The campaign items
// grow like their twins before, then jump after P when `push` is on.
function world({ push = true } = {}) {
  const ids = Array.from({ length: 20 }, (_, i) => String(7_000_000_000 + i));
  const c = campaignOf("1207-1213 Gift Season- Big Save", day(5));
  let study = {};
  const readsOn = (d, f) => Object.fromEntries(ids.map((id, i) => [id, f(i)]));
  study = addReadings(study, c, day(5), readsOn(day(5), (i) => 1000 + i * 10));
  study = addReadings(study, c, day(6), readsOn(day(6), (i) => 1010 + i * 10));
  study = addReadings(study, c, day(9), readsOn(day(9), (i) => (push ? 1300 : 1040) + i * 10));
  const items = {};
  for (let n = 0; n < 200; n++) {
    const o = 900 + n * 5;
    items[String(8_000_000_000 + n)] = [[day(5), o], [day(6), o + 10], [day(9), o + 40]];
  }
  return { study, items, entry: study[c.name] };
}

test("the twins are chosen by the size and the pace before the start, never by the outcome", () => {
  const a = world({ push: true }), b = world({ push: false });
  const pa = campaignPairs(a.entry, a.items, CAMPAIGN.lines[0]);
  const pb = campaignPairs(b.entry, b.items, CAMPAIGN.lines[0]);
  assert.deepEqual(baseDays(a.entry), { E: day(5), P: day(6) });
  assert.equal(pa.pairs.length, 20);
  assert.deepEqual(pa.pairs.map((x) => x.twin.o), pb.pairs.map((x) => x.twin.o), "the same twins whatever happens after P");
  assert.ok(pa.pairs.every((x) => x.twin.o >= x.o / 2 && x.twin.o <= x.o * 2));
});

test("the verdict: the plan leads only when the pairs won beat the pairs lost by the sign test", () => {
  const up = world({ push: true });
  const v = campaignVerdict(campaignPairs(up.entry, up.items, CAMPAIGN.lines[0]).pairs);
  assert.equal(v.graded, 20);
  assert.equal(v.wins, 20);
  assert.equal(v.leads, true);
  const flat = world({ push: false });
  const w = campaignVerdict(campaignPairs(flat.entry, flat.items, CAMPAIGN.lines[0]).pairs);
  assert.equal(w.leads, false, "no push, no lead");
  const waiting = campaignPairs(up.entry, up.items, CAMPAIGN.lines[1]);
  assert.equal(campaignVerdict(waiting.pairs).graded, 0, "the 7-day line is unread: nothing graded");
});

test("old campaigns leave, and the log prints counts only", () => {
  const { study, items } = world();
  assert.equal(Object.keys(pruneStudy(study, day(60))).length, 0);
  const text = campaignLines(study, items, day(10)).join("\n");
  assert.match(text, /20 products followed/);
  assert.match(text, /pairs won 20, lost 0/);
  assert.doesNotMatch(text, /7000000|8000000/);
});

test("only a morning run keeps the file, nothing is public, and the hunt is untouched by a failure", () => {
  const src = readFileSync(new URL("../scripts/radar-v3/campaign.mjs", import.meta.url), "utf8");
  assert.match(src, /CAMPAIGN_WRITE === "1"/);
  assert.doesNotMatch(src, /YOUTUBE|youtube\.googleapis/);
  const wf = readFileSync(new URL("../.github/workflows/radar-v3.yml", import.meta.url), "utf8");
  const step = wf.slice(wf.indexOf("- name: The campaign study"));
  assert.match(step, /continue-on-error: true/);
  assert.match(step, /CAMPAIGN_WRITE: \$\{\{ github\.event_name != 'push' && '1' \|\| '' \}\}/);
  assert.match(step, /campaign\.enc/);
  const lib = readFileSync(new URL("../radar-v3/lib/campaign.js", import.meta.url), "utf8");
  assert.doesNotMatch(lib, /fetch\(|writeFile|process\.env/);
});
