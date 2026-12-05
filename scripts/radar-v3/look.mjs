// 👁️ The eye's pass over the morning (radar-v3/lib/eye.js, naming.js; scripts/radar-v3/eye.mjs).
//   lookPass  — every story's own picture is read once (its readings, and its wow margin), and the wow
//               gate is checked: on the labelled names every run, on real store photos once a week.
//   storyPass — the stories that pass the gates are asked about on the marketplace BY THE HUNTER ITSELF:
//               it names each one (the title's words its picture agrees with, the title's phrase, the
//               picture's kinds), asks the store, reads the photos of what the store answered beside
//               the story's picture, and gives the two-key verdict (hunter.js pictureVerdict).
//   readAgain — an open pick written by the picture's word is measured again the same way, for its grade.
// Kept in the hunter's own encrypted state: vectors and numbers. Small copies of the pictures live
// only inside the encrypted view, for the owner's eyes. The log prints counts only.
import { createHash } from "node:crypto";
import { EYE, WOW_KNOWN, WOW_LABELS, WOW_TEMPLATES, aucOf, nearness, sameObject, wowOf, wowSelfCheck } from "../../radar-v3/lib/eye.js";
import { contentWords, kindVocab, pictureKinds, pictureWords, questionsOf, titleQueries } from "../../radar-v3/lib/naming.js";
import { AHEAD, HUNTER, LAUNCHES, MAKER, doorRecord, impulseRefusal, pictureBase, quietOf, storyRefusal, storyVerdict } from "../../radar-v3/lib/hunter.js";
import { phrasesOf } from "../../src/lib/growth/radarDiscovery.js";
import { keyOf, namesAThing } from "../../src/lib/growth/beforeNoise.js";
import { isStorePhoto, labelVectors, storeThumb } from "./eye.mjs";

const sha = (text) => createHash("sha256").update(text, "utf8").digest("hex");
export const packVec = (v) => { const b = new Int8Array(v.length); for (let i = 0; i < v.length; i++) b[i] = Math.max(-127, Math.min(127, Math.round(v[i] * 127))); return Buffer.from(b.buffer).toString("base64"); };
export const unpackVec = (s) => { const b = Buffer.from(String(s || ""), "base64"); return Array.from(new Int8Array(b.buffer, b.byteOffset, b.length), (x) => x / 127); };
/** A kept picture's readings: the whole picture, its centre, and (a listing) its second photo. */
export const readingsOf = (s) => [s?.v, s?.c, s?.g].filter(Boolean).map(unpackVec);
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
const LABELS_KEY = sha(JSON.stringify([EYE.model, WOW_TEMPLATES, WOW_LABELS.map((l) => [l.kind, l.text])])).slice(0, 16);
const asciiShare = (t) => { const s = String(t || ""); return s.length ? (s.match(/[\x20-\x7e]/g) || []).length / s.length : 0; };
const holds = (name, title) => { const w = String(name || "").toLowerCase().split(/\s+/).filter((x) => x.length >= 3); const t = String(title || "").toLowerCase(); return w.length > 0 && w.every((x) => t.includes(x)); };

/** The labels' vectors, made once and kept while the labels and the model stay as they are. */
async function labelsOf(mine, eye) {
  const kept = mine.eye?.labels;
  if (kept?.key === LABELS_KEY && Array.isArray(kept.vecs) && kept.vecs.length === WOW_LABELS.length) return WOW_LABELS.map((l, k) => ({ ...l, v: unpackVec(kept.vecs[k]) }));
  const made = await labelVectors(eye);
  (mine.eye ||= {}).labels = { key: LABELS_KEY, vecs: made.map((l) => packVec(l.v)) };
  return made;
}

/**
 * The gate checked on real photos (once a week): for each name of the labelled list the store's own
 * best-selling listings are asked once and five of their photos read. The margins of the two sides, how
 * well they separate (AUC) and the bar's two errors are the gate's measured accuracy, printed every run.
 */
async function photoCheck(mine, eye, labels, today, { measure, log, t0 }) {
  const kept = mine.eye?.check;
  const RULE = `${EYE.wowLeak}/${EYE.wowPhotos}`;
  if (kept?.key === LABELS_KEY && kept.rule === RULE && kept.d && daysBetween(kept.d, today) < 7) return kept;
  if (!measure) return kept || null;
  const sides = { hits: [], plain: [] };
  const byName = [];
  let asked = 0;
  let read = 0;
  // The two sides in turn, a name of each, so a reading the clock cuts short is still even.
  const turn = [];
  for (let k = 0; k < Math.max(WOW_KNOWN.hits.length, WOW_KNOWN.plain.length); k++) for (const side of ["hits", "plain"]) if (WOW_KNOWN[side][k]) turn.push([side, WOW_KNOWN[side][k]]);
  {
    for (const [side, name] of turn) {
      if (Date.now() - t0 > EYE.budgetMs * 0.5) break;
      asked++;
      let rows = [];
      try { rows = (await measure(name)).rows || []; } catch { rows = []; }
      const one = { side, name, margins: [] };
      for (const r of rows.filter((x) => isStorePhoto(storeThumb(x.image))).slice(0, EYE.wowPhotos)) {
        try { const { v } = await eye.picture(storeThumb(r.image)); const w = wowOf(v, labels); sides[side].push(w.margin); one.margins.push(w.margin); read++; } catch { /* unread */ }
      }
      byName.push(one);
    }
  }
  if (sides.hits.length < 60 || sides.plain.length < 60) { log(`eye: the gate's check on real photos: too few read (${sides.hits.length} / ${sides.plain.length})`); return kept || null; }
  const q = (xs, f) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(s.length * f))]; };
  // The bar is set by the check itself: the margin that at most `wowLeak` of the plain goods' real photos
  // reach (never under the floor). The gate is then judged by how many of the known hits' photos pass it.
  const bar = Math.max(EYE.wowMargin, Math.round((q(sides.plain, 1 - EYE.wowLeak) + 0.001) * 1000) / 1000);
  const out = { key: LABELS_KEY, rule: RULE, bar, d: today, asked, read, hits: sides.hits.length, plain: sides.plain.length, auc: aucOf(sides.hits, sides.plain), hitsPassed: sides.hits.filter((x) => x >= bar).length, plainLeaked: sides.plain.filter((x) => x >= bar).length, hitsQ: [q(sides.hits, 0.1), q(sides.hits, 0.25), q(sides.hits, 0.5)], plainQ: [q(sides.plain, 0.5), q(sides.plain, 0.75), q(sides.plain, 0.9)], byName };
  (mine.eye ||= {}).check = out;
  return out;
}

/** Every kept story's own picture (newest first): its readings and its wow margin, once. Returns what the view shows. */
export async function lookPass({ mine, today, eye, log = () => {}, measure = null, rules = EYE } = {}) {
  if (!eye) { log("eye: the picture model is not on this runner, so nothing is read by picture today"); return { on: false }; }
  const t0 = Date.now();
  const left = () => rules.budgetMs - (Date.now() - t0);
  const st = (mine.eye ||= {});
  if (st.model !== eye.model) { st.stories = {}; st.photos = {}; st.vocab = {}; st.words = {}; delete st.check; }
  st.model = eye.model;
  st.stories ||= {};
  st.photos ||= {};
  const labels = await labelsOf(mine, eye);

  // 1. The gate on the labelled names (the title's half of the model) and, weekly, on real photos.
  const nameVecs = {};
  const names = [...WOW_KNOWN.hits, ...WOW_KNOWN.plain];
  (await eye.texts(names.map((n) => WOW_TEMPLATES[0].replace("{}", n)))).forEach((v, k) => { nameVecs[names[k]] = v; });
  const selfNames = wowSelfCheck(nameVecs, labels);
  const check = await photoCheck(mine, eye, labels, today, { measure, log, t0 });

  // 2. The stories' own pictures.
  const items = mine.launches?.items || {};
  const stories = Object.entries(items).filter(([, v]) => v?.seen && daysBetween(v.seen, today) <= 14).sort((a, b) => String(b[1].seen).localeCompare(String(a[1].seen)));
  const thumbs = new Map();
  let embedded = 0;
  let failed = 0;
  for (const [link, it] of stories) {
    const had = st.stories[link];
    if (!it.img || (had && had.img === it.img) || embedded + failed >= rules.perRun * 0.4 || left() < rules.budgetMs * 0.3) continue;
    try {
      const { v, vs, bytes } = await eye.picture(it.img);
      st.stories[link] = { img: it.img, d: today, v: packVec(v), ...(vs?.[1] ? { c: packVec(vs[1]) } : {}), wow: wowOf(v, labels) };
      const small = await eye.small(bytes);
      if (small) thumbs.set(link, small);
      embedded++;
    } catch (e) { st.stories[link] = { img: it.img, d: today, v: null, why: String(e?.message || e).slice(0, 40) }; failed++; }
  }
  // A story whose feed carries no picture: its own page is read once for the picture it names as its
  // own, and only when its words pass the gates (no page is read for a story that can never be a find).
  let pages = 0;
  let pageFails = 0;
  if (typeof eye.pageImage === "function") {
    for (const [link, it] of stories) {
      if (it.img || st.stories[link]?.page || pages + pageFails >= rules.pages || left() < rules.budgetMs * 0.25) continue;
      if (daysBetween(it.seen, today) > 3 || storyRefusal(it.t) || titleQueries(it.t).why === "not_one_product") continue;
      try {
        const img = await eye.pageImage(link);
        const { v, vs, bytes } = await eye.picture(img);
        st.stories[link] = { img, page: true, d: today, v: packVec(v), ...(vs?.[1] ? { c: packVec(vs[1]) } : {}), wow: wowOf(v, labels) };
        const small = await eye.small(bytes);
        if (small) thumbs.set(link, small);
        pages++;
      } catch (e) { st.stories[link] = { img: null, page: true, d: today, v: null, why: String(e?.message || e).slice(0, 40) }; pageFails++; }
    }
  }
  // A story still without a picture is read by its title when the title is English (the model's
  // language): shown, and never a pick (a pick needs the picture).
  const untitled = stories.filter(([link, it]) => !it.img && !st.stories[link]?.v && !st.stories[link]?.wow && asciiShare(it.t) > 0.9).slice(0, 200);
  if (untitled.length) {
    const vecs = await eye.texts(untitled.map(([, it]) => WOW_TEMPLATES[0].replace("{}", String(it.t).slice(0, 120))));
    untitled.forEach(([link], k) => { st.stories[link] = { ...(st.stories[link] || {}), img: null, d: today, v: null, byTitle: true, wow: wowOf(vecs[k], labels) }; });
  }
  for (const link of Object.keys(st.stories)) if (!items[link]) delete st.stories[link];
  // Why a story's picture was not read, by door (a host that closes its pictures to readers stays closed).
  const fails = {};
  for (const [link, it] of stories) { const s = st.stories[link]; if (s && (s.img || s.page) && !s.v && s.why) (fails[it.door] ||= {})[s.why] = (fails[it.door][s.why] || 0) + 1; }
  const whys = {};
  for (const per of Object.values(fails)) for (const [w, n] of Object.entries(per)) whys[w] = (whys[w] || 0) + n;

  // The gate is believed today only when it told known hits from plain goods: on the labelled names
  // (the title's half of the model) and on real photos (the two groups separate, by AUC).
  const trusted = Boolean(selfNames.trusted && check && check.auc >= rules.wowAuc);
  const bar = check?.bar ?? rules.wowMargin;
  const passes = (w) => w?.state === "SEEN" && w.margin >= bar;
  const seen = Object.values(st.stories).filter((s) => s.wow?.state === "SEEN");
  const byPicture = seen.filter((s) => !s.byTitle);
  const tally = { stories: stories.length, withPicture: stories.filter(([, v]) => v.img).length, embedded, failed, pages, pageFails, read: byPicture.length, byTitle: seen.length - byPicture.length, wowPass: byPicture.filter((s) => passes(s.wow)).length };
  log(`eye (${eye.model}): stories kept 14 days ${tally.stories} · with a picture in the feed ${tally.withPicture} · read now ${embedded} (failed ${failed}) · pictures named by the stories' own pages, read now ${pages} (failed ${pageFails}) · read so far ${tally.read} by picture, ${tally.byTitle} by title · pictures past the wow bar ${tally.wowPass}`);
  if (Object.keys(whys).length) log(`eye: stories' pictures not read, by reason: ${Object.entries(whys).map(([w, n]) => `${w} ${n}`).join(" · ")}`);
  log(`eye: the gate on the labelled names: AUC ${selfNames.auc ?? "-"} · hits past the line ${selfNames.hitsPassed ?? "-"}/${selfNames.hits} · plain past it ${selfNames.plainLeaked ?? "-"}/${selfNames.plain}`);
  if (check) log(`eye: the gate on real photos (${check.d}): ${check.hits} photos of known hits, ${check.plain} of plain goods · AUC ${check.auc} · the bar this week ${check.bar} (the margin ${Math.round((1 - EYE.wowLeak) * 100)}% of the plain goods stay under) · hits passed ${check.hitsPassed} · plain leaked ${check.plainLeaked} · hits' margins at 10/25/50%: ${check.hitsQ.join("/")} · plain's at 50/75/90%: ${check.plainQ.join("/")} · ${trusted ? "believed" : "not believed today: the hunter asks about nothing by itself"}`);
  else log("eye: the gate was not checked on real photos, so it is not believed today: the hunter asks about nothing by itself");
  const show = stories.filter(([link]) => st.stories[link]?.wow?.state === "SEEN").map(([link, it]) => ({ link, door: it.door, title: it.t, seen: it.seen, byTitle: Boolean(st.stories[link].byTitle), wow: { ...st.stories[link].wow, pass: passes(st.stories[link].wow) }, refusal: storyRefusal(it.t), thumb: thumbs.get(link) || null }));
  return { on: true, model: eye.model, tally, selfNames, check, trusted, bar, fails, stories: show, labels, thumbs, t0 };
}

/** One listing's photo readings (kept between runs by the listing's id): the first photo whole and by its centre. */
async function photoOf(st, eye, row, today, counter) {
  const kept = st.photos[row.id];
  if (kept?.v) { kept.d = today; return kept; }
  const url = storeThumb(row.image);
  if (!isStorePhoto(url)) return null;
  try {
    const { v, vs, bytes } = await eye.picture(url);
    st.photos[row.id] = { d: today, v: packVec(v), ...(vs?.[1] ? { c: packVec(vs[1]) } : {}) };
    counter.read++;
    counter.bytes?.set(row.id, bytes);
    return st.photos[row.id];
  } catch { counter.failed++; return null; }
}

/**
 * One story against the store: its questions are asked, the photos of what the store answered are read
 * beside its picture (a listing in the unsure middle also by its second photo), and the eye's reading
 * comes back with the by-name readings of the story's own name.
 */
async function readStory({ st, eye, sv, q, today, measure, counter, rules, left }) {
  const first = await measure(q.queries[0], { suggest: true, pages: 1 });
  const shape = (got, pages) => ({ d: today, name: q.queries[0], similar: Number.isFinite(got.similar) ? got.similar : null, ...(got.rep || { listings: null, stores: null, orders: null, price: null }), quiet: quietOf(got.check), reason: got.check?.reason || null, pages });
  const m = shape(first, 1);
  let a = { ...m };
  let rowsOfName = first.rows || [];
  // The whole answer for the name, when its first page shows under three stores and the store matched more.
  if (Number.isFinite(m.similar) && Number.isFinite(m.stores) && m.stores < HUNTER.band.min && m.similar > AHEAD.pageSize && m.similar <= AHEAD.pages * AHEAD.pageSize && m.quiet === "QUIET") {
    const all = await measure(q.queries[0], { suggest: false, pages: AHEAD.pages });
    if (all.rep && Number.isFinite(all.similar)) { a = { ...m, similar: all.similar, ...all.rep, pages: all.pages }; rowsOfName = all.rows || rowsOfName; }
  }
  const byId = new Map();
  for (const r of rowsOfName.slice(0, a.pages > 1 ? 150 : rules.perName)) byId.set(r.id, { ...r, named: holds(q.queries[0], r.title), own: true });
  let asked = 1;
  for (const extra of q.queries.slice(1)) {
    if (left() < 30_000) break;
    let got = null;
    try { got = await measure(extra, { suggest: false, pages: 1 }); } catch { got = null; }
    asked++;
    for (const r of (got?.rows || []).slice(0, rules.perKind)) if (!byId.has(r.id)) byId.set(r.id, { ...r, named: holds(q.queries[0], r.title) });
  }
  const rows = [...byId.values()].sort((x, y) => (Number(y.orders) || 0) - (Number(x.orders) || 0));
  const withVec = [];
  for (const r of rows) {
    if (counter.read + counter.failed >= rules.perRun || left() < 15_000) { withVec.push({ ...r, vs: st.photos[r.id]?.v ? readingsOf(st.photos[r.id]) : null }); continue; }
    const ph = await photoOf(st, eye, r, today, counter);
    withVec.push({ ...r, vs: ph ? readingsOf(ph) : null });
  }
  // The unsure middle: a listing whose first photo reads between "of its kind" and "the same" has its
  // second photo read too (a gallery photo often carries no caption and shows another angle).
  let p = sameObject(sv, withVec, { rules });
  let seconds = 0;
  for (const r of withVec) {
    if (!r.vs || !r.image2 || st.photos[r.id]?.g || seconds >= 16 || left() < 15_000 || counter.read + counter.failed >= rules.perRun) continue;
    const sim = nearness(sv, r.vs);
    if (sim < rules.second || sim >= rules.same) continue;
    const url = storeThumb(r.image2);
    if (!isStorePhoto(url)) continue;
    try { const { v } = await eye.picture(url); st.photos[r.id].g = packVec(v); r.vs = readingsOf(st.photos[r.id]); counter.read++; seconds++; } catch { counter.failed++; }
  }
  if (seconds) p = sameObject(sv, withVec, { rules });
  return { m, a, p: { d: today, state: p.state, asked, read: p.read, unread: p.unread, listings: p.listings, stores: p.stores, orders: p.orders, price: p.price, maybeListings: p.maybeListings, maybeStores: p.maybeStores, maybeOrders: p.maybeOrders, named: p.named, kin: p.kin, kinOwn: p.kinOwn, ownRead: p.ownRead, best: p.best }, top: p.top, rows: withVec };
}

/** The store's own product phrases as vectors (made once a phrase; the newest list each run). */
export async function vocabOf(st, eye, pool) {
  const phrases = kindVocab(Object.values(pool || {}).map((e) => e?.title).filter(Boolean), { phrasesOf, namesAThing, keyOf });
  const kept = (st.vocab ||= {});
  const todo = phrases.filter((p) => !kept[p]);
  if (todo.length) (await eye.texts(todo.map((p) => WOW_TEMPLATES[0].replace("{}", p)))).forEach((v, k) => { kept[todo[k]] = packVec(v); });
  for (const p of Object.keys(kept)) if (!phrases.includes(p)) delete kept[p];
  return phrases.map((p) => ({ phrase: p, v: unpackVec(kept[p]) }));
}

// 🐣 The doors whose titles are a maker's own product names (asked whole, first).
const MAKER_DOORS = new Set(LAUNCHES.doors.filter((d) => d.kind === "maker").map((d) => d.id));

/**
 * One thing asked about on the marketplace: its questions (the name a person wrote, the title's words
 * its picture agrees with, the title's phrase, the picture's kinds), the store's answers, the photos,
 * the two-key verdict. `s`: the thing's kept picture readings. Returns { auto, top } or null.
 */
export async function askStore({ st, eye, vocab, s, title, english = null, hand, product = false, today, measure, counter, rules, left }) {
  const sv = readingsOf(s);
  // The title's words the picture agrees with (an English title, or its translation), and the picture's kinds.
  const text = asciiShare(title) > 0.9 ? title : english || "";
  let chosen = [];
  if (text) {
    const words = contentWords(text);
    const todo = words.filter((w) => !st.words[w]);
    if (todo.length) (await eye.texts(todo.map((w) => `a photo of a ${w}`))).forEach((v, k) => { st.words[todo[k]] = packVec(v); });
    chosen = pictureWords(text, Object.fromEntries(words.map((w) => [w, unpackVec(st.words[w])])), sv[0]);
  }
  const kinds = pictureKinds(sv[0], vocab);
  // A translated title gives its words (the picture chooses them), never its grammar: a machine's sentence is not cut by its verb.
  // (From 5.12 a title in another language comes with a NAME from the open naming model: it is asked first, as it is.)
  const q = questionsOf({ title: text === title ? title : "", hand, model: text !== title ? english : null, product: Boolean(product && text === title), words: chosen, kinds });
  if (!q.queries.length) return null;
  const got = await readStory({ st, eye, sv, q, today, measure, counter, rules, left });
  // The verdict of a story the hunter asked about itself (hunter.js storyVerdict): "not sold yet" stands
  // only on a product's own name and a store that understood the question.
  const verdict = storyVerdict(got.m, got.a, got.p, { named: q.named, hand: Boolean(hand), translated: text !== title });
  const auto = { d: today, hand: hand || null, name: q.name, named: q.named, queries: q.queries, ...(english ? { english } : {}), m: got.m, a: got.a, p: got.p, verdict };
  // For the owner's eyes (the encrypted view only): the nearest photos, small.
  const top = [];
  for (const t of got.top || []) {
    const x = got.rows.find((y) => y.id === t.id);
    let small = counter.bytes.has(t.id) ? await eye.small(counter.bytes.get(t.id)) : null;
    if (!small && x && left() > 10_000) { try { small = await eye.small((await eye.picture(storeThumb(x.image))).bytes); } catch { small = null; } }
    top.push({ id: t.id, sim: t.sim, named: t.named, title: x?.title || "", orders: x?.orders ?? null, price: x?.price ?? null, shop: x?.shop || "", thumb: small });
  }
  counter.bytes.clear();
  // `ids`: the listings the store answered (for a reading that holds another picture against the same listings).
  return { auto, top, ids: (got.rows || []).map((r) => r.id) };
}

/**
 * The stories the hunter asks about by itself today. `names`: the names a person wrote by hand (they
 * stay the first question of their stories). `translate`: a title in another language → its product's
 * English store words (the open naming model, when it is on the runner). Returns the rows the picks are made from.
 */
export async function storyPass({ mine, state = {}, names = {}, today, eye, look, measure, translate = null, log = () => {}, rules = EYE } = {}) {
  if (!eye || !look?.on || !measure) return { on: false, rows: [], tally: {}, view: [] };
  const t0 = Date.now();
  const left = () => (rules.storyBudgetMs || rules.budgetMs) - (Date.now() - t0);
  const st = mine.eye;
  const items = mine.launches?.items || {};
  const vocab = await vocabOf(st, eye, state.pool);
  st.words ||= {};
  const tally = { stories: 0, refused: {}, noPicture: 0, notOneProduct: 0, underTheBar: 0, gateNotTrusted: 0, handNotImpulse: 0, noQuestion: 0, waiting: 0, asked: 0, translated: 0, verdicts: {}, photos: 0, photoFails: 0, vocab: vocab.length };
  const list = [];
  for (const [link, it] of Object.entries(items)) {
    const hand = typeof names[link] === "string" && names[link].trim() ? names[link].trim() : null;
    const age = it?.seen ? daysBetween(it.seen, today) : 999;
    if (!hand && age > 3) continue;
    tally.stories++;
    const s = st.stories?.[link];
    if (!s?.v) { tally.noPicture++; continue; }
    if (!hand) {
      // 🐣 A maker's original far over the impulse line is not the kind of thing whose copy is an impulse buy.
      const why = storyRefusal(it.t) || (Number.isFinite(it.p) && it.p > MAKER.maxOriginalIls ? "not_impulse" : null);
      if (why) { tally.refused[why] = (tally.refused[why] || 0) + 1; continue; }
      if (titleQueries(it.t).why === "not_one_product") { tally.notOneProduct++; continue; }
      if (!look.trusted) { tally.gateNotTrusted++; continue; }
      if (!(s.wow?.state === "SEEN" && s.wow.margin >= look.bar)) { tally.underTheBar++; continue; }
    } else if (impulseRefusal({ name: hand, price: 1 })) { tally.handNotImpulse++; continue; } // can never be a pick: not asked again
    // Measured again after a week, when its name changed, or when the last reading ran out of time.
    const had = it.auto;
    const kept = Boolean(had && had.d && daysBetween(had.d, today) < 7 && (had.hand || null) === hand && had.verdict !== "UNREAD");
    list.push({ link, it, s, hand, kept });
  }
  // The order of asking: a few of the stories a person named, then the hunter's own by their wow margin, then the rest.
  const todo = list.filter((x) => !x.kept);
  const byMargin = (x, y) => (y.s.wow?.margin ?? -1) - (x.s.wow?.margin ?? -1);
  const handed = todo.filter((x) => x.hand).sort((x, y) => String(y.it.seen).localeCompare(String(x.it.seen)));
  // A door most of whose new products the marketplace already sells (its own record, `doorRecord`) is a
  // shop that resells: its stories are asked after every other door's, by their margin, never dropped.
  const record = doorRecord(mine.launches);
  const resold = (x) => (record[x.it.door]?.resold ? 1 : 0);
  tally.resoldDoors = Object.entries(record).filter(([, r]) => r.resold).map(([id, r]) => `${id} ${r.sold}/${r.asked}`);
  const fresh = [...handed.slice(0, 4), ...todo.filter((x) => !x.hand).sort((x, y) => resold(x) - resold(y) || byMargin(x, y)), ...handed.slice(4)];
  const counter = { read: 0, failed: 0, bytes: new Map() };
  const view = [];
  for (const x of fresh) {
    if (tally.asked >= rules.stories || left() < 60_000) { tally.waiting++; continue; }
    // A title in another language is read in English first (the picture then chooses its words).
    let english = null;
    if (asciiShare(x.it.t) <= 0.9 && translate) {
      try { english = String((await translate(x.it.t)) || "").trim() || null; } catch { english = null; }
      if (english) {
        tally.translated++;
        // The gates of words, once more on the English: a famous name or a holiday the other language hid.
        const why = x.hand ? null : storyRefusal(english);
        if (why) { tally.refused[why] = (tally.refused[why] || 0) + 1; x.it.auto = { d: today, hand: null, english, verdict: "REFUSED", why }; continue; }
      }
    }
    const r = await askStore({ st, eye, vocab, s: x.s, title: x.it.t, english, hand: x.hand, product: MAKER_DOORS.has(x.it.door), today, measure, counter, rules, left });
    if (!r) { tally.noQuestion++; continue; }
    x.it.auto = r.auto;
    tally.asked++;
    tally.verdicts[r.auto.verdict] = (tally.verdicts[r.auto.verdict] || 0) + 1;
    let own = look.thumbs?.get(x.link) || null;
    if (!own && x.s.img && left() > 10_000) { try { own = await eye.small((await eye.picture(x.s.img)).bytes); } catch { own = null; } }
    view.push({ link: x.link, door: x.it.door, title: x.it.t, wow: x.s.wow, ...r.auto, thumb: own, top: r.top });
  }
  const keep = Object.entries(st.photos).sort((x, y) => String(y[1].d).localeCompare(String(x[1].d))).slice(0, rules.keep);
  st.photos = Object.fromEntries(keep);
  tally.photos = counter.read;
  tally.photoFails = counter.failed;
  const rows = list.filter((x) => x.it.auto && x.it.auto.m).map((x) => ({ link: x.link, door: x.it.door, title: x.it.t, seen: x.it.seen, s: { v: x.s.v, ...(x.s.c ? { c: x.s.c } : {}) }, ...x.it.auto }));
  log(`stories asked about by the hunter itself: seen in three days or named by hand ${tally.stories} · no picture read ${tally.noPicture} · refused by their words: ${Object.entries(tally.refused).map(([k, n]) => `${k} ${n}`).join(" · ") || "-"} · not one product ${tally.notOneProduct} · under the wow bar ${tally.underTheBar}${tally.gateNotTrusted ? ` · the gate is not believed today ${tally.gateNotTrusted}` : ""} · no question could be made ${tally.noQuestion} · asked now ${tally.asked} (named first by the hunter's naming model ${tally.translated}) · waiting for tomorrow ${tally.waiting}${tally.resoldDoors.length ? ` · doors asked last (the marketplace already sold most of what they listed): ${tally.resoldDoors.join(", ")}` : ""}`);
  log(`stories by name and picture: ${Object.entries(tally.verdicts).map(([k, n]) => `${k} ${n}`).join(" · ") || "-"} · listing photos read ${counter.read} (failed ${counter.failed}) · the store's own kinds known to the eye ${vocab.length}`);
  return { on: true, rows, tally, view };
}

/**
 * The day's control objects, measured the same way as a story: an object of the radar's own pool, its
 * own best seller's photo standing where a story's picture stands, its own name the question.
 * `objects`: [{ name, image }]. Returns the ones the two keys find inside the band (verdict EARLY).
 */
export async function controlPass({ mine, state = {}, objects = [], want = 0, today, eye, measure, log = () => {}, rules = EYE } = {}) {
  if (!eye || !measure || !want) return [];
  const t0 = Date.now();
  const left = () => 180_000 - (Date.now() - t0);
  const st = (mine.eye ||= {});
  st.photos ||= {};
  st.words ||= {};
  const vocab = await vocabOf(st, eye, state.pool);
  const counter = { read: 0, failed: 0, bytes: new Map() };
  const out = [];
  let tried = 0;
  for (const o of objects) {
    if (out.length >= want || tried >= 8 || left() < 30_000) break;
    const url = storeThumb(o.image);
    if (!isStorePhoto(url)) continue;
    tried++;
    let s = null;
    try { const { v, vs } = await eye.picture(url); s = { v: packVec(v), ...(vs?.[1] ? { c: packVec(vs[1]) } : {}) }; } catch { continue; }
    const r = await askStore({ st, eye, vocab, s, title: o.name, hand: o.name, today, measure, counter, rules, left });
    if (r?.auto?.verdict === "EARLY") out.push({ name: o.name, s, ...r.auto });
  }
  log(`controls for the story picks, measured by name and picture: asked ${tried} · kept ${out.length}`);
  return out;
}

/**
 * Things that come with a name and no picture of their own (a spark from the search box): each is asked
 * about by its name, and the picture's key is the stores' own agreement: the best seller whose title
 * holds the name stands where a story's picture stands, and the other listings' photos are read beside
 * it. `things`: [{ key, name }]. Returns each with its verdict; a name no listing holds is shown as that
 * and can never be a pick (there is no picture to hold anything against).
 */
export async function namePass({ mine, state = {}, things = [], today, eye, measure, rules = EYE, budgetMs = 180_000 } = {}) {
  if (!eye || !measure || !things.length) return [];
  const t0 = Date.now();
  const left = () => budgetMs - (Date.now() - t0);
  const st = (mine.eye ||= {});
  st.photos ||= {};
  st.words ||= {};
  const vocab = await vocabOf(st, eye, state.pool);
  const counter = { read: 0, failed: 0, bytes: new Map() };
  const out = [];
  for (const t of things) {
    if (left() < 30_000) { out.push({ ...t, verdict: "UNREAD" }); continue; }
    let first = null;
    try { first = await measure(t.name, { suggest: false, pages: 1 }); } catch { first = null; }
    const top = (first?.rows || []).find((r) => holds(t.name, r.title) && isStorePhoto(storeThumb(r.image)));
    if (!top) { out.push({ ...t, verdict: first ? "NO_LISTING_HOLDS_THE_NAME" : "UNREAD", similar: Number.isFinite(first?.similar) ? first.similar : null }); continue; }
    let s = null;
    try { const { v, vs } = await eye.picture(storeThumb(top.image)); s = { v: packVec(v), ...(vs?.[1] ? { c: packVec(vs[1]) } : {}) }; } catch { out.push({ ...t, verdict: "UNREAD" }); continue; }
    const r = await askStore({ st, eye, vocab, s, title: t.name, hand: t.name, today, measure, counter, rules, left });
    out.push(r ? { ...t, s, ...r.auto } : { ...t, verdict: "UNCLEAR" });
  }
  return out;
}

/** An open pick written by the picture's word, measured again the same way (for its grade). */
export async function readAgain({ pick, mine, eye, measure, today, rules = EYE } = {}) {
  if (!eye || !measure || !pick?.v || !Array.isArray(pick.queries) || !pick.queries.length) return null;
  const counter = { read: 0, failed: 0, bytes: new Map() };
  const st = (mine.eye ||= {});
  st.photos ||= {};
  const t0 = Date.now();
  try {
    const got = await readStory({ st, eye, sv: readingsOf(pick.v), q: { queries: pick.queries }, today, measure, counter, rules, left: () => 120_000 - (Date.now() - t0) });
    if (got.p.state !== "READ" && !(got.a.similar === 0)) return null;
    const base = pictureBase(got.p);
    return { stores: base.stores, listings: base.listings, orders: base.orders, price: base.price, similar: got.a.similar, check: { unknown: got.m.quiet === "QUIET", reason: got.m.reason || (got.m.quiet === "QUIET" ? "OK" : "NOT_CHECKED") }, quiet: got.m.quiet };
  } catch { return null; }
}
