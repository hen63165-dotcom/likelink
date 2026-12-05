// 🧭 The edge lab on the runner (radar-v3/lib/edgeLab.js): does a listing's store or kind, starting to run,
// pick the products that take off better than the simple ranking? A look back on the radar's real state,
// read only, no network. The log prints totals only — never an item, a store or a name.
//   node scripts/radar-v3/edge-eval.mjs <radar state dir>
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { RULES, edgeRun, edgeVerdict } from "../../radar-v3/lib/edgeLab.js";
import { DOORS, LEAD, leadRun } from "../../radar-v3/lib/leadLab.js";
import { RACE_LAB, labLines, labRun, labVerdict } from "../../radar-v3/lib/raceLab.js";
import { GIANTS_LAB, giantsLines, giantsRun, giantsVerdict } from "../../radar-v3/lib/giantsLab.js";
import { GUARANTEE, guaranteeLines, guaranteeRun, guaranteeVerdict } from "../../radar-v3/lib/guaranteeLab.js";
import { IGNITION, ignitionLines, ignitionRun, ignitionVerdict } from "../../radar-v3/lib/ignitionLab.js";

const readJson = (p, fallback) => { try { return JSON.parse(readFileSync(p, "utf8")); } catch { return fallback; } };

export function leadLines(r, { lead = LEAD } = {}) {
  const name = { stores: `stores (${lead.stores}+ different stores listing the name unsold)`, creators: "creators (haul videos naming it)", shops: "new web shops (a shop's name holding it)" };
  const out = [`lead: winners (first read under ${lead.from} orders in 30 days, later ${lead.to}+) ${r.winners}, with a name ${r.withName} · names in the pool ${r.poolNames}, of them winners' ${r.winnerNames}`];
  out.push(`lead: the simple ranking (top ${lead.k} by weekly pace) had ${r.ranking.caught} of the winners in its top at some morning; before their takeoff ${r.ranking.beforeT} (median ${r.ranking.leadT ?? "-"} days before)`);
  for (const d of DOORS) {
    const x = r.doors[d];
    out.push(`lead: ${name[d]}: named ${x.named} winners · before the takeoff ${x.beforeT} (median ${x.leadT ?? "-"} days) · before the simple ranking ${x.beforeR} (median ${x.leadR ?? "-"} days) · of the ${x.namesNamed} pool names it named, ${x.namesWon} were winners' (${x.precisionPct ?? "-"}% against ${x.basePct ?? "-"}% of all names, p ${x.p === null ? "-" : Math.round(x.p * 10000) / 10000})`);
  }
  return out;
}

export function verdictLines(label, rows, v) {
  if (!rows.length) return [`edge ${label}: no tested morning yet`];
  const base = Math.round((rows.reduce((s, r) => s + r.rate * r.n, 0) / rows.reduce((s, r) => s + r.n, 0)) * 1000) / 10;
  const out = [`edge ${label}: ${v.mornings} mornings (${v.from} … ${v.to}, the later half from ${v.splitAt}) · pool a morning ${rows.map((r) => r.n).join("/")} · with a store measured ${rows.map((r) => r.withStore).join("/")} · with a name measured ${rows.map((r) => r.withKind).join("/")} · base rate ${base}%`];
  for (const r of RULES) {
    const e = v.early[r.id], l = v.late[r.id];
    out.push(`edge ${label} ${r.id.padEnd(18)} earlier ${e.hits}/${e.of} (${e.rate ?? "-"}%) auc ${e.auc ?? "-"} · later ${l.hits}/${l.of} (${l.rate ?? "-"}%) auc ${l.auc ?? "-"} · later mornings vs the ranking ${l.wins}-${l.losses}-${l.ties} (p ${l.p ?? "-"})`);
  }
  out.push(`edge ${label}: chosen on the earlier half: ${v.chosen ?? "-"} · on the later half ${v.chosen ? `${v.late[v.chosen].rate}%` : "-"} against the simple ranking ${v.late.ranking.rate}% · ${v.leads ? "LEADS (more mornings won than lost, p ≤ 0.05)" : "does not lead"}`);
  return out;
}

function main() {
  const dir = process.argv[2] || "hunter-in";
  const pool = readJson(join(dir, "fresh.json"), {});
  const items = readJson(join(dir, "items.json"), {});
  const today = process.env.LAB_TODAY || new Date().toISOString().slice(0, 10);
  const withShop = Object.values(pool).filter((e) => e?.shop).length;
  console.log(`edge: the radar's pool ${Object.keys(pool).length} listings (${withShop} with the store's id) · ${Object.keys(items).length} measured items · a look back, never a sealed result`);
  const t0 = Date.now();
  for (const [label, opts] of [["3 days +10% (≥ 10 orders)", { h: 3 }], ["7 days +25% (≥ 10 orders)", { h: 7 }], ["takeoff 7 days ×2 (10–300 orders)", { h: 7, line: 100, minO: 10, maxO: 300 }], ["takeoff 5 days ×2 (10–300 orders)", { h: 5, line: 100, minO: 10, maxO: 300 }]]) {
    const rows = edgeRun(pool, items, today, opts);
    for (const line of verdictLines(label, rows, edgeVerdict(rows))) console.log(line);
  }
  console.log(`edge: took ${Math.round((Date.now() - t0) / 1000)} s`);
  // 🏁 The lead lab (radar-v3/lib/leadLab.js): who named the winners first, the doors or the simple ranking.
  const t1 = Date.now();
  const state = { pool, items, prelaunch: readJson(join(dir, "prelaunch.json"), {}), hauls: readJson(join(dir, "hauls.json"), {}), shopWords: readJson(join(dir, "shop-words.json"), {}), prices: readJson(join(dir, "prices.json"), {}) };
  // The line set before the first reading (100 → 300) and, because it found only a handful of winners on
  // 5.12 (run 47520497513), two wider lines; all three printed, none chosen after the fact.
  for (const lead of [LEAD, { ...LEAD, to: 200 }, { ...LEAD, from: 30, to: 100 }]) {
    console.log(`lead: — the line ${lead.from} → ${lead.to} orders in 30 days —`);
    for (const line of leadLines(leadRun(state, { lead }), { lead })) console.log(line);
  }
  console.log(`lead: took ${Math.round((Date.now() - t1) / 1000)} s · a look back, never a sealed result`);
  // 🎯 The race lab (radar-v3/lib/raceLab.js): among the early names, which rule finds the ones that take
  // off; chosen on the earlier half, graded on the later half. The race's own lines, fixed before the run.
  const t2 = Date.now();
  for (const ln of RACE_LAB.lines) {
    const label = ln.h === 7 ? "7 days doubled" : `${ln.h} days +${ln.line}%`;
    const rows = labRun(state, today, ln);
    for (const line of labLines(label, rows, labVerdict(rows))) console.log(line);
  }
  console.log(`race lab: price record ${Object.keys(state.prices).length} items · satisfaction read on ${Object.values(pool).filter((e) => Number.isFinite(Number(e?.sat))).length} pool listings`);
  console.log(`race lab: took ${Math.round((Date.now() - t2) / 1000)} s · a look back, never a sealed result`);
  // 🏛️ The giants lab (radar-v3/lib/giantsLab.js): does uniting every giant's lens beat the simple ranking on the
  // radar's own past mornings? Walk-forward, the verdict on the later half only; totals only.
  const t3 = Date.now();
  const gstate = { ...state, noise: readJson(join(dir, "noise.json"), {}), window: readJson(join(dir, "window.json"), {}) };
  const cache = new Map();
  for (const q of GIANTS_LAB.questions) {
    for (const ln of q.lines) {
      const label = `${q.id} ${ln.h} days ${ln.line === 100 ? "doubled" : `+${ln.line}%`} (${q.k} picks)`;
      const rows = giantsRun(gstate, today, q, ln, { rowsCache: cache });
      for (const line of giantsLines(label, rows, giantsVerdict(rows))) console.log(line);
    }
  }
  console.log(`giants lab: took ${Math.round((Date.now() - t3) / 1000)} s · a look back, never a sealed result`);
  // 📜 The guarantee lab (radar-v3/lib/guaranteeLab.js): conformal selection, the picks the radar can stand behind
  // with a share of misses at most α, quiet on a weak morning; the same rows as the giants lab; totals only.
  const t4 = Date.now();
  for (const q of GUARANTEE.questions) {
    for (const ln of q.lines) {
      const label = `${q.id} ${ln.h} days ${ln.line === 100 ? "doubled" : `+${ln.line}%`}`;
      const rows = guaranteeRun(gstate, today, q, ln, { rowsCache: cache });
      for (const line of guaranteeLines(label, rows, guaranteeVerdict(rows))) console.log(line);
    }
  }
  console.log(`guarantee lab: took ${Math.round((Date.now() - t4) / 1000)} s · a look back, never a sealed result`);
  // 🔥 The ignition lab (radar-v3/lib/ignitionLab.js): a small product's sudden jump at few stores, against the
  // simple ranking's same-count picks of the same size; walk-forward halves, totals only.
  const t5 = Date.now();
  for (const ln of IGNITION.lines) {
    const rows = ignitionRun(state, today, ln);
    for (const line of ignitionLines(ln.label, rows, ignitionVerdict(rows))) console.log(line);
  }
  console.log(`ignition lab: took ${Math.round((Date.now() - t5) / 1000)} s · a look back, never a sealed result`);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
