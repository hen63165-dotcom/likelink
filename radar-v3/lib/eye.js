// 👁️ The hunter's eye (radar-v3). The owner, 4.12: "the match to the marketplace was made by the name
// alone, never by the picture, so the 3 stores and 127 orders may be another pen altogether… there is
// no mechanism that looks at a product and says 'there is a twist here that will work in a video', and
// no exact match by picture between an outside source and the sellers".
//
// Two things an open picture model (MobileCLIP-S0, Apple's, the one the radar's lens already runs; on
// the runner's CPU, no key, nothing paid) decides here, both from vectors the runner made:
//   1. the same object — a story's own picture against the photos of the listings the store answers
//      for its name: only listings whose photo shows the same thing count as its stores, orders and
//      price. A name is the sellers' words; the picture is the thing.
//   2. the wow gate — the picture (and the title) against two families of plain descriptions written
//      here: things with a trick, a squish, a surprise (an impulse toy, a novelty), and plain goods
//      (a garment, a device, a tool, a piece of furniture, a page, a place). The share that falls on the
//      first family is the wow share. A reading of what the picture shows, never a forecast.
// Pure: no I/O, no model. Every line that decides is a number in EYE, set from a reading by eye of real
// pairs (the calibration sheet of 4.12, in the README) and pinned by a test.

/** Unit length. */
export const unitVec = (v) => { let s = 0; for (let i = 0; i < v.length; i++) s += v[i] * v[i]; const n = Math.sqrt(s) || 1; return Array.from(v, (x) => x / n); };
/** Cosine of two vectors of one length (0 when they are not). */
export function cosine(a = [], b = []) {
  if (!a?.length || a.length !== b?.length) return 0;
  let s = 0, x = 0, y = 0;
  for (let i = 0; i < a.length; i++) { s += a[i] * b[i]; x += a[i] * a[i]; y += b[i] * b[i]; }
  return s / (Math.sqrt(x * y) || 1);
}

export const EYE = Object.freeze({
  model: "Xenova/mobileclip_s0",
  // Two photos at or above `same` show the same object; from `near` up they look alike (a variant, a
  // lookalike): shown, never counted. Set by eye on real pairs (README, "the calibration of the eye").
  same: 0.8,
  near: 0.7,
  perName: 40, // photos of a name's listings read in one run
  perRun: 900, // photos embedded a run, stories' and listings' together
  budgetMs: 420_000,
  keep: 6000, // listing photo vectors kept between runs
  // The wow gate: the softmax of the picture's (or the title's) cosine with each description, at the
  // model's own temperature; the share on the "wow" family must reach the bar.
  temperature: 100,
  wow: 0.6,
  // A story's picture and its title are two readings of one thing: both are shown, and the gate takes
  // the picture's when there is one (a title says what the writer chose to say).
  thumb: 160, // the long side of the small copy kept for the owner's eyes (inside the encrypted view only)
});

/**
 * The descriptions the wow gate measures against, in plain English (the model's language). "wow": a
 * thing bought on impulse because it does something — squishes, pops, transforms, glows, sticks,
 * surprises — or is a small cute novelty. "plain": goods bought for what they are, and pictures that
 * are not a product at all. Each line is one description; the template is added by the runner.
 */
export const WOW_LABELS = Object.freeze([
  ...[
    "a squishy stress relief toy", "a fidget toy for the hands", "a satisfying sensory toy", "a slime or putty toy", "a pop it bubble toy",
    "a small toy that transforms or unfolds", "a toy with a surprising trick", "a cute kawaii novelty toy", "a funny novelty gift", "a small capsule toy figure",
    "a blind box collectible figure", "a cute plush keychain charm", "a glowing or color changing toy", "a magnetic desk toy", "a puzzle toy or brain teaser",
    "a cute novelty stationery item", "a miniature craft kit", "a clever little gadget with a trick", "a novelty kitchen gadget shaped like an animal", "a funny pet toy",
    "a wind up or mechanical toy", "a bath toy or water toy", "a sticky or stretchy toy", "a novelty party toy", "a tiny cute desk decoration",
  ].map((text, k) => ({ id: `wow-${k}`, kind: "wow", text })),
  ...[
    "a piece of clothing", "a pair of shoes", "a smartphone or a tablet", "a laptop or a computer part", "headphones or a speaker",
    "a power tool or a hardware part", "a piece of furniture", "a plain household basic like a towel or a storage box", "a car or a motorcycle", "a building or a room interior",
    "a book or a magazine cover", "a screenshot of an app or a website", "a portrait of a person", "food or a drink", "a wristwatch or jewelry",
    "a bag or a suitcase", "a large kitchen appliance", "a camera or a drone", "a bicycle or sports equipment", "a beauty or medical device",
    "a charger or a cable or a battery", "a lamp or a ceiling light", "a logo or a text banner", "a landscape or a city street", "an industrial machine",
  ].map((text, k) => ({ id: `plain-${k}`, kind: "plain", text })),
]);
export const WOW_TEMPLATES = Object.freeze(["a photo of {}", "a product photo of {}"]);

/**
 * The wow share of one vector (a picture's, or a title's) against the labels' vectors: the softmax
 * mass on the "wow" family, the nearest description of each family, and whether it reaches the bar.
 */
export function wowOf(vec = [], labels = [], { rules = EYE } = {}) {
  const rows = labels.filter((l) => Array.isArray(l?.v) && l.v.length === vec.length);
  if (!vec?.length || rows.length < 2 || !rows.some((l) => l.kind === "wow") || !rows.some((l) => l.kind === "plain")) return { state: "UNSEEN", share: null, pass: false };
  const sims = rows.map((l) => cosine(vec, l.v));
  const top = Math.max(...sims);
  const w = sims.map((s) => Math.exp((s - top) * rules.temperature));
  const all = w.reduce((t, x) => t + x, 0);
  let wow = 0;
  let bestWow = null;
  let bestPlain = null;
  rows.forEach((l, k) => {
    if (l.kind === "wow") { wow += w[k]; if (!bestWow || sims[k] > bestWow.sim) bestWow = { id: l.id, text: l.text, sim: sims[k] }; }
    else if (!bestPlain || sims[k] > bestPlain.sim) bestPlain = { id: l.id, text: l.text, sim: sims[k] };
  });
  const share = Math.round((wow / all) * 1000) / 1000;
  const r3 = (x) => Math.round(x * 1000) / 1000;
  // The margin: how much nearer the vector is to its three nearest "wow" descriptions than to its three
  // nearest "plain" ones (a softmax share saturates at 0 and 1; the margin keeps its scale).
  const top3 = (kind) => { const s = sims.filter((_, k) => rows[k].kind === kind).sort((a, b) => b - a).slice(0, 3); return s.reduce((t, x) => t + x, 0) / s.length; };
  const margin = r3(top3("wow") - top3("plain"));
  return { state: "SEEN", share, margin, pass: share >= rules.wow, wow: { text: bestWow.text, sim: r3(bestWow.sim) }, plain: { text: bestPlain.text, sim: r3(bestPlain.sim) } };
}

const medianOf = (xs) => { const v = xs.map(Number).filter((x) => Number.isFinite(x) && x > 0).sort((a, b) => a - b); return v.length ? v[Math.floor((v.length - 1) / 2)] : null; };

/**
 * A story's picture against the photos of the listings the store answered for its name.
 * `rows`: [{ id, shop, orders, price, v }] (v: the listing photo's vector, absent when unread).
 * Returns the listings that show the same object (their stores, orders together and median price),
 * the lookalikes beside them, how many photos were read, and the nearest photo's cosine.
 */
export function sameObject(storyVec = [], rows = [], { rules = EYE } = {}) {
  const seen = rows.filter((r) => Array.isArray(r?.v) && r.v.length === storyVec?.length);
  if (!storyVec?.length) return { state: "NO_PICTURE", read: 0, listings: 0, stores: 0, orders: 0, price: null, near: 0, best: null };
  const scored = seen.map((r) => ({ ...r, sim: cosine(storyVec, r.v) })).sort((a, b) => b.sim - a.sim || (String(a.id) < String(b.id) ? -1 : 1));
  const same = scored.filter((r) => r.sim >= rules.same);
  const stores = new Set(same.map((r) => String(r.shop || "")).filter((s) => /^\d{3,20}$/.test(s)));
  let orders = 0;
  for (const r of same) if (Number.isFinite(Number(r.orders))) orders += Number(r.orders);
  return {
    state: seen.length ? "READ" : "UNREAD",
    read: seen.length,
    unread: rows.length - seen.length,
    listings: same.length,
    stores: stores.size,
    orders,
    price: medianOf(same.map((r) => r.price)),
    near: scored.filter((r) => r.sim >= rules.near && r.sim < rules.same).length,
    best: scored.length ? Math.round(scored[0].sim * 1000) / 1000 : null,
    top: scored.slice(0, 5).map((r) => ({ id: r.id, sim: Math.round(r.sim * 1000) / 1000 })),
  };
}

/** A measured separation of two groups of scores: the share of (high, low) pairs in the right order (AUC). */
export function aucOf(high = [], low = []) {
  if (!high.length || !low.length) return null;
  let right = 0;
  for (const h of high) for (const l of low) right += h > l ? 1 : h === l ? 0.5 : 0;
  return Math.round((right / (high.length * low.length)) * 1000) / 1000;
}

/**
 * The labelled list the wow gate is checked against every run, written before the first run: names
 * everyone knows as impulse hits of the last years, and plain goods (the owner's own examples of 3.12
 * among them: a scarf, socks, an ordinary clip, a laptop). The gate is believed on a day only when it
 * tells the two apart on this list (`wowSelfCheck`).
 */
export const WOW_KNOWN = Object.freeze({
  hits: Object.freeze(["butter squishy toy", "mochi squishy animals", "pop it fidget toy", "fidget spinner", "slime kit", "kinetic sand", "magnetic balls desk toy", "infinity cube fidget", "stress ball with beads inside", "capybara plush keychain", "blind box mini figure", "pop tube sensory toy", "sticky wall ball toy", "water beads gel toy", "slap bracelet", "wacky track snap fidget", "squishy dumpling toy", "fidget slug toy", "bubble wrap keychain", "mini claw machine toy"]),
  plain: Object.freeze(["knitted winter scarf", "cotton socks", "binder clip", "laptop computer", "usb charging cable", "bath towel", "office chair", "men's t-shirt", "kitchen sponge", "led ceiling light", "phone case", "screwdriver set", "storage box", "running shoes", "power bank", "bed sheet", "car floor mat", "water bottle", "backpack", "wall clock"]),
});

/** The gate on the labelled list: the shares of each side, how well they separate, and the bar's two errors. */
export function wowSelfCheck(vectors = {}, labels = [], { rules = EYE, known = WOW_KNOWN, minAuc = 0.9 } = {}) {
  const share = (name) => (Array.isArray(vectors[name]) ? wowOf(vectors[name], labels, { rules }).share : null);
  const hits = known.hits.map(share).filter((x) => x !== null);
  const plain = known.plain.map(share).filter((x) => x !== null);
  if (hits.length < known.hits.length * 0.8 || plain.length < known.plain.length * 0.8) return { trusted: false, why: "unread", hits: hits.length, plain: plain.length };
  const auc = aucOf(hits, plain);
  const passed = hits.filter((x) => x >= rules.wow).length;
  const leaked = plain.filter((x) => x >= rules.wow).length;
  return { trusted: auc >= minAuc && leaked * 10 <= plain.length && passed * 10 >= hits.length * 7, auc, hits: hits.length, plain: plain.length, hitsPassed: passed, plainLeaked: leaked };
}
