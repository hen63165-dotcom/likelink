// The Deal Compass & Scenario Time Machine (src/lib/compass/compass.js, src/components/discover/DealCompass.jsx;
// the owner, 1.12): one click per role, four layers on top of the radar's sealed lock. Pinned here: the three roles and
// their memory, the stage read only from the item's own measurements, the lock kept apart from the guidance, positive
// public wording only, and no number the item did not carry (the playbook's fixed time windows aside). No network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { PERSONAS, PERSONA_KEY, STAGES, allLines, compassFor, familyOf, readPersona, signalsOf, waveStage, writePersona } from "../src/lib/compass/compass.js";

const NEG = /(^|[^\p{L}])(לא|אין|ללא)(?=[^\p{L}]|$)/u;
// Real envelopes from the public board of 30.11.
const ENV_FAST = { book: "fresh", sealed: "2026-11-25", due: "2026-12-09", dayN: 5, change: 77.8, area: null, pace: 144.1, similar: null, countries: null, measured: null };
const ENV_FALL = { book: "fresh", sealed: "2026-11-22", due: "2026-12-06", dayN: 8, change: -49.8, area: "watches", pace: -49.1, similar: null, countries: null, measured: null };

test("three roles, in her words, and the choice is remembered (a broken store reads as the first role)", () => {
  assert.deepEqual(PERSONAS.map((p) => p.he), ["בעלי חנויות וסוחרים", "משפיענים ויוצרי תוכן", "קונים חכמים"]);
  const mem = new Map();
  const store = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  assert.equal(readPersona(store), "seller");
  assert.equal(writePersona(store, "creator"), "creator");
  assert.equal(mem.get(PERSONA_KEY), "creator");
  assert.equal(readPersona(store), "creator", "the next radar item opens in the same lens");
  assert.equal(writePersona(store, "nobody"), "seller");
  const broken = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };
  assert.equal(readPersona(broken), "seller");
  assert.equal(writePersona(broken, "shopper"), "shopper", "a private window keeps the choice for the page");
});

test("the wave's stage comes only from the item's measurements, and says which", () => {
  assert.equal(waveStage(signalsOf(ENV_FAST)).id, "early");
  assert.equal(waveStage(signalsOf(ENV_FALL)).id, "peak", "orders falling since the seal: past the crest");
  assert.equal(waveStage(signalsOf({ ...ENV_FAST, pace: 22, dayN: 10 })).id, "active");
  assert.equal(waveStage(signalsOf({ ...ENV_FAST, similar: 4200 })).id, "peak");
  assert.equal(waveStage(signalsOf({ ...ENV_FAST, countries: 30, measured: 51 })).id, "peak");
  assert.equal(waveStage(signalsOf({ book: "fresh", sealed: "2026-11-25" })).id, "measuring", "nothing measured: no stage claimed");
  assert.equal(waveStage(signalsOf({ stage: "EMERGING" }, "concept")).id, "early");
  assert.equal(waveStage(signalsOf({ stage: "RISING" }, "concept")).id, "active");
  assert.equal(waveStage(signalsOf({ stage: "PEAK" }, "concept")).id, "peak");
  const st = waveStage(signalsOf(ENV_FAST));
  assert.deepEqual(st.basis.map((b) => b.k), ["pace", "change", "age"]);
  assert.match(st.basis[0].he, /\+144\.1%/);
});

test("every role gets the four layers; the lock is the same for all and kept apart from the guidance", () => {
  const all = PERSONAS.map((p) => compassFor(ENV_FAST, p.id));
  for (const c of all) {
    assert.ok(STAGES[c.stage.id]);
    assert.ok(c.stage.insight.length > 10);
    assert.equal(c.shield.length, 2);
    for (const x of c.shield) assert.ok(x.risk && x.why && x.fix);
    assert.deepEqual(c.scenarios.map((x) => x.he), ["האצה מהירה", "התקדמות רגועה", "גל חיקויים ורוויה"]);
    assert.ok(c.after.push && c.after.pivot);
    assert.ok(c.playbook.title && c.playbook.step);
  }
  assert.deepEqual(all[0].lock, all[1].lock);
  assert.deepEqual(all[1].lock, all[2].lock);
  assert.notEqual(all[0].playbook.step, all[1].playbook.step, "switching the role switches the brief");
  assert.notEqual(all[1].stage.insight, all[2].stage.insight);
  assert.equal(compassFor(ENV_FALL, "shopper").shield[1].risk, "חומר", "watches read as jewellery: the shield speaks to the product");
  assert.equal(familyOf("earrings"), "jewelry");
  assert.equal(familyOf("shoes"), "fashion");
  assert.equal(familyOf("gadgets"), "tech");
});

test("positive wording only: no לא, אין or ללא in any public line, the panel included", () => {
  for (const line of allLines()) assert.doesNotMatch(line, NEG, line);
  const ui = readFileSync("src/components/discover/DealCompass.jsx", "utf8");
  const hebrew = ui.replace(/\/\/.*$/gm, "").match(/[֐-׿][^<>{}"`]*[֐-׿]/g) || [];
  for (const h of hebrew) assert.doesNotMatch(h, NEG, h);
  // Guidance, never a promise ("safe use" of a toy is about safety, not certainty).
  for (const w of [/מבטיח/, /מובטח/, /בטוח ש/, /הצלחה בטוחה/, /ייעוץ פיננסי/, /רווח מובטח/]) assert.ok(!allLines().some((l) => w.test(l)), String(w));
});

test("no invented numbers: every number shown is the item's own, or the playbook's fixed windows", () => {
  const allowed = new Set(["14", "15", "24", "48", "72", "230"]);
  for (const env of [ENV_FAST, ENV_FALL, { ...ENV_FAST, similar: 340, countries: 2, measured: 51 }]) {
    const own = new Set(JSON.stringify(env).match(/\d+(?:\.\d+)?/g));
    for (const p of PERSONAS) {
      const c = compassFor(env, p.id);
      const shown = JSON.stringify({ stage: [c.stage.he, c.stage.insight, c.stage.basis.map((b) => b.he)], shield: c.shield, scenarios: c.scenarios.map((x) => [x.he, x.rule]), after: c.after, playbook: c.playbook }).replace(/\d{4}-\d{2}-\d{2}/g, "");
      for (const n of shown.match(/\d+(?:\.\d+)?/g) || []) {
        const plain = n.replace(/^0+(?=\d)/, "");
        assert.ok(allowed.has(plain) || own.has(n) || [...own].some((o) => Number(o) === Number(n) || Number(o).toLocaleString("he-IL") === n), `${p.id}: ${n}`);
      }
    }
  }
});

test("the compass sits on the sealed envelopes and on every measured concept card; 12 functions as before", () => {
  const radar = readFileSync("src/components/discover/radar.jsx", "utf8");
  assert.match(radar, /<DealCompass item=\{e\} kind="envelope"/);
  assert.match(radar, /<DealCompass item=\{c\} kind="concept"/);
  const panel = readFileSync("src/components/discover/DealCompass.jsx", "utf8");
  assert.match(panel, /הנעילה המאומתת/);
  assert.match(panel, /תרחיש אפשרי/);
  assert.match(panel, /נקודת הכרעה/);
  assert.match(readFileSync("src/components/discover/dealCompass.css", "utf8"), /#FAF9F7/i);
  const walk = (d) => readdirSync(d).flatMap((n) => { const q = `${d}/${n}`; return statSync(q).isDirectory() ? walk(q) : [q]; });
  assert.ok(walk("api").filter((q) => /\.(mjs|js)$/.test(q) && !q.split("/").some((x) => x.startsWith("_"))).length <= 12);
});

// The owner, 3.12: "what is supposed to open when you press the deal compass?" — a press switched a panel ~1,200 px
// below the six envelopes, so on a phone nothing seemed to happen; the product window had none; and the channel's
// button "to the deal compass" opened the check page, which had none either.
test("an envelope's compass opens right under the envelope pressed, and a second press closes it", () => {
  const radar = readFileSync("src/components/discover/radar.jsx", "utf8");
  const env = radar.slice(radar.indexOf("function Envelopes("), radar.indexOf("function PathLine("));
  assert.match(env, /setPicked\(\(p\) => \(p === i \? null : i\)\)/, "a second press closes it");
  assert.match(env, /aria-expanded=\{picked === i\}/);
  assert.match(env, /סגירת המצפן/);
  // Inside the envelope's own card, before the card closes: never one shared panel after the list.
  const li = env.slice(env.indexOf("{list.map((e, i) => {"), env.indexOf("</ul>"));
  assert.match(li, /<DealCompass item=\{e\} kind="envelope"/);
  assert.ok(li.indexOf("<DealCompass") < li.lastIndexOf("</li>"), "the compass is inside the envelope's card");
  assert.doesNotMatch(env.slice(env.indexOf("</ul>")), /<DealCompass/, "no panel after the list");
  assert.match(env, /scrollIntoView/, "an opening low on the screen is brought into view");
});

test("the radar's product window carries the compass on the Hebrew page, opened by the kind's own seal", () => {
  const ui = readFileSync("src/components/discover/RadarSignals.jsx", "utf8");
  const drawer = ui.slice(ui.indexOf("function SignalDrawer("), ui.indexOf("function SignalCard("));
  assert.match(drawer, /<DealCompass item=\{compassItem\} kind="concept" seal=/);
  assert.match(drawer, /if \(lang === "en"\) return null;/, "Hebrew guidance stays on the Hebrew page");
  assert.match(drawer, /ll-cmp-fold/);
});

test("the check page shows the compass for a clean check, and opens it for the channel's compass button", () => {
  const ui = readFileSync("src/components/discover/magic.jsx", "utf8");
  assert.match(ui, /<MagicCompass item=\{report\.item\} hype=\{state\.hype\} verdict=\{report\.verdict\} \/>/);
  const comp = ui.slice(ui.indexOf("function MagicCompass("), ui.indexOf("function RealDeal("));
  assert.match(comp, /verdict !== "OK"/, "a stopped kind or a brand-name item gets none");
  assert.match(comp, /utm_campaign=compass/);
  assert.match(comp, /measuredNow=\{!concept\}/);
  // The channel's button still lands on the check page with that campaign.
  const card = readFileSync("src/lib/growth/channelCard.js", "utf8");
  const link = card.slice(card.indexOf("export function compassLink("), card.indexOf("export function compassLink(") + 600);
  assert.match(link, /utm_campaign=compass/);
  assert.match(link, /\/magic\?u=/);
});

test("the first line says only what is true of the item: locked, on the radar since, or measured now", () => {
  const panel = readFileSync("src/components/discover/DealCompass.jsx", "utf8");
  assert.match(panel, /const locked = kind === "envelope" \|\| Boolean\(seal\?\.day\)/);
  assert.match(panel, /נמדד עכשיו, ברגע הבדיקה/);
  assert.match(panel, /על הרדאר מ־/);
  // A kind's listings come from its own count, never from a series that reads as nothing.
  const concept = { stage: "RISING", listings: [["2026-11-26", 87]], today: { listings: 88 }, since: "2026-11-26", kind: "kids" };
  assert.equal(signalsOf(concept, "concept").similar, 88);
  // An envelope's pace is the one read on its seal day; a kind's is its latest week.
  assert.match(waveStage(signalsOf(ENV_FAST)).basis.find((b) => b.k === "pace").he, /ביום החתימה/);
  assert.match(waveStage(signalsOf({ ...concept, weekPct: 12 }, "concept")).basis.find((b) => b.k === "pace").he, /^קצב ההזמנות/);
});
