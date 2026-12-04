// 👁️ The eye's pass over the morning (radar-v3/lib/eye.js, scripts/radar-v3/eye.mjs): every story's own
// picture is read once (a vector, and its wow share), and for every named story measured today the
// photos of the listings the store answered are read beside it: which of them show the same object.
// Kept in the hunter's own encrypted state: vectors and numbers. Small copies of the pictures live
// only inside the encrypted view, for the owner's eyes. The log prints counts only.
import { createHash } from "node:crypto";
import { EYE, WOW_KNOWN, WOW_LABELS, WOW_TEMPLATES, aucOf, sameObject, wowOf, wowSelfCheck } from "../../radar-v3/lib/eye.js";
import { isStorePhoto, labelVectors, storeThumb } from "./eye.mjs";

const sha = (text) => createHash("sha256").update(text, "utf8").digest("hex");
export const packVec = (v) => { const b = new Int8Array(v.length); for (let i = 0; i < v.length; i++) b[i] = Math.max(-127, Math.min(127, Math.round(v[i] * 127))); return Buffer.from(b.buffer).toString("base64"); };
export const unpackVec = (s) => { const b = Buffer.from(String(s || ""), "base64"); return Array.from(new Int8Array(b.buffer, b.byteOffset, b.length), (x) => x / 127); };
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
const LABELS_KEY = sha(JSON.stringify([EYE.model, WOW_TEMPLATES, WOW_LABELS.map((l) => [l.kind, l.text])])).slice(0, 16);
const asciiShare = (t) => { const s = String(t || ""); return s.length ? (s.match(/[\x20-\x7e]/g) || []).length / s.length : 0; };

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
 * best-selling listings are asked once and five of their photos read. The shares of the two sides, how
 * well they separate (AUC) and the bar's two errors are the gate's measured accuracy, printed every run.
 */
async function photoCheck(mine, eye, labels, today, { measure, log, t0 }) {
  const kept = mine.eye?.check;
  if (kept?.key === LABELS_KEY && kept.d && daysBetween(kept.d, today) < 7) return kept;
  if (!measure) return kept || null;
  const sides = { hits: [], plain: [] };
  const byName = [];
  let asked = 0;
  let read = 0;
  for (const side of ["hits", "plain"]) {
    for (const name of WOW_KNOWN[side]) {
      if (Date.now() - t0 > EYE.budgetMs * 0.45) break;
      asked++;
      let rows = [];
      try { rows = (await measure(name)).rows || []; } catch { rows = []; }
      const mine = { side, name, shares: [], margins: [] };
      for (const r of rows.filter((x) => isStorePhoto(storeThumb(x.image))).slice(0, 5)) {
        try { const { v } = await eye.picture(storeThumb(r.image)); const w = wowOf(v, labels); sides[side].push(w.share); mine.shares.push(w.share); mine.margins.push(w.margin); read++; } catch { /* unread */ }
      }
      byName.push(mine);
    }
  }
  if (sides.hits.length < 30 || sides.plain.length < 30) { log(`eye: the gate's check on real photos: too few read (${sides.hits.length} / ${sides.plain.length})`); return kept || null; }
  const q = (xs, f) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(s.length * f))]; };
  const out = { key: LABELS_KEY, d: today, asked, read, hits: sides.hits.length, plain: sides.plain.length, auc: aucOf(sides.hits, sides.plain), hitsPassed: sides.hits.filter((x) => x >= EYE.wow).length, plainLeaked: sides.plain.filter((x) => x >= EYE.wow).length, hitsQ: [q(sides.hits, 0.1), q(sides.hits, 0.25), q(sides.hits, 0.5)], plainQ: [q(sides.plain, 0.5), q(sides.plain, 0.75), q(sides.plain, 0.9)], byName };
  (mine.eye ||= {}).check = out;
  return out;
}

/**
 * The pass. `lc.rows` are the named stories (run.mjs launchChecks), `lc.listed` the listings the store
 * answered today for each. Returns what the view shows and the lines the log may print.
 */
export async function lookPass({ mine, lc, today, eye, log = () => {}, measure = null, rules = EYE } = {}) {
  if (!eye) { log("eye: the picture model is not on this runner, so nothing is read by picture today"); return { on: false }; }
  const t0 = Date.now();
  const left = () => rules.budgetMs - (Date.now() - t0);
  const st = (mine.eye ||= {});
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

  // 2. Every kept story's own picture, newest first: a vector and its wow share, once.
  const items = mine.launches?.items || {};
  const stories = Object.entries(items).filter(([, v]) => v?.seen && daysBetween(v.seen, today) <= 14).sort((a, b) => String(b[1].seen).localeCompare(String(a[1].seen)));
  const thumbs = new Map();
  let embedded = 0;
  let failed = 0;
  let asked = 0;
  for (const [link, it] of stories) {
    const had = st.stories[link];
    if (!it.img || (had && had.img === it.img) || embedded + failed >= rules.perRun * 0.5 || left() < rules.budgetMs * 0.35) continue;
    asked++;
    try {
      const { v, bytes } = await eye.picture(it.img);
      st.stories[link] = { img: it.img, d: today, v: packVec(v), wow: wowOf(v, labels) };
      const small = await eye.small(bytes);
      if (small) thumbs.set(link, small);
      embedded++;
    } catch (e) { st.stories[link] = { img: it.img, d: today, v: null, why: String(e?.message || e).slice(0, 40) }; failed++; }
  }
  // Why a story's picture was not read, by door (a host that closes its pictures to readers stays closed).
  const fails = {};
  for (const [link, it] of stories) { const s = st.stories[link]; if (s && s.img && !s.v && s.why) { (fails[it.door] ||= {})[s.why] = (fails[it.door][s.why] || 0) + 1; } }
  // A story with no picture in its feed is read by its title when the title is English (the model's language).
  const untitled = stories.filter(([link, it]) => !it.img && !st.stories[link] && asciiShare(it.t) > 0.9).slice(0, 200);
  if (untitled.length) {
    const vecs = await eye.texts(untitled.map(([, it]) => WOW_TEMPLATES[0].replace("{}", String(it.t).slice(0, 120))));
    untitled.forEach(([link], k) => { st.stories[link] = { img: null, d: today, v: null, byTitle: true, wow: wowOf(vecs[k], labels) }; });
  }
  for (const link of Object.keys(st.stories)) if (!items[link]) delete st.stories[link];

  // 3. The named stories measured today: the photos of the listings the store answered, beside the story's picture.
  const pairs = [];
  let photos = 0;
  let photoFails = 0;
  for (const r of lc?.rows || []) {
    const rows = lc.listed?.get(r.link);
    const it = items[r.link];
    const story = st.stories[r.link];
    if (!rows || !it) continue;
    if (!story?.v) { it.p = { d: today, name: r.name, state: "NO_PICTURE" }; continue; }
    const sv = unpackVec(story.v);
    const whole = Number.isFinite(r.a?.similar) && r.a.similar <= (r.a.pages || 1) * 50;
    const take = rows.filter((x) => isStorePhoto(storeThumb(x.image))).sort((a, b) => (Number(b.orders) || 0) - (Number(a.orders) || 0)).slice(0, whole ? 150 : rules.perName);
    const bytesOf = new Map();
    for (const x of take) {
      if (st.photos[x.id]) { st.photos[x.id].d = today; continue; }
      if (photos + photoFails >= rules.perRun || left() < 20_000) break;
      try { const { v, bytes } = await eye.picture(storeThumb(x.image)); st.photos[x.id] = { d: today, v: packVec(v) }; bytesOf.set(x.id, bytes); photos++; } catch { photoFails++; }
    }
    const withVec = take.map((x) => ({ ...x, v: st.photos[x.id]?.v ? unpackVec(st.photos[x.id].v) : null }));
    const s = sameObject(sv, withVec, { rules });
    it.p = { d: today, name: r.name, state: s.state, read: s.read, unread: s.unread, listings: s.listings, stores: s.stores, orders: s.orders, price: s.price, near: s.near, best: s.best, whole };
    // For the owner's eyes (the encrypted view only): the story's picture and the five nearest photos.
    const top = [];
    for (const t of s.top || []) {
      const x = take.find((y) => y.id === t.id);
      let small = bytesOf.has(t.id) ? await eye.small(bytesOf.get(t.id)) : null;
      if (!small && x && left() > 10_000) { try { small = await eye.small((await eye.picture(storeThumb(x.image))).bytes); } catch { small = null; } }
      top.push({ id: t.id, sim: t.sim, title: x?.title || "", orders: x?.orders ?? null, price: x?.price ?? null, shop: x?.shop || "", thumb: small });
    }
    let own = thumbs.get(r.link) || null;
    if (!own && left() > 10_000) { try { own = await eye.small((await eye.picture(it.img)).bytes); } catch { own = null; } }
    pairs.push({ link: r.link, door: r.door, title: r.title, name: r.name, byName: r.a ? { listings: r.a.listings, stores: r.a.stores, orders: r.a.orders, similar: r.a.similar } : null, p: it.p, thumb: own, top });
  }
  // The photo vectors kept: the newest, to the limit.
  const kept = Object.entries(st.photos).sort((a, b) => String(b[1].d).localeCompare(String(a[1].d))).slice(0, rules.keep);
  st.photos = Object.fromEntries(kept);

  const seen = Object.values(st.stories).filter((s) => s.wow?.state === "SEEN");
  const byPicture = seen.filter((s) => !s.byTitle);
  const tally = { stories: stories.length, withPicture: stories.filter(([, v]) => v.img).length, asked, embedded, failed, read: byPicture.length, byTitle: seen.length - byPicture.length, wowPass: seen.filter((s) => s.wow.pass).length, pairs: pairs.length, photos, photoFails, same: pairs.filter((p) => p.p.listings > 0).length };
  log(`eye (${eye.model}): stories kept 14 days ${tally.stories} · with a picture in the feed ${tally.withPicture} · read now ${embedded} (failed ${failed}) · read so far ${tally.read} by picture, ${tally.byTitle} by title · pass the wow bar ${tally.wowPass}`);
  log(`eye: the gate on the labelled names: AUC ${selfNames.auc ?? "-"} · hits passed ${selfNames.hitsPassed ?? "-"}/${selfNames.hits} · plain leaked ${selfNames.plainLeaked ?? "-"}/${selfNames.plain}`);
  if (check) log(`eye: the gate on real photos (${check.d}): ${check.hits} photos of known hits, ${check.plain} of plain goods · AUC ${check.auc} · hits passed ${check.hitsPassed} · plain leaked ${check.plainLeaked} · hits' shares at 10/25/50%: ${check.hitsQ.join("/")} · plain's at 50/75/90%: ${check.plainQ.join("/")}`);
  log(`eye: named stories measured by picture today ${tally.pairs} · listing photos read ${photos} (failed ${photoFails}) · stories with a listing that shows the same object ${tally.same}`);
  const show = stories.filter(([link]) => st.stories[link]?.wow?.state === "SEEN").map(([link, it]) => ({ link, door: it.door, title: it.t, seen: it.seen, byTitle: Boolean(st.stories[link].byTitle), wow: st.stories[link].wow, thumb: thumbs.get(link) || null }));
  const whys = {};
  for (const per of Object.values(fails)) for (const [w, n] of Object.entries(per)) whys[w] = (whys[w] || 0) + n;
  if (Object.keys(whys).length) log(`eye: stories' pictures not read, by reason: ${Object.entries(whys).map(([w, n]) => `${w} ${n}`).join(" · ")}`);
  return { on: true, model: eye.model, tally, selfNames, check, fails, stories: show, pairs };
}
