// 🧬 Product DNA — the evidence of one listing, each family kept apart (docs/dna/AUDIT.md).
// A listing is what a radar already read (id, title, image, price, shop area, store id); nothing is
// asked anywhere. Families: the item number, the title's words, the attributes the title states
// (amounts with units, pack counts, colours, model-like codes), the photo (its file and its vector),
// the price, the store. Pure: no I/O.

export const STOP = new Set(("for with and the of in to a an on by from at as is new hot sale free shipping style fashion " +
  "women woman men man girl girls boy boys kids kid lady ladies unisex adult high quality luxury brand design designer " +
  "2024 2025 2026 2027 gift gifts home use").split(" "));

const UNIT = {
  ml: "volume", l: "volume", oz: "volume",
  g: "weight", kg: "weight", lb: "weight",
  mm: "length", cm: "length", m: "length", inch: "length", inches: "length", ft: "length",
  w: "power", v: "voltage", mah: "battery", gb: "storage", tb: "storage",
  pcs: "count", pc: "count", pieces: "count", piece: "count", pack: "count", packs: "count", pairs: "count", pair: "count", sets: "count", set: "count", lot: "count",
  layers: "layers", layer: "layers", tiers: "layers", tier: "layers", colors: "colors", color: "colors",
};
const SCALE = { l: 1000, kg: 1000, cm: 10, m: 1000, tb: 1000 };
export const COLOURS = new Set("black white red blue green yellow pink purple orange brown grey gray beige gold silver khaki navy cream ivory transparent clear rose".split(" "));

/** A title in lower-case words (letters and digits only). */
export const normTitle = (t = "") => String(t || "").toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}.]+/gu, " ").replace(/(?<!\d)\.|\.(?!\d)/g, " ").replace(/\s+/g, " ").trim();

/** The title's content words (no selling words, no single letters, no bare numbers). */
export function tokensOf(title = "") {
  const out = new Set();
  for (const w of normTitle(title).split(" ")) {
    if (w.length < 2 || STOP.has(w) || /^\d+(\.\d+)?$/.test(w)) continue;
    out.add(w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w);
  }
  return out;
}

/** What the title states: amounts by kind of unit, colours, model-like codes. */
export function attributesOf(title = "") {
  const t = normTitle(title);
  const amounts = {};
  const re = /(\d+(?:\.\d+)?)\s?([a-z]+)\b/g;
  let m;
  while ((m = re.exec(t))) {
    const kind = UNIT[m[2]];
    if (!kind) continue;
    const v = Math.round(Number(m[1]) * (SCALE[m[2]] || 1) * 100) / 100;
    (amounts[kind] ||= new Set()).add(v);
  }
  const words = t.split(" ");
  const colours = new Set(words.filter((w) => COLOURS.has(w)).map((w) => (w === "gray" ? "grey" : w)));
  const codes = new Set(words.filter((w) => w.length >= 4 && /[a-z]/.test(w) && /\d/.test(w) && !UNIT[w.replace(/^[\d.]+/, "")]));
  return { amounts, colours, codes };
}

/** The file of a store photo (its last path part, size suffix removed); "" when unreadable. */
export function photoFile(url = "") {
  const m = /\/([A-Za-z0-9_-]{8,})\.(?:jpe?g|png|webp)(?:_\d+x\d+\.\w+)?(?:[?#].*)?$/.exec(String(url || ""));
  return m ? m[1] : "";
}

/** One listing's evidence. `source` names where it was read (default: the store's affiliate answer). */
export function evidenceOf(listing = {}, { source = "aliexpress" } = {}) {
  const id = String(listing.id || "");
  const title = String(listing.title || "");
  const price = Number(listing.price);
  return {
    id, source,
    norm: normTitle(title),
    tokens: tokensOf(title),
    attrs: attributesOf(title),
    photo: photoFile(listing.image),
    price: Number.isFinite(price) && price > 0 ? price : null,
    shop: listing.shop ? String(listing.shop) : null,
    area: String(listing.category || ""),
    first: listing.first || null,
  };
}

/** Shared words over all words (0–1). */
export function jaccard(a = new Set(), b = new Set()) {
  if (!a.size || !b.size) return 0;
  let n = 0;
  for (const w of a) if (b.has(w)) n++;
  return n / (a.size + b.size - n);
}

/** Cosine of two vectors of one length; null when either is missing. */
export function cosine(a, b) {
  if (!a?.length || a.length !== b?.length) return null;
  let s = 0, x = 0, y = 0;
  for (let i = 0; i < a.length; i++) { s += a[i] * b[i]; x += a[i] * a[i]; y += b[i] * b[i]; }
  return s / (Math.sqrt(x * y) || 1);
}

/** What two listings state differently: the kinds of amount, colour or code both name with no value in common. */
export function contradictions(a = {}, b = {}) {
  const out = [];
  for (const kind of Object.keys(a.amounts || {})) {
    const y = b.amounts?.[kind];
    if (y && ![...a.amounts[kind]].some((v) => y.has(v))) out.push(kind);
  }
  const disjoint = (p, q) => p?.size && q?.size && ![...p].some((v) => q.has(v));
  if (disjoint(a.colours, b.colours)) out.push("colour");
  if (disjoint(a.codes, b.codes)) out.push("code");
  return out;
}
