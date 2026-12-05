// 🕰️ The history test: the hunter's own eye, graded today on what the makers released in the past (5.12).
// The owner, 5.12: "the hunter still has no graded candidate… find the way". A pick is graded only on
// its day, and the first days are 18.12 and 3.1.2027. A maker's shop, though, dates every product it
// ever released (its feed's own `published` day). So the same reading the hunter makes of a new product
// (its picture, its words, the wow gate, the store asked by name and by picture) is made here of
// products the makers released weeks and months ago, and the marketplace's answer TODAY is their grade:
//   • the copy clock — of the designs a maker released N days ago, how many does the marketplace sell
//     today, by the same object's picture, in one store and in three (the hunter's own hit line);
//   • the wow gate — do the pictures it passes get copied more than the ones it leaves;
//   • each door — how much of what it lists as new is already sold on the marketplace that week
//     (a shop that resells the factories' goods, not a place a thing is born).
// The noise floor is measured in the same run: the eye's lines are per pair (of pairs that show different
// things 2.7% reach "the same object"), and a product is held against forty listings and more, so a
// chance match is common. Every product's listings are therefore read a second time against ANOTHER
// product's picture, twice: a product of another door (a control that cannot be a copy: the eye's chance
// across kinds), and the product whose own picture is the most like this one's without being the same
// object (a look-alike of its kind: the hard control, since the eye's mistakes are between things of one
// kind). What the real picture finds above its look-alike is the copies; the controls alone are how often
// the eye says "sold" of a thing nobody sells.
// A LOOK BACK on today's readings, never a sealed result: it cannot say on which day a copy appeared
// (only that it is there at that age), and a shop's "published" day is the shop's own word.
// Beside it, three small readings this file's run answers once:
//   • is a shop's feed newest-first, and does it have a second page (so a large release is not cut at 25);
//   • does Google's own shopping box answer on the public suggestion host (people typing to buy);
//   • how alike are the 51 countries' answers for one name (is "51 countries" one box asked 51 times).
//   node scripts/radar-v3/history-eval.mjs <the radar's state dir> <out dir>
// Out: history.enc, sealed to the viewing key. The log prints counts only, never a product's name.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { EYE, aucOf, cosine, nearness } from "../../radar-v3/lib/eye.js";
import { LAUNCHES, MAKER, SOLD_VERDICTS, makerTitle, parseLaunches, pictureBase, storyRefusal } from "../../radar-v3/lib/hunter.js";
import { titleQueries } from "../../radar-v3/lib/naming.js";
import { WORLD_IDS } from "../../radar-v3/lib/world.js";
import { parseSuggest, robotsAllows } from "../../src/lib/growth/israelGap.js";
import { aeEnv } from "../../api/_utils/aliexpressAffiliate.mjs";
import { loadEye } from "./eye.mjs";
import { askStore, lookPass, readingsOf, unpackVec, vocabOf } from "./look.mjs";
import { loadState, measureName, sealView } from "./run.mjs";
import { boxUrl } from "./world.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const UA = "LikeLink2-radar/1.0 (+https://likelink2.vercel.app/radar)";
const DAY_MS = 86_400_000;
export const BANDS = Object.freeze([[0, 14], [15, 60], [61, 180], [181, 365], [366, 100_000]]);
export const bandOf = (age) => BANDS.findIndex(([a, b]) => age >= a && age <= b);
export const bandName = (k) => (k < 0 ? "?" : BANDS[k][1] >= 100_000 ? `${BANDS[k][0]}+` : `${BANDS[k][0]}-${BANDS[k][1]}`);

/** A feed's entries in the order the shop gives them: are their days newest first? (the share of steps that go back in time or stay) */
export function newestFirst(days = []) {
  const d = days.filter(Boolean);
  if (d.length < 3) return null;
  let ok = 0;
  for (let k = 1; k < d.length; k++) if (d[k] <= d[k - 1]) ok++;
  return Math.round((ok / (d.length - 1)) * 100) / 100;
}

/**
 * The order of asking: every age band and every door get their turn, and inside a band the pictures the
 * wow gate passes and the ones it leaves take turns, so the reading can compare the two.
 * `items`: [{ link, door, band, pass }]. Returns the links in order.
 */
export function askingOrder(items = []) {
  const cell = new Map();
  for (const it of items) { const k = `${it.band}|${it.pass ? 1 : 0}`; if (!cell.has(k)) cell.set(k, new Map()); const byDoor = cell.get(k); if (!byDoor.has(it.door)) byDoor.set(it.door, []); byDoor.get(it.door).push(it); }
  // Inside a cell, the doors take turns too.
  const queues = [...cell.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([, byDoor]) => { const lists = [...byDoor.values()]; const out = []; for (let k = 0; lists.some((l) => l[k]); k++) for (const l of lists) if (l[k]) out.push(l[k]); return out; });
  const out = [];
  for (let k = 0; queues.some((q) => q[k]); k++) for (const q of queues) if (q[k]) out.push(q[k].link);
  return out;
}

/**
 * The tables of the reading, from the rows asked. A row: { door, age, band, pass, margin, verdict,
 * sureL (listings that surely show the product), ctrlL (the same listings held against another
 * product's picture: the eye's chance matches), nearL / ctrlNearL (the looser "may be it" line) }.
 * `real` and `ctrl` are counted the same way, so their difference is what the picture itself found.
 */
export function historyTables(rows = []) {
  const pct = (n, d) => (d ? Math.round((n / d) * 1000) / 10 : null);
  const cell = (list) => {
    const n = list.length;
    const liked = list.filter((r) => Number.isFinite(r.likeL));
    const c = { asked: n, real1: list.filter((r) => r.sureL >= 1).length, ctrl1: list.filter((r) => r.ctrlL >= 1).length, real3: list.filter((r) => r.sureL >= 3).length, ctrl3: list.filter((r) => r.ctrlL >= 3).length, likeOf: liked.length, like1: liked.filter((r) => r.likeL >= 1).length, like3: liked.filter((r) => r.likeL >= 3).length, sold: list.filter((r) => SOLD_VERDICTS.includes(r.verdict)).length, unclear: list.filter((r) => r.verdict === "UNCLEAR").length };
    return { ...c, real1Pct: pct(c.real1, n), ctrl1Pct: pct(c.ctrl1, n), real3Pct: pct(c.real3, n), ctrl3Pct: pct(c.ctrl3, n), like1Pct: pct(c.like1, c.likeOf), like3Pct: pct(c.like3, c.likeOf) };
  };
  const byBand = BANDS.map((_, k) => ({ band: bandName(k), ...cell(rows.filter((r) => r.band === k)) }));
  const byGate = { passed: cell(rows.filter((r) => r.pass)), left: cell(rows.filter((r) => !r.pass)) };
  // Does the gate's margin tell the copied from the rest? Among the products old enough to have been copied (61 days and more).
  const old = rows.filter((r) => r.age > 60 && Number.isFinite(r.margin));
  const auc = aucOf(old.filter((r) => r.sureL >= 3).map((r) => r.margin), old.filter((r) => r.sureL < 3).map((r) => r.margin));
  const doors = [...new Set(rows.map((r) => r.door))].sort();
  const byDoor = doors.map((d) => { const mine = rows.filter((r) => r.door === d); return { door: d, ...cell(mine), young: cell(mine.filter((r) => r.age <= 14)) }; });
  // The eye's own chance of saying "sold" of a thing nobody sells: the control picture against real listings.
  const liked = rows.filter((r) => Number.isFinite(r.likeL));
  const noise = { asked: rows.length, sure1: pct(rows.filter((r) => r.ctrlL >= 1).length, rows.length), sure3: pct(rows.filter((r) => r.ctrlL >= 3).length, rows.length), near3: pct(rows.filter((r) => r.ctrlNearL >= 3).length, rows.length),
    like: { of: liked.length, sure1: pct(liked.filter((r) => r.likeL >= 1).length, liked.length), sure3: pct(liked.filter((r) => r.likeL >= 3).length, liked.length), near3: pct(liked.filter((r) => r.likeNearL >= 3).length, liked.length) } };
  return { asked: rows.length, all: cell(rows), byBand, byGate, auc: { value: auc, of: old.length }, byDoor, noise };
}

async function main() {
  const [dir = "hunter-in", out = "hunter-out"] = process.argv.slice(2);
  const DEADLINE = Date.now() + Number(process.env.EVAL_MINUTES || 44) * 60_000;
  const left = () => DEADLINE - Date.now();
  const today = new Date().toISOString().slice(0, 10);
  const result = { v: 1, kind: "history-eval", at: new Date().toISOString(), log: [], doors: [], rows: [], side: {} };
  const say = (line) => { console.log(line); result.log.push(line); };
  mkdirSync(out, { recursive: true });
  const pem = readFileSync(join(ROOT, "radar-v3", "view-key.pem"), "utf8");
  const keep = () => writeFileSync(join(out, "history.enc"), sealView(result, pem));
  const get = async (url, accept = "application/atom+xml, application/xml, text/xml") => { try { const r = await fetch(url, { headers: { "user-agent": UA, accept }, signal: AbortSignal.timeout(20_000) }); return { status: r.status, text: r.status === 200 ? await r.text() : "" }; } catch { return { status: 0, text: "" }; } };

  // 1. The makers' own feeds: every product with the day its maker released it. Up to four pages a shop.
  const items = {};
  for (const d of LAUNCHES.doors.filter((x) => x.kind === "maker")) {
    const rb = await get(`${d.site}/robots.txt`, "text/plain");
    const rules = rb.status === 200 ? rb.text : "";
    const open = (path) => (rb.status === 200 || rb.status === 404) && !/^\s*<(?:!doctype\s+html|html)[\s>]/i.test(rules) && robotsAllows(rb.status, rules, path);
    const one = { id: d.id, pages: 0, entries: 0, order: null, page2: null, state: "OK" };
    if (!open(d.feed)) { one.state = "CLOSED_BY_ITS_RULES"; result.doors.push(one); continue; }
    let firstLink = null;
    for (let page = 1; page <= 4; page++) {
      const path = page === 1 ? d.feed : `${d.feed}?page=${page}`;
      if (!open(path)) { if (page === 2) one.page2 = "closed by its rules"; break; }
      const r = await get(`${d.site}${path}`);
      if (r.status !== 200) { if (page === 1) one.state = `HTTP_${r.status}`; else if (page === 2) one.page2 = `HTTP_${r.status}`; break; }
      const entries = parseLaunches(r.text, today);
      if (!entries.length) { if (page === 2) one.page2 = "empty"; break; }
      if (page === 1) { firstLink = entries[0].link; one.order = newestFirst(entries.map((e) => e.d)); }
      else if (entries[0].link === firstLink) { if (page === 2) one.page2 = "the first page again"; break; }
      else if (page === 2) one.page2 = "more products";
      one.pages = page;
      for (const e of entries) {
        if (items[e.link]) continue;
        const bare = d.trade ? String(e.title).replace(d.trade, " ").replace(/\s+/g, " ").replace(/^[\s|:–—-]+|[\s|:–—-]+$/g, "").trim() : e.title;
        const t = makerTitle(bare);
        if (!t) continue;
        one.entries++;
        // `seen: today`: the hunter's own passes read a story it has just seen.
        items[e.link] = { t, d: e.d, seen: today, door: d.id, ...(e.img ? { img: e.img } : {}), ...(Number.isFinite(e.p) ? { p: e.p } : {}) };
      }
      await new Promise((r2) => setTimeout(r2, 400));
    }
    result.doors.push(one);
  }
  say(`history: makers' feeds read ${result.doors.filter((x) => x.state === "OK").length} of ${result.doors.length} · products with their release day ${Object.keys(items).length} · ${result.doors.map((x) => `${x.id} ${x.state === "OK" ? `${x.entries} in ${x.pages} page(s), newest first on ${x.order === null ? "-" : Math.round(x.order * 100)}% of the steps, a second page: ${x.page2 || "-"}` : x.state}`).join(" · ")}`);
  keep();

  // 2. The hunter's own gates of words and price, on every product.
  const ageOf = (it) => Math.max(0, Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${it.d}T00:00:00Z`)) / DAY_MS));
  const refused = {};
  const eligible = {};
  for (const [link, it] of Object.entries(items)) {
    const why = !it.img ? "no_picture" : storyRefusal(it.t) || (Number.isFinite(it.p) && it.p > MAKER.maxOriginalIls ? "not_impulse" : null) || (titleQueries(it.t).why === "not_one_product" ? "not_one_product" : null);
    if (why) { refused[why] = (refused[why] || 0) + 1; continue; }
    eligible[link] = it;
  }
  say(`history: refused by the hunter's own gates of words and price: ${Object.entries(refused).map(([k, n]) => `${k} ${n}`).join(" · ") || "-"} · left to read ${Object.keys(eligible).length} · by age (days): ${BANDS.map((_, k) => `${bandName(k)}: ${Object.values(eligible).filter((it) => bandOf(ageOf(it)) === k).length}`).join(" · ")}`);

  // 3. The eye, the wow gate and the store: the hunter's own code.
  const eye = await loadEye({ fetchImpl: fetch, log: say });
  const e0 = aeEnv(process.env);
  if (!eye || !e0.ALIEXPRESS_APP_KEY || !e0.ALIEXPRESS_APP_SECRET) { say(`history: ${!eye ? "the picture model is not on this runner" : "the store's keys are not on this runner"}: nothing is asked`); keep(); return; }
  let door0 = null;
  const suggestOpen = async () => { try { const r = await fetch("https://suggestqueries.google.com/robots.txt", { headers: { "user-agent": UA }, signal: AbortSignal.timeout(12_000) }); return robotsAllows(r.status, r.status === 200 ? await r.text() : "", "/complete/search"); } catch { return false; } };
  const measure = async (name, { suggest = false, pages = 1 } = {}) => { if (suggest && door0 === null) door0 = await suggestOpen(); return measureName(name, { e: e0, suggest: Boolean(suggest && door0), fetchImpl: fetch, pages }); };
  const mine = { launches: { items: eligible, days: [today] }, eye: {} };
  const rules = { ...EYE, perRun: 4000, budgetMs: Math.min(14 * 60_000, Math.max(60_000, left() * 0.33)) };
  const look = await lookPass({ mine, today, eye, log: say, measure, rules });
  if (!look.on || !look.trusted) { say("history: the wow gate is not believed today, so its reading would mean nothing: stopped"); keep(); return; }
  let state = { pool: {} };
  try { state = loadState(dir); } catch { say("history: the radar's state is not here: the picture's kinds are not asked"); }
  const st = mine.eye;
  st.words ||= {};
  const vocab = await vocabOf(st, eye, state.pool);
  const seenPic = Object.entries(eligible).filter(([link]) => st.stories?.[link]?.v && st.stories[link].wow?.state === "SEEN");
  const meta = seenPic.map(([link, it]) => ({ link, door: it.door, age: ageOf(it), band: bandOf(ageOf(it)), margin: st.stories[link].wow.margin, pass: st.stories[link].wow.margin >= look.bar }));
  say(`history: pictures read ${meta.length} · past the wow bar (${look.bar}) ${meta.filter((m) => m.pass).length} · the store's own kinds known to the eye ${vocab.length}`);
  const byLink = new Map(meta.map((m) => [m.link, m]));
  const counter = { read: 0, failed: 0, bytes: new Map() };
  const askRules = { ...EYE, perRun: 100_000 };
  const order = askingOrder(meta);
  // The control picture of a product: another product's, of another door (so it cannot be the same thing).
  const controlOf = (link) => { const me = byLink.get(link); const k = order.indexOf(link); for (let j = 1; j < order.length; j++) { const other = byLink.get(order[(k + j * 7) % order.length]); if (other && other.door !== me.door && other.link !== link) return other.link; } return null; };
  // The look-alike of a product: the other product whose own picture is the most like its picture while
  // still under the "may be the same object" line (so it is another thing of its kind, never the thing itself).
  const vecsOf = new Map(meta.map((x) => [x.link, readingsOf(st.stories[x.link])]));
  const lookalikeOf = (link) => { const me = vecsOf.get(link); let best = null; for (const [other, v] of vecsOf) { if (other === link) continue; const sim = nearness(me, v); if (sim < EYE.near && (!best || sim > best.sim)) best = { link: other, sim }; } return best; };
  const countAt = (story, ids, line) => ids.filter((id) => { const ph = st.photos?.[id]; return ph?.v && nearness(story, readingsOf(ph)) >= line; }).length;
  // A second reading takes the products after the ones a first reading asked about (EVAL_SKIP), in the same order.
  const skip = Math.max(0, Number(process.env.EVAL_SKIP || 0));
  if (skip) say(`history: the first ${skip} products of the order were asked about by an earlier reading and are left out of this one`);
  // The two readings of a pair, apart (whole against whole, centre against centre): the line itself is their best.
  const apart = (link, id) => { const s0 = st.stories[link]; const ph = st.photos?.[id]; if (!s0?.v || !ph?.v) return {}; const r3 = (x) => Math.round(x * 1000) / 1000; return { ww: r3(cosine(unpackVec(s0.v), unpackVec(ph.v))), ...(s0.c && ph.c ? { cc: r3(cosine(unpackVec(s0.c), unpackVec(ph.c))) } : {}) }; };
  for (const link of order.slice(skip)) {
    if (left() < 4 * 60_000) break;
    const m = byLink.get(link);
    const it = eligible[link];
    let r = null;
    try { r = await askStore({ st, eye, vocab, s: st.stories[link], title: it.t, hand: null, product: true, today, measure, counter, rules: askRules, left: () => left() - 3 * 60_000 }); } catch { r = null; }
    if (!r?.auto?.m) continue;
    const p = r.auto.p || {};
    const ids = r.ids || [];
    const mineVecs = readingsOf(st.stories[link]);
    const other = controlOf(link);
    const ctrlVecs = other ? readingsOf(st.stories[other]) : null;
    const like = lookalikeOf(link);
    const likeVecs = like ? vecsOf.get(like.link) : null;
    const base = pictureBase(p);
    result.rows.push({ ...m, title: it.t, link, d: it.d, price: it.p ?? null, name: r.auto.name, named: r.auto.named, queries: r.auto.queries, verdict: r.auto.verdict,
      listingsRead: ids.filter((id) => st.photos?.[id]?.v).length, sureL: countAt(mineVecs, ids, EYE.same), nearL: countAt(mineVecs, ids, EYE.near), ctrlL: ctrlVecs ? countAt(ctrlVecs, ids, EYE.same) : null, ctrlNearL: ctrlVecs ? countAt(ctrlVecs, ids, EYE.near) : null, likeL: likeVecs ? countAt(likeVecs, ids, EYE.same) : null, likeNearL: likeVecs ? countAt(likeVecs, ids, EYE.near) : null, likeSim: like ? Math.round(like.sim * 1000) / 1000 : null,
      sure: { listings: p.listings ?? 0, stores: p.stores ?? 0, orders: p.orders ?? 0, price: p.price ?? null }, byNameAndPicture: { ...(p.named || {}), of: p.namedRead ?? null }, stores: base.stores, orders: base.orders,
      byName: { stores: r.auto.m.stores, orders: r.auto.m.orders, similar: r.auto.m.similar, quiet: r.auto.m.quiet }, kin: p.kin ?? 0, kinOwn: p.kinOwn ?? 0, best: p.best ?? null, thumb: look.thumbs?.get(link) || null, top: (r.top || []).slice(0, 4).map((t) => ({ ...t, ...apart(link, t.id) })) });
    if (result.rows.length % 20 === 0) { keep(); console.log(`history: asked ${result.rows.length} · listing photos read ${counter.read}`); }
  }
  // Only the rows that have a control are tabled (the two sides are counted the same way).
  const tabled = result.rows.filter((x) => Number.isFinite(x.ctrlL));
  const t = historyTables(tabled);
  result.tables = t;
  const side = (c, k) => `${c[`real${k}`]} (${c[`real${k}Pct`] ?? "-"}%) against its look-alike's ${c[`like${k}`]} of ${c.likeOf} (${c[`like${k}Pct`] ?? "-"}%) and another door's ${c[`ctrl${k}`]} (${c[`ctrl${k}Pct`] ?? "-"}%)`;
  say(`history: asked about ${t.asked} products of the makers' past · listing photos read ${counter.read} (failed ${counter.failed})`);
  say(`the eye's own noise, across kinds (a product of another door held against the same listings): it "finds" a listing that surely shows it for ${t.noise.sure1 ?? "-"}% of the products, three and more for ${t.noise.sure3 ?? "-"}%; three and more that "may" show it for ${t.noise.near3 ?? "-"}%`);
  say(`the eye's own noise, inside a kind (the product's nearest look-alike held against the same listings, ${t.noise.like.of} products): one and more for ${t.noise.like.sure1 ?? "-"}%, three and more for ${t.noise.like.sure3 ?? "-"}%; three and more that "may" show it for ${t.noise.like.near3 ?? "-"}%`);
  say(`the copy clock (by the product's age in days; listings on the marketplace today that surely show the same object, the product's own picture against its control): ${t.byBand.map((b) => `${b.band}: asked ${b.asked}, one and more ${side(b, 1)}, three and more ${side(b, 3)}`).join(" · ")}`);
  say(`the wow gate against the copies (three listings and more): pictures it passes: asked ${t.byGate.passed.asked}, ${side(t.byGate.passed, 3)} · pictures it leaves: asked ${t.byGate.left.asked}, ${side(t.byGate.left, 3)} · the margin tells the copied from the rest among products over 60 days old: AUC ${t.auc.value ?? "-"} of ${t.auc.of}`);
  say(`each door, three listings and more (and its products of the last 14 days): ${t.byDoor.map((d) => `${d.door}: ${d.real3}/${d.asked}, control ${d.ctrl3} (young ${d.young.real3}/${d.young.asked}, control ${d.young.ctrl3})`).join(" · ")}`);
  say(`the hunter's own verdicts on these products: the marketplace already sells it ${t.all.sold} of ${t.all.asked} · unclear ${t.all.unclear}`);
  keep();

  // 4. Side readings (asked once): the shopping box, and how alike the countries' answers are.
  const names = ["butter squishy", "fidget trading board", "paper dragon puppet", "nano tape bubble", "desk vacuum", "binder clip", "tea infuser", "zzqx wobble frog"];
  const ask = async (q, o) => { try { const r = await fetch(boxUrl(q, o), { headers: { "user-agent": UA, accept: "*/*" }, signal: AbortSignal.timeout(12_000) }); return r.status === 200 ? parseSuggest(await r.text()) : null; } catch { return null; } };
  if (door0 === null) door0 = await suggestOpen();
  if (door0 && left() > 90_000) {
    const shop = [];
    for (const q of names) {
      const web = await ask(q, { hl: "en", gl: "us" });
      let sh = null;
      try { const r = await fetch(`${boxUrl(q, { hl: "en", gl: "us" })}&ds=sh`, { headers: { "user-agent": UA, accept: "*/*" }, signal: AbortSignal.timeout(12_000) }); sh = r.status === 200 ? parseSuggest(await r.text()) : null; } catch { sh = null; }
      shop.push({ q, web: web?.length ?? null, shopping: sh?.length ?? null, onlyInShopping: sh && web ? sh.filter((x) => !web.includes(x)).length : null, sample: (sh || []).slice(0, 8) });
      await new Promise((r2) => setTimeout(r2, 300));
    }
    result.side.shoppingBox = shop;
    say(`the shopping box (Google's own, the same public host, ds=sh): answered ${shop.filter((x) => x.shopping !== null).length} of ${shop.length} names · completions a name: ${shop.map((x) => x.shopping ?? "-").join("/")} · beside the web box's ${shop.map((x) => x.web ?? "-").join("/")} · completions only the shopping box gave: ${shop.map((x) => x.onlyInShopping ?? "-").join("/")}`);
    // How alike are the countries' answers for one name? (the share of country pairs whose completions are the same list)
    const alike = [];
    for (const q of names.slice(0, 4)) {
      const lists = [];
      for (const gl of WORLD_IDS.slice(0, 16)) { const got = await ask(q, { hl: "en", gl }); if (got) lists.push(got.join("|")); await new Promise((r2) => setTimeout(r2, 250)); }
      const distinct = new Set(lists).size;
      alike.push({ q, answered: lists.length, distinct });
    }
    result.side.countries = alike;
    say(`how alike sixteen countries' answers are for one name (answered/different lists): ${alike.map((x) => `${x.answered}/${x.distinct}`).join(" · ")}`);
  }
  keep();
  console.log("history-eval: kept history.enc (encrypted)");
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
