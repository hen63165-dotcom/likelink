// 🔬 Which open picture model tells "the same object" best? (the hunter's eye, 4.12)
// The first dry run showed the small model fooled by a caption printed on a seller's photo: the same
// crab spoon holder read 0.78 without the caption and 0.62 with it, beside an unrelated rack at 0.61.
// So the eye's model is chosen by a reading, not by habit: for a few dozen real stories (English doors
// whose feeds carry a picture) the store's best sellers for the story's own name are read, and every
// candidate model scores every (story picture, listing photo) pair. A person then marks each pair by
// eye (same object or not) and the model and the line are set from those marks.
//   node scripts/radar-v3/eye-eval.mjs <out dir>      (a working branch, a [probe] commit)
// Out: eval.enc, sealed to the viewing key like the morning's view. The log prints counts only.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { aeCall, aeEnv } from "../../api/_utils/aliexpressAffiliate.mjs";
import { LAUNCHES, parseLaunches } from "../../radar-v3/lib/hunter.js";
import { titleQueries } from "../../radar-v3/lib/naming.js";
import { cosine, unitVec } from "../../radar-v3/lib/eye.js";
import { robotsAllows } from "../../src/lib/growth/israelGap.js";
import { isStorePhoto, storeThumb } from "./eye.mjs";
import { sealView } from "./run.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const UA = "LikeLink2-radar/1.0 (+https://likelink2.vercel.app/radar)";
const out = process.argv[2] || "hunter-out";
const e = aeEnv(process.env);
const DOORS = ["shutupandtakemymoney", "gadgetflow", "yankodesign", "theawesomer", "soranews24", "buntobi", "iemone"];
const STORIES = Number(process.env.EVAL_STORIES || 30);
const PER = Number(process.env.EVAL_PER || 16);
// The second reading (4.12): stories a person named by hand after seeing the first one, so the pairs hold
// more products the store really sells (the first reading had one such story). A calibration input only:
// a piece of a story's title → the question asked of the store.
const NAMED = [
  ["Red the Crab", "crab spoon holder"], ["Rubber Chicken", "giant rubber chicken"], ["One Wish Willow", "one wish willow stick"], ["Otacle 2", "mini pry bar bottle opener"],
  ["Tiny Retro Camera", "mini retro camera keychain"], ["PLIAVO", "folding piano keyboard"], ["Rootique", "scalp oil applicator comb"], ["Menorasaurus", "dinosaur menorah"],
  ["See-Through Camera", "transparent toy camera"], ["MIDI Piano folds", "folding midi keyboard"], ["wreath pouch", "round wreath pouch"], ["MetraTi", "folding titanium ruler"],
  ["Kodak SlideTag", "photo keychain"], ["Wine Glass", "giant wine glass"], ["Car Tray", "car seat tray table"], ["へびねこ", "snake plush wrist rest"],
  ["テープカッター", "clip tape cutter"], ["ピンズ専用バインダー", "pin badge binder"], ["ぬいぐるみチャーム", "plush charm eco bag"], ["Opera Masks", "opera mask sliding puzzle"],
  ["Jar of", "jar novelty gift"], ["Scented Candle", "funny scented candle"], ["Tamagotchi", "virtual pet keychain"], ["Phin", "vietnamese coffee phin filter"],
];
const namedFor = (title) => (NAMED.find(([piece]) => String(title).includes(piece)) || [])[1] || null;
// Each candidate: how transformers.js loads it and where its picture vector is.
// The first reading (run 47310703740, 140 marked pairs): CLIP ViT-B/16 with crops told the pairs apart best
// (AUC 0.989), the small MobileCLIP worst (0.81), DINOv2 and SigLIP between. The second reading keeps
// the best and two others for comparison.
const MODELS = [
  { id: "clip_b16", repo: "Xenova/clip-vit-base-patch16", kind: "clip" },
  { id: "clip_b32", repo: "Xenova/clip-vit-base-patch32", kind: "clip" },
  { id: "siglip_b16", repo: "Xenova/siglip-base-patch16-224", kind: "siglip" },
];

const get = async (url, accept) => fetch(url, { headers: { "user-agent": UA, accept }, signal: AbortSignal.timeout(20_000) });
const robots = new Map();
async function allowed(url) {
  const u = new URL(url);
  if (isStorePhoto(url)) return true;
  if (!robots.has(u.origin)) {
    let rule = false;
    try { const r = await get(`${u.origin}/robots.txt`, "text/plain"); const body = r.status === 200 ? await r.text() : ""; rule = !/^\s*<(?:!doctype\s+html|html)[\s>]/i.test(body) && (r.status === 200 || r.status === 404) ? (p) => robotsAllows(r.status, body, p) : false; } catch { rule = false; }
    robots.set(u.origin, rule);
  }
  const rule = robots.get(u.origin);
  return typeof rule === "function" ? rule(u.pathname) : false;
}
async function bytesOf(url) {
  if (!(await allowed(url))) throw new Error("closed_by_its_rules");
  const r = await get(url, "image/*");
  if (!r.ok || !/^image\//.test(r.headers.get("content-type") || "")) throw new Error(`http_${r.status}`);
  return new Uint8Array(await r.arrayBuffer());
}

// 1. Stories: the doors' own feeds (robots first), entries with a picture and a title that names one product.
const stories = [];
for (const id of DOORS) {
  const d = LAUNCHES.doors.find((x) => x.id === id);
  if (!d || stories.length >= STORIES) continue;
  try {
    if (!(await allowed(`${d.site}${d.feed}`))) { console.log(`eval: ${id} closed by its rules`); continue; }
    const r = await get(`${d.site}${d.feed}`, "application/rss+xml, application/atom+xml, application/xml, text/xml");
    const entries = r.status === 200 ? parseLaunches(await r.text(), new Date().toISOString().slice(0, 10)) : [];
    let took = 0;
    for (const x of entries) {
      const name = namedFor(x.title);
      if (!x.img || !name || stories.length >= STORIES) continue;
      stories.push({ door: id, title: x.title, link: x.link, img: x.img, name, kind: titleQueries(x.title).queries[1] || null });
      took++;
    }
    console.log(`eval: ${id} · ${entries.length} entries · taken ${took}`);
  } catch { console.log(`eval: ${id} failed`); }
}

// 2. The store's best sellers for each story's own name (and, when that is thin, for its kind).
const ask = async (keywords) => {
  try {
    const res = await aeCall("aliexpress.affiliate.product.query", { keywords, tracking_id: e.ALIEXPRESS_TRACKING_ID, target_currency: "ILS", target_language: "EN", ship_to_country: "IL", page_size: "50", sort: "LAST_VOLUME_DESC" }, { env: e });
    const rr = res?.aliexpress_affiliate_product_query_response?.resp_result;
    const raw = rr?.result?.products?.product;
    return { similar: Number(rr?.result?.total_record_count) || 0, rows: Array.isArray(raw) ? raw : raw ? [raw] : [] };
  } catch { return { similar: null, rows: [] }; }
};
const { default: sharp } = await import("sharp");
const small = async (bytes) => (await sharp(Buffer.from(bytes)).resize(200, 200, { fit: "inside" }).flatten({ background: "#ffffff" }).jpeg({ quality: 62 }).toBuffer()).toString("base64");
const kept = [];
for (const s of stories) {
  try { s.bytes = await bytesOf(s.img); s.thumb = await small(s.bytes); } catch (err) { console.log(`eval: a story's picture was not read (${String(err?.message || err).slice(0, 30)})`); continue; }
  const a = await ask(s.name);
  let rows = a.rows;
  s.similar = a.similar;
  if (rows.length < PER && s.kind) { const b = await ask(s.kind); rows = [...rows, ...b.rows.filter((x) => !rows.some((y) => y.product_id === x.product_id))]; s.kindAsked = true; }
  s.rows = [];
  for (const p of rows.slice(0, PER)) {
    const url = storeThumb(p.product_main_image_url);
    if (!isStorePhoto(url)) continue;
    try {
      const bytes = await bytesOf(url);
      // The listing's second photo too: a gallery photo often carries no caption.
      let second = null;
      const gallery = p.product_small_image_urls?.string;
      const g = storeThumb((Array.isArray(gallery) ? gallery : [])[1] || "");
      if (isStorePhoto(g)) { try { second = await bytesOf(g); } catch { second = null; } }
      s.rows.push({ id: String(p.product_id), title: String(p.product_title || "").slice(0, 140), orders: Number(p.lastest_volume), price: Number(p.target_sale_price ?? p.sale_price), shop: String(p.shop_id ?? ""), bytes, second, thumb: await small(bytes), sims: {} });
    } catch { /* unread */ }
  }
  if (s.rows.length) kept.push(s);
  await new Promise((r) => setTimeout(r, 400));
}
console.log(`eval: stories ${kept.length} · pairs ${kept.reduce((t, s) => t + s.rows.length, 0)}`);

// 3. Every model scores every pair: the whole picture, the centre crop, and the listing's second photo.
const lib = await import("@huggingface/transformers");
const { AutoProcessor, AutoModel, CLIPVisionModelWithProjection, SiglipVisionModel, RawImage, env } = lib;
env.allowLocalModels = false;
const crop = async (bytes) => { const m = await sharp(Buffer.from(bytes)).metadata(); const w = Math.round(m.width * 0.7); const h = Math.round(m.height * 0.7); return new Uint8Array(await sharp(Buffer.from(bytes)).extract({ left: Math.round((m.width - w) / 2), top: Math.round((m.height - h) / 2), width: w, height: h }).jpeg().toBuffer()); };
for (const m of MODELS) {
  const t0 = Date.now();
  let embed = null;
  try {
    const processor = await AutoProcessor.from_pretrained(m.repo);
    const model = m.kind === "clip" ? await CLIPVisionModelWithProjection.from_pretrained(m.repo, { dtype: "fp32" }) : m.kind === "siglip" ? await SiglipVisionModel.from_pretrained(m.repo, { dtype: "fp32" }) : await AutoModel.from_pretrained(m.repo, { dtype: "fp32" });
    embed = async (bytes) => {
      const image = await RawImage.fromBlob(new Blob([bytes]));
      const o = await model(await processor(image));
      const t = o.image_embeds || o.pooler_output || o.last_hidden_state;
      const dims = t.dims;
      // A sequence of tokens: the first one (CLS) is the picture's own vector.
      const flat = Array.from(t.data);
      return unitVec(dims.length === 3 ? flat.slice(0, dims[2]) : flat);
    };
    await embed(kept[0].bytes);
  } catch (err) { console.log(`eval: ${m.id} did not load (${String(err?.message || err).slice(0, 90)})`); continue; }
  let n = 0;
  for (const s of kept) {
    const sv = await embed(s.bytes);
    let sc = null;
    try { sc = await embed(await crop(s.bytes)); } catch { sc = null; }
    for (const r of s.rows) {
      const lv = await embed(r.bytes);
      let lc = null;
      try { lc = await embed(await crop(r.bytes)); } catch { lc = null; }
      const l2 = r.second ? await embed(r.second) : null;
      const whole = cosine(sv, lv);
      const crops = Math.max(whole, sc ? cosine(sc, lv) : 0, lc ? cosine(sv, lc) : 0, sc && lc ? cosine(sc, lc) : 0);
      const gallery = Math.max(whole, l2 ? cosine(sv, l2) : 0);
      r.sims[m.id] = { whole: Math.round(whole * 1000) / 1000, crops: Math.round(crops * 1000) / 1000, gallery: Math.round(Math.max(gallery, l2 && sc ? cosine(sc, l2) : 0) * 1000) / 1000 };
      n++;
    }
  }
  console.log(`eval: ${m.id} scored ${n} pairs in ${Math.round((Date.now() - t0) / 1000)} s`);
}

mkdirSync(out, { recursive: true });
const doc = { v: 1, at: new Date().toISOString(), models: MODELS.map((m) => m.id), stories: kept.map((s) => ({ door: s.door, title: s.title, link: s.link, name: s.name, kind: s.kind, kindAsked: Boolean(s.kindAsked), similar: s.similar, thumb: s.thumb, rows: s.rows.map((r) => ({ id: r.id, title: r.title, orders: r.orders, price: r.price, shop: r.shop, thumb: r.thumb, sims: r.sims })) })) };
writeFileSync(join(out, "eval.enc"), sealView(doc, readFileSync(join(ROOT, "radar-v3", "view-key.pem"), "utf8")));
console.log("eval: kept eval.enc (encrypted)");
