// 🔦 A probe of the platform's own decision (the owner, 23.12: "think far outside the box"). Orders follow exposure:
// the marketplace decides which listing a search shows first and which listings stand in its hot list, and the
// buyers come after. The simple ranking sees only the orders. This probe learns whether that decision can be read
// at all through the owner's official affiliate account: (1) the hot list (hotproduct.query): how many of the
// radar's measured listings stand in it, and is its order something other than the order count; (2) the default
// search order (product.query with no sort): for a listing's own title words, where it stands, for the simple
// ranking's fastest 20 and for 20 chosen by the day's hash. Read only, nothing kept; counts only, never a name.
//   node scripts/radar-v3/exposure-probe.mjs [radar state dir]
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { aeCall, aeEnv } from "../../api/_utils/aliexpressAffiliate.mjs";
import { richFeatures } from "../../src/lib/growth/radarModels.js";
import { isSeasonal } from "../../src/lib/growth/freshRisers.js";

const readJson = (p, f) => { try { return JSON.parse(readFileSync(p, "utf8")); } catch { return f; } };
const list = (x) => (Array.isArray(x) ? x : x ? [x] : []);
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const median = (xs) => { const s = xs.filter(Number.isFinite).sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; };
const fnv = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h; };
export function spearman(xs, ys) {
  const rank = (v) => { const o = v.map((x, i) => [x, i]).sort((a, b) => a[0] - b[0]); const r = new Array(v.length); o.forEach(([, i], k) => { r[i] = k; }); return r; };
  const n = xs.length; if (n < 3) return null;
  const a = rank(xs), b = rank(ys); let d = 0;
  for (let i = 0; i < n; i++) d += (a[i] - b[i]) ** 2;
  return Math.round((1 - (6 * d) / (n * (n * n - 1))) * 1000) / 1000;
}
export const titleWords = (title = "", n = 4) => String(title).toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w.length >= 3 && !/^\d+$/.test(w) && !/^(new|hot|sale|for|and|the|with|20\d\d)$/.test(w)).slice(0, n).join(" ");

async function main() {
  const env = aeEnv(process.env);
  if (!env.ALIEXPRESS_APP_KEY || !env.ALIEXPRESS_APP_SECRET) { console.log("exposure: the store's keys are missing; nothing asked"); return; }
  const dir = process.argv[2] || "hunter-in";
  const pool = readJson(join(dir, "fresh.json"), {});
  const items = readJson(join(dir, "items.json"), {});
  const today = new Date().toISOString().slice(0, 10);
  const days = [...new Set(Object.values(items).flatMap((s) => (Array.isArray(s) ? s.map((r) => r?.[0]) : [])))].filter(Boolean).sort();
  const day = days[days.length - 1] || today;
  const rows = [];
  for (const [id, e] of Object.entries(pool)) {
    if (!e || isSeasonal(e.title)) continue;
    const f = richFeatures(items[id], day);
    if (!f || f.o < 10 || !Number.isFinite(f.pace)) continue;
    rows.push({ id, o: f.o, pace: f.pace, title: e.title || "" });
  }
  rows.sort((a, b) => b.pace - a.pace || (a.id < b.id ? -1 : 1));
  const measured = new Set(Object.keys(items));
  console.log(`exposure: the pool ${rows.length} listings with a pace on ${day} · every measured listing ${measured.size}`);
  const base = { target_currency: "ILS", target_language: "EN", ship_to_country: "IL", tracking_id: env.ALIEXPRESS_TRACKING_ID };
  const ask = async (method, params) => {
    try {
      const res = await aeCall(method, { ...base, ...params }, { env, now: Date.now() });
      const key = Object.keys(res || {}).find((k) => /_response$/.test(k));
      const r = res?.[key]?.resp_result;
      return Number(r?.resp_code) === 200 ? list(r.result?.products?.product) : null;
    } catch { return null; }
  };
  // 1. The hot list, ten pages.
  const hot = []; let hotRefused = 0;
  for (let p = 1; p <= 10; p++) {
    const got = await ask("aliexpress.affiliate.hotproduct.query", { page_no: p, page_size: 50 });
    if (!got) { hotRefused++; continue; }
    got.forEach((x) => hot.push({ id: String(x.product_id || ""), vol: Number(x.lastest_volume) }));
    await pause(150);
  }
  const hotIds = new Set(hot.map((x) => x.id));
  const top = (n) => rows.slice(0, n).filter((r) => hotIds.has(r.id)).length;
  const usable = hot.filter((x) => Number.isFinite(x.vol));
  console.log(`exposure, the hot list: pages refused ${hotRefused}/10 · listings ${hot.length} (different ${hotIds.size}) · of them the radar measures ${[...hotIds].filter((id) => measured.has(id)).length} · in the pool ${rows.filter((r) => hotIds.has(r.id)).length} · in the simple ranking's top 20 ${top(20)}, top 100 ${top(100)} · the list's order against the order count (Spearman, −1 = sorted by orders) ${spearman(usable.map((_, i) => i), usable.map((x) => x.vol)) ?? "-"}`);
  // 1b. 🌍 The same hot list asked for other destination countries: is it one list for the world, or a list per
  // country? (The share of each country's first 50 that also stands in Israel's first 50, and how many listings
  // stand in one country only.)
  const COUNTRIES = ["US", "GB", "DE", "FR", "ES", "IT", "BR", "MX", "CL", "SA", "AE", "KR", "JP", "AU", "CA", "PL", "NL", "TR", "IN", "ZA", "NG", "UA", "KZ", "TH"];
  const first = new Map();
  const il = await ask("aliexpress.affiliate.hotproduct.query", { page_no: 1, page_size: 50 });
  if (il) first.set("IL", il.map((x) => String(x.product_id)));
  let cRefused = 0;
  for (const c of COUNTRIES) {
    const got = await ask("aliexpress.affiliate.hotproduct.query", { page_no: 1, page_size: 50, ship_to_country: c });
    if (!got) { cRefused++; continue; }
    first.set(c, got.map((x) => String(x.product_id)));
    await pause(150);
  }
  if (first.has("IL")) {
    const base0 = new Set(first.get("IL"));
    const counts = new Map();
    for (const ids of first.values()) for (const id of new Set(ids)) counts.set(id, (counts.get(id) || 0) + 1);
    const shares = [...first.entries()].filter(([c]) => c !== "IL").map(([c, ids]) => `${c} ${ids.length ? Math.round((100 * ids.filter((id) => base0.has(id)).length) / ids.length) : "-"}%`);
    console.log(`exposure, the hot list by destination country: asked ${COUNTRIES.length}, refused ${cRefused}, answered ${first.size - 1} · share of each country's first 50 that Israel's first 50 also holds: ${shares.join(", ")} · different listings over all countries ${counts.size}, standing in one country only ${[...counts.values()].filter((n) => n === 1).length}, in every country ${[...counts.values()].filter((n) => n === first.size).length} · of all of them the radar measures ${[...counts.keys()].filter((id) => measured.has(id)).length}`);
  } else console.log("exposure, the hot list by destination country: Israel's own list was refused; nothing compared");
  // 2. The default search order, for the fastest 20 and 20 by the day's hash.
  const fast = rows.slice(0, 20);
  const others = [...rows.slice(20)].sort((a, b) => fnv(`${day}|${a.id}`) - fnv(`${day}|${b.id}`)).slice(0, 20);
  for (const [name, set] of [["the simple ranking's fastest 20", fast], ["20 by the day's hash", others]]) {
    const pos = []; let asked = 0, refused = 0, empty = 0, found = 0;
    for (const r of set) {
      const words = titleWords(r.title);
      if (!words) continue;
      asked++;
      const got = await ask("aliexpress.affiliate.product.query", { keywords: words, page_no: 1, page_size: 50 });
      if (!got) { refused++; continue; }
      if (!got.length) { empty++; continue; }
      const i = got.findIndex((x) => String(x.product_id) === r.id);
      if (i >= 0) { found++; pos.push(i + 1); }
      await pause(150);
    }
    console.log(`exposure, the default search for a listing's own title words · ${name}: asked ${asked}, refused ${refused}, empty ${empty} · the listing stands in the first 50 for ${found} · its median place ${median(pos) ?? "-"}`);
  }
}
if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.log(`exposure: failed (${String(e?.message || e).slice(0, 80)})`); });
