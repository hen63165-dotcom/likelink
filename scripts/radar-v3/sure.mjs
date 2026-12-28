// 🎯 "The radar is sure" on the runner (src/lib/radar/sureVoice.js): reads the frozen radar's own sealed chances and
// readings (read only, no network), keeps its open calls in its own encrypted file, and writes sure-public.json: the
// open calls as counts with their grading days, the graded ones opened, hit or miss alike. The log prints counts only.
//   node scripts/radar-v3/sure.mjs <radar state dir> <out dir>     (SURE_WRITE=1 keeps the encrypted book)
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { openAny, sealStrong, stateKeys } from "../catalog/radar-state.mjs";
import { identityRefusal } from "../../src/lib/growth/storeGate.js";
import { freshPhrase } from "../../src/lib/growth/freshRisers.js";
import { SURE, addSure, gradeSure, sureLookBack, sureOpen, surePublic } from "../../src/lib/radar/sureVoice.js";

const readJson = (p, f) => { try { return JSON.parse(readFileSync(p, "utf8")); } catch { return f; } };
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : null; };

async function main() {
  const [stateDir = "hunter-in", outDir = "hunter-out"] = process.argv.slice(2);
  const write = process.env.SURE_WRITE === "1";
  const keys = stateKeys(process.env);
  const file = join(outDir, "sure.enc");
  let book = {};
  if (existsSync(file)) {
    try { book = JSON.parse(openAny(readFileSync(file), keys).files["sure.json"] || "{}"); } catch (e) { console.log(`sure: the earlier file did not open (${String(e.message).slice(0, 60)}); nothing written`); return; }
  }
  const promise = readJson(join(stateDir, "promise.json"), null);
  const items = readJson(join(stateDir, "items.json"), {});
  if (!promise || !Object.keys(items).length) { console.log("sure: the radar's chances or readings were not found; nothing written"); return; }
  let day = ""; // the radar's newest reading day
  for (const s of Object.values(items)) { const d = Array.isArray(s) && s.length ? s[s.length - 1]?.[0] : ""; if (d > day) day = d; }
  book = gradeSure(addSure(book, promise.open), items, day);
  const pool = readJson(join(stateDir, "fresh.json"), {});
  // A name is shown only when the identity check passes the whole title; else the item number alone.
  const nameOf = (id) => { const t = pool[id]?.title; return t && !identityRefusal(t) ? freshPhrase(t) || null : null; };
  const doc = surePublic(book, day, { nameOf, look: sureLookBack(readJson(join(stateDir, "backtest-public.json"), null)) });
  // Only the validated aggregate counters travel with the existing public report.
  const dir=join(outDir,"agreement");
  if(existsSync(join(dir,"confirmed"))) {
    try {
      const {collect}=await import("./collect-duels.mjs");
      doc.agreement=collect(dir,keys);
    } catch {console.log("::warning::agreement counts unavailable");}
  }
  writeFileSync(join(outDir, "sure-public.json"), `${JSON.stringify(doc)}\n`);
  const open = sureOpen(promise.open);
  const g = (book.calls || []).filter((c) => c.grade);
  console.log(`sure: readings to ${day} · open sure calls (${SURE.from}%+, ${SURE.h} days) ${open.length}, today ${open.filter((c) => c.d === day).length}, median base orders ${median(open.map((c) => c.orders)) ?? "-"} (min ${open.length ? Math.min(...open.map((c) => c.orders)) : "-"}) · in the book ${book.calls.length}, hits ${g.filter((c) => c.grade === "HIT").length}, misses ${g.filter((c) => c.grade === "MISS").length}, unread ${g.filter((c) => c.grade === "UNREAD").length}${doc.look ? ` · look back ${doc.look.hits}/${doc.look.of}, the ranking at the same count ${doc.look.rankHits}/${doc.look.of}` : " · look back: no public cases here"}`);
  if (!write) return;
  const text = JSON.stringify(book);
  const sealed = sealStrong({ "sure.json": text }, keys[0].key);
  if (openAny(sealed, keys).files["sure.json"] !== text) throw new Error("sure file did not survive its own seal");
  writeFileSync(file, sealed);
  console.log(`sure: kept (${book.calls.length} calls, encrypted)`);
}
if (import.meta.url === `file://${process.argv[1]}`) { try { await main(); } catch (e) { console.log(`sure: stopped (${String(e.message).slice(0, 80)})`); } }
