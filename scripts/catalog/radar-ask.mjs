// A read-only question to the radar's own history (the owner, 9.12, over a viral reel of a blue blush: "did we catch
// it?"). Reads the unpacked encrypted state and prints, for the words asked, only dates, counts and stages: when the
// radar first saw a matching listing, how its orders moved, and whether any sealed call (stage, new product, new kind)
// named it. Never a title, link or item number. Nothing is written.
//   node scripts/catalog/radar-ask.mjs <state-dir> "<words|or words>" ["<narrower words>"]
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const [dir = "lab-state", pat = "blush", narrow = ""] = process.argv.slice(2);
// The words asked are plain words, "|" between alternatives; every other character is taken literally.
const literal = (w) => new RegExp(String(w).split("|").map((x) => x.trim().replace(/[.*+?^${}()[\]\\]/g, "\\$&")).filter(Boolean).join("|") || "(?!)", "i");
const re = literal(pat);
const nre = narrow ? literal(narrow) : null;
const read = (f, d) => { const p = join(dir, f); if (!existsSync(p)) return d; try { return JSON.parse(readFileSync(p, "utf8")); } catch { return d; } };
const text = (x) => JSON.stringify(x || "");

// 1. The watch list's own concepts and their stage calls.
const concepts = JSON.parse(readFileSync("scripts/catalog/radar-concepts.json", "utf8"));
const list = Array.isArray(concepts) ? concepts : concepts.concepts || [];
const ids = list.filter((c) => re.test(`${c.id} ${c.en} ${c.he}`)).map((c) => c.id);
console.log(`watch-list concepts matching: ${ids.length}${ids.length ? ` (${ids.join(", ")})` : ""}`);
const readings = read("readings.json", {});
for (const id of ids) {
  const days = Object.keys(readings).sort().filter((d) => readings[d]?.[id]);
  const first = days[0], last = days.at(-1);
  const r = (d) => readings[d]?.[id] || {};
  console.log(`  ${id}: read ${days.length} days, ${first || "-"} → ${last || "-"}; listings ${r(first).listings ?? r(first).similar ?? "?"} → ${r(last).listings ?? r(last).similar ?? "?"}; top orders ${r(first).orders ?? "?"} → ${r(last).orders ?? "?"}`);
}
const calls = read("calls.json", []);
const stageCalls = (Array.isArray(calls) ? calls : []).filter((c) => ids.includes(c.concept) || re.test(text(c.concept)));
console.log(`sealed stage calls on them: ${stageCalls.length}`);
for (const c of stageCalls) console.log(`  ${c.concept} ${c.stage || ""} called ${c.called || c.d || "?"} → ${c.result || "open"}`);

// 2. New listings the radar's own pool saw (fresh.json): first seen, orders then and now.
const pool = read("fresh.json", {});
const entries = Object.values(pool.pool || pool || {}).filter((e) => e && re.test(String(e.title || "")));
const narrowed = nre ? entries.filter((e) => nre.test(String(e.title || ""))) : entries;
const items = read("items.json", {});
const series = (id) => { const s = items[id]; if (!s) return []; return Array.isArray(s) ? s : Object.entries(s).map(([d, o]) => [d, o]); };
const describe = (label, list) => {
  console.log(`${label}: ${list.length}`);
  const sorted = [...list].sort((a, b) => String(a.first || "").localeCompare(String(b.first || "")));
  for (const e of sorted.slice(0, 15)) {
    const s = series(e.id).filter((x) => Array.isArray(x)).sort((a, b) => String(a[0]).localeCompare(String(b[0])));
    const f = s[0], l = s.at(-1);
    console.log(`  first seen ${e.first || "?"} · orders ${f ? `${f[1]} (${f[0]})` : e.orders ?? "?"} → ${l ? `${l[1]} (${l[0]})` : "?"} · readings ${s.length}`);
  }
};
describe(`new listings in the radar's pool matching /${pat}/`, entries);
if (nre) describe(`  of them also /${narrow}/`, narrowed);

// 3. Sealed calls on new products and new kinds.
const fresh = read("fresh-calls.json", []);
const fid = new Set(entries.map((e) => String(e.id)));
const fc = (Array.isArray(fresh) ? fresh : []).filter((c) => fid.has(String(c.id)) || re.test(text(c.title)));
console.log(`sealed new-product calls matching: ${fc.length}`);
for (const c of fc) console.log(`  called ${c.called || c.d || "?"} base ${c.base ?? c.orders ?? "?"} due ${c.due || "?"} → ${c.result || "open"}${nre && nre.test(text(c.title)) ? " (narrow match)" : ""}`);
const kinds = read("kinds-calls.json", []);
const kc = (Array.isArray(kinds) ? kinds : []).filter((c) => re.test(text(c.label || c.name || c.kind)));
console.log(`sealed new-kind calls matching: ${kc.length}`);
for (const c of kc) console.log(`  called ${c.called || c.d || "?"} due ${c.due || "?"} → ${c.result || "open"}`);
const disc = read("discovered.json", {});
const dk = Object.entries(disc.concepts || disc || {}).filter(([k, v]) => re.test(`${k} ${text(v)}`));
console.log(`trial concepts the radar discovered matching: ${dk.length}${dk.length ? ` (${dk.map(([k, v]) => `${k} since ${v?.since || v?.added || "?"}`).join("; ")})` : ""}`);
