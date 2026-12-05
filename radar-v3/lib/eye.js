// 👁️ The hunter's eye (radar-v3). The owner, 4.12: "the match to the marketplace was made by the name
// alone, never by the picture, so the 3 stores and 127 orders may be another pen altogether… there is
// no mechanism that looks at a product and says 'there is a twist here that will work in a video', and
// no exact match by picture between an outside source and the sellers".
//
// Two things an open picture model (CLIP ViT-B/16, OpenAI's open weights, through transformers.js on the
// runner's CPU; no key, nothing paid) decides here, both from vectors the runner made:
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
  // Chosen by a reading, not by habit (README, "the calibration of the eye", 4.12): five open models
  // scored real pairs marked by eye; CLIP ViT-B/16 told the same object from the rest best, and best
  // of all when each picture was read whole and by its centre (a caption or a frame around the thing
  // moves the whole picture's vector; the centre keeps the thing). The radar's small lens model
  // (MobileCLIP-S0) was the weakest of the five at this.
  model: "Xenova/clip-vit-base-patch16",
  crop: 0.7, // the centre crop: this share of each side
  // Four lines over the best cosine of two pictures' readings (each picture read whole and by its centre,
  // a listing also by its second photo; each reading against each). Set from 216 real pairs marked by eye
  // on 4.12 (README, "the calibration of the eye"): of pairs that show the same object 89% reach `same`
  // and 96% reach `near`; of pairs that show different things 2.7% reach `same`, 5.3% `near`, 14% `confirm`.
  //   same    — the same object, sure enough alone to count as a store that sells it;
  //   near    — may be the same object (another angle, a caption, a variant): counted AGAINST a claim
  //             that the stores do not sell it, never FOR a claim that they do;
  //   confirm — enough to confirm a listing that already holds the product's name (two keys: its words
  //             and its picture);
  //   kin     — a thing of its kind: the store understood the question.
  same: 0.77,
  near: 0.74,
  confirm: 0.7,
  kin: 0.62,
  second: 0.55, // a listing whose first photo reads from here up to `same` has its second photo read too
  perName: 40, // listings of one question read in a run (a kind's question: `perKind`)
  perKind: 24,
  perRun: 1600, // pictures read in a run, stories' and listings' together
  budgetMs: 480_000, // the pass over the stories' own pictures
  storyBudgetMs: 600_000, // the pass that asks the store about them
  pages: 80, // stories' own pages read in a run for the picture they name (a feed that carries none)
  keep: 2500, // listing photo readings kept between runs
  // The wow gate: how much nearer a picture is to its three nearest "wow" descriptions than to its three
  // nearest "plain" ones (the margin). Its bar is no fixed number: once a week the gate reads real store
  // photos of twenty kinds everyone knows as impulse hits and twenty plain goods (WOW_KNOWN), and the bar
  // is the margin that `wowLeak` of the plain goods' photos reach (never under the floor `wowMargin`).
  // The gate is believed that week only when the two groups separate (`wowAuc`: the share of pairs, one
  // photo of a hit and one of a plain good, that the margin orders rightly), on the photos and on the
  // labelled names alike; on a week it is not, the hunter asks about nothing by itself. How many of the
  // hits' photos pass the bar is printed and is not a condition: on 4.12 three readings of the same week
  // gave the same separation (0.883–0.887) and bars of 0.034, 0.034 and 0.048 from five photos a name,
  // so a condition on the pass share (59%–72%) turned the gate off by the noise of a few photos.
  // Eight photos a name steady the bar.
  temperature: 100,
  wow: 0.6, // the softmax share, shown beside the margin (it saturates at 0 and 1, so it never decides)
  wowMargin: 0, // the floor: a picture nearer the plain descriptions never passes
  wowLeak: 0.1,
  wowAuc: 0.8,
  wowPhotos: 8,
  stories: 16, // stories asked about on the marketplace in one run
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
    "a squishy toy shaped like food", "a small novelty item shaped like a cute animal", "a tiny toy on a keychain", "a stress relief desk toy", "a toy that clicks or pops in the hand",
    "a small silicone gadget shaped like an animal", "a novelty eraser or pen shaped like an animal", "a popping or squeezing toy", "a toy that changes shape", "a small novelty gadget for the kitchen or the desk",
  ].map((text, k) => ({ id: `wow-${k}`, kind: "wow", text })),
  ...[
    "a piece of clothing", "a pair of shoes", "a smartphone or a tablet", "a laptop or a computer part", "headphones or a speaker",
    "a power tool or a hardware part", "a piece of furniture", "a plain household basic like a towel or a storage box", "a car or a motorcycle", "a building or a room interior",
    "a book or a magazine cover", "a screenshot of an app or a website", "a portrait of a person", "food or a drink", "a wristwatch or jewelry",
    "a bag or a suitcase", "a large kitchen appliance", "a camera or a drone", "a bicycle or sports equipment", "a beauty or medical device",
    "a charger or a cable or a battery", "a lamp or a ceiling light", "a logo or a text banner", "a landscape or a city street", "an industrial machine",
    // What the first reading of the press let through (4.12): sweets in pretty boxes, event notices, film and anime art.
    "packaged snacks or sweets", "a cake or a dessert", "a bottle of wine or liquor or perfume", "a movie poster or an anime illustration", "an event flyer or an announcement",
    "a plate of restaurant food", "a cosmetics or skincare product", "a calendar or a greeting card", "a christmas decoration or a holiday costume", "a group of people at an event",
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
  return { state: "SEEN", share, margin, pass: margin >= rules.wowMargin, wow: { text: bestWow.text, sim: r3(bestWow.sim) }, plain: { text: bestPlain.text, sim: r3(bestPlain.sim) } };
}

const medianOf = (xs) => { const v = xs.map(Number).filter((x) => Number.isFinite(x) && x > 0).sort((a, b) => a - b); return v.length ? v[Math.floor((v.length - 1) / 2)] : null; };

/** Two pictures' nearness: the best cosine of any reading of one (whole, centre) with any reading of the other. */
export function nearness(a = [], b = []) {
  const as = Array.isArray(a?.[0]) ? a : [a];
  const bs = Array.isArray(b?.[0]) ? b : [b];
  let best = 0;
  for (const x of as) for (const y of bs) { if (x?.length && y?.length) best = Math.max(best, cosine(x, y)); }
  return best;
}

/**
 * A story's picture against the photos of the listings the store answered for its questions.
 * `story`: the story picture's readings (one vector, or several: whole and centre).
 * `rows`: [{ id, shop, orders, price, vs, named, own }] (vs: the listing photos' readings, absent when unread;
 * named: its title holds every word of the product's name; own: the store answered it for the name itself,
 * not for a kind or another phrasing).
 * Returns three counts, each with its stores, orders together and median price:
 *   the listings that surely show the same object (`listings`, `stores`, `orders`, `price`);
 *   those that may (`maybe*`: from the near line up, the sure ones included);
 *   those that hold the name AND whose photo confirms it (`named`);
 * and whether the answer held a thing of its kind, how many photos were read, the nearest photos.
 */
export function sameObject(story = [], rows = [], { rules = EYE } = {}) {
  const has = (v) => (Array.isArray(v?.[0]) ? v.some((x) => x?.length) : Boolean(v?.length));
  const none = { listings: 0, stores: 0, orders: 0, price: null };
  if (!has(story)) return { state: "NO_PICTURE", read: 0, unread: rows.length, ...none, maybeListings: 0, maybeStores: 0, maybeOrders: 0, named: none, namedRead: 0, kin: 0, kinOwn: 0, ownRead: 0, best: null, top: [] };
  const seen = rows.filter((r) => has(r?.vs));
  const scored = seen.map((r) => ({ ...r, sim: nearness(story, r.vs) })).sort((a, b) => b.sim - a.sim || (String(a.id) < String(b.id) ? -1 : 1));
  const storesOf = (list) => new Set(list.map((r) => String(r.shop || "")).filter((s) => /^\d{3,20}$/.test(s))).size;
  const ordersOf = (list) => list.reduce((t, r) => t + (Number.isFinite(Number(r.orders)) ? Number(r.orders) : 0), 0);
  const group = (list) => ({ listings: list.length, stores: storesOf(list), orders: ordersOf(list), price: medianOf(list.map((r) => r.price)) });
  const sure = group(scored.filter((r) => r.sim >= rules.same));
  const maybe = group(scored.filter((r) => r.sim >= rules.near));
  return {
    state: seen.length ? "READ" : "UNREAD",
    read: seen.length,
    unread: rows.length - seen.length,
    ...sure,
    maybeListings: maybe.listings,
    maybeStores: maybe.stores,
    maybeOrders: maybe.orders,
    named: group(scored.filter((r) => r.named && r.sim >= rules.confirm)),
    // …out of how many read listings that hold the name: a name most of whose listings show something else
    // is a kind's name, not this product's (hunter.js pictureVerdict, STORY.nameShare).
    namedRead: scored.filter((r) => r.named).length,
    kin: scored.filter((r) => r.sim >= rules.kin).length,
    // …and how many of them the store answered for the name itself (`own` rows): a name the store answers
    // with nothing of the story's kind is not a question the store understood.
    kinOwn: scored.filter((r) => r.own && r.sim >= rules.kin).length,
    ownRead: scored.filter((r) => r.own).length,
    best: scored.length ? Math.round(scored[0].sim * 1000) / 1000 : null,
    top: scored.slice(0, 6).map((r) => ({ id: r.id, sim: Math.round(r.sim * 1000) / 1000, named: Boolean(r.named) })),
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
  const margin = (name) => (Array.isArray(vectors[name]) ? wowOf(vectors[name], labels, { rules }).margin ?? null : null);
  const hits = known.hits.map(margin).filter((x) => x !== null);
  const plain = known.plain.map(margin).filter((x) => x !== null);
  if (hits.length < known.hits.length * 0.8 || plain.length < known.plain.length * 0.8) return { trusted: false, why: "unread", hits: hits.length, plain: plain.length };
  const auc = aucOf(hits, plain);
  // A title's words sit nearer the descriptions than a picture does, so the names' own middle line is used here.
  const line = rules.wowMarginText ?? 0;
  const passed = hits.filter((x) => x >= line).length;
  const leaked = plain.filter((x) => x >= line).length;
  return { trusted: auc >= minAuc && leaked * 10 <= plain.length && passed * 10 >= hits.length * 7, auc, hits: hits.length, plain: plain.length, hitsPassed: passed, plainLeaked: leaked };
}
