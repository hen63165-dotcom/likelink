// 🛃 The customs echo on the runner (radar-v3/lib/customs.js). Opens the radar's own state read only (its readings
// and its three customs files: EU, UK, US) and runs:
//   lab      — the look back over every past morning of the readings (a direction, never a proof); counts only.
//   morning  — the forward test: grades the due sheets, writes this morning's sheet, prints its SHA-256 BEFORE the
//              outcome, and keeps the book encrypted (customs.enc) only when CUSTOMS_WRITE=1 (a morning run).
// The log prints counts, the head nouns matched and the day's hash; no product, link or price.
//   node scripts/radar-v3/customs.mjs <lab|morning> <radar state dir> <out dir>
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { openAny, sealStrong, stateKeys } from "../catalog/radar-state.mjs";
import { CUSTOMS, customsBacktest, customsLines, customsSheet, customsVerdict, gradeCustoms, pruneCustoms, sheetText } from "../../radar-v3/lib/customs.js";

export const CUSTOMS_FILE = "customs.enc";
const readJson = (p, fallback) => { try { return existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : fallback; } catch { return fallback; } };
const pct = (s) => (s.n ? `${s.hits}/${s.n} (${Math.round((100 * s.hits) / s.n)}%)` : "0/0");

function load(stateDir) {
  const { concepts = [] } = readJson("scripts/catalog/radar-concepts.json", {});
  const discovered = readJson(join(stateDir, "discovered.json"), []);
  const kinds = [...concepts, ...(Array.isArray(discovered) ? discovered : [])].filter((c) => c?.id && c?.en).map((c) => ({ id: String(c.id), en: String(c.en) }));
  const readings = readJson(join(stateDir, "readings.json"), {});
  const lines = customsLines({ eu: readJson(join(stateDir, "trade.json"), null), uk: readJson(join(stateDir, "trade-uk.json"), null), us: readJson(join(stateDir, "trade-us.json"), null) });
  return { kinds, readings, lines };
}

function lab(stateDir) {
  const { kinds, readings, lines } = load(stateDir);
  console.log(`customs lab: ${lines.length} doubled customs lines (EU ${lines.filter((l) => l.market === "EU").length}, UK ${lines.filter((l) => l.market === "UK").length}, US ${lines.filter((l) => l.market === "US").length}), ${kinds.length} kinds, ${Object.keys(readings).length} kinds with readings`);
  const r = customsBacktest(kinds, readings, lines);
  console.log(`customs lab: LOOK BACK (the customs lines read today were not known on those mornings; a direction, never a proof)`);
  console.log(`customs lab: kinds matched ${r.matchedKinds} of ${r.kinds}: ${r.pairs.map((p) => `${p.head}[${p.markets.join("+")}]`).join(", ") || "none"}`);
  console.log(`customs lab: ${r.mornings} mornings graded at ${CUSTOMS.h} days, line +${CUSTOMS.line}%: matched kinds ${pct(r.echo)} · other kinds ${pct(r.rest)} · mornings won ${r.wins}, lost ${r.losses}, tied ${r.ties} · sign test p ${r.p === null ? "—" : r.p.toFixed(3)}`);
}

function morning(stateDir, outDir) {
  const write = process.env.CUSTOMS_WRITE === "1";
  const today = new Date().toISOString().slice(0, 10);
  const { kinds, readings, lines } = load(stateDir);
  const keys = stateKeys(process.env);
  const file = join(outDir, CUSTOMS_FILE);
  let book = {};
  if (existsSync(file)) {
    try { book = JSON.parse(openAny(readFileSync(file), keys).files["customs.json"] || "{}"); } catch (e) { console.log(`customs: the earlier file did not open (${String(e.message).slice(0, 60)}); nothing written`); return; }
  }
  book = gradeCustoms(pruneCustoms(book, today), readings, today);
  if (!book[today]) {
    const sheet = customsSheet(today, kinds, lines);
    book[today] = sheet;
    console.log(`customs sealed ${today}: sha256 ${createHash("sha256").update(sheetText(sheet)).digest("hex")} · echo ${sheet.echo.length} kinds, control ${sheet.control.length}`);
  }
  const v = customsVerdict(book);
  console.log(`customs: ${v.graded} mornings graded · echo ${pct(v.echo)} · control ${pct(v.control)} · won ${v.wins}, lost ${v.losses}, tied ${v.ties} · p ${v.p === null ? "—" : v.p.toFixed(3)} · ${v.leads ? "LEADS by the rule" : "no lead by the rule (yet)"}`);
  if (!write) { console.log("customs: not a morning run, nothing kept"); return; }
  const text = JSON.stringify(book);
  const sealed = sealStrong({ "customs.json": text }, keys[0].key);
  if (openAny(sealed, keys).files["customs.json"] !== text) throw new Error("customs file did not survive its own seal");
  writeFileSync(file, sealed);
  console.log(`customs: kept (${Object.keys(book).length} sheets, encrypted)`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [mode = "lab", stateDir = "hunter-in", outDir = "hunter-out"] = process.argv.slice(2);
  try { mode === "morning" ? morning(stateDir, outDir) : lab(stateDir); } catch (e) { console.log(`customs: stopped (${String(e.message).slice(0, 80)})`); }
}
