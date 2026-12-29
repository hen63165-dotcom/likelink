#!/usr/bin/env node
// 🖼️ One clean photo per channel post (src/lib/growth/channelCard.js; the owner, 1.12: "one clean product photo
// only — no collage of five, no photos loaded with coupons in English"). Runs on a GitHub runner (Actions →
// "Channel photos"): asks the server which items the channel engine would post next (op=channel-candidates, cron),
// reads each item's own store photos (productdetail.get: the main photo, then its gallery), and keeps the first one
// that is at least 600×600 and passes `photoVerdict` on what tesseract reads on it. An item with no such photo is
// saved as refused, so the engine skips it. Main only saves (CHANNEL_PHOTOS_SAVE=1); a branch run prints what it would.
//
// What may be on the photo (the owner, 1.12: "soften it smartly — allow text printed physically on the product or on
// its original packaging, but keep refusing any photo with marketing text, banners, prices or Chinese text laid over
// it"): a few small plain words of a dictionary (`/usr/share/dict/words`, lower-case entries only, so no proper name)
// or numbers with a unit, as a product or its box prints them ("magnetic tiles", "3+", "500ml"). Refused: any Chinese
// or Hebrew letter, a price, a currency or a percent, a selling word (`MARKETING`: sale, free, shipping, new, hot,
// upgrade, premium…), a brand, a maker's brand, a model code or a copy claim (the store gate's own checks), the
// seller's label from the item's title, any word the dictionary does not know (a name can be a brand), more than
// `OVERLAY.maxWords` words, or words covering more than `OVERLAY.maxArea` of the photo (an infographic or a banner).
// Without the dictionary the old rule holds: any word refuses the photo.
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { aeCall } from "../../api/_utils/aliexpressAffiliate.mjs";
import { hasBrandName } from "../../src/lib/growth/deals.js";
import { COPY_CLAIM, makerBrand, modelCode } from "../../src/lib/growth/storeGate.js";

const API = process.env.CHANNEL_API || "https://vjitiuirqfysexsxdxqx.supabase.co/functions/v1/api/store?mode=growth-engine";
export const PHOTO = Object.freeze({ minSide: 600, perItem: 6, perRun: 30, conf: 70 });

/** Pure: does what tesseract read on a photo count as words? (any real token refuses the photo) */
export function hasWords(tokens = []) {
  return (Array.isArray(tokens) ? tokens : []).some((t) => /[A-Za-z]{3,}|[֐-׿]{2,}|[一-鿿]|\d+\s?%|[$₪¥€]\s?\d|\d\s?[$₪¥€]/.test(String(t || "")));
}

// Two reads of the same photo (1.12, the first softened run passed an infographic: a banner "COLORFUL ABS MAGNETIC
// TILES" over the top and four selling boxes down the side, read with confidence under 70 except "magnetic tiles"):
// every refusal looks at every word read with confidence ≥ `sense` (a low-confidence word is still a word on the
// photo), and only the words that may stay are read at `conf`. A word in the top or bottom `edge` of the photo, at
// least `bannerHeight` of its height tall, is a banner laid over it.
export const OVERLAY = Object.freeze({ maxWords: 8, maxArea: 0.06, conf: 70, sense: 30, edge: 0.15, bannerHeight: 0.025 });
// Words a seller lays over a photo to sell, never what a product or its box prints about itself.
export const MARKETING = new Set(("sale sales free shipping ship delivery discount discounts coupon coupons deal deals hot new arrival arrivals " +
  "best bestseller seller sellers top quality guarantee guaranteed gift gifts buy get price prices promo promotion limited offer offers bonus save " +
  "cheap cheapest order orders now only store shop shops official authentic genuine brand brands upgrade upgraded premium luxury perfect ideal " +
  "popular trending trend viral fast express stock choice vip bundle pcs piece pieces package includes include included size sizes material " +
  "materials feature features function functions specification specifications details detail color colors colour colours colorful colourful " +
  "step steps how use usage instructions easy capacity portable design designed durable multifunctional multifunction suitable powerful " +
  "comfortable protection warranty year years hours days super amazing wow click link tiktok instagram smooth secure safe safety soft strong " +
  "lightweight light weight waterproof foldable adjustable washable breathable rechargeable reusable ergonomic sturdy stable anti slip proof " +
  "assorted randomly random rounded edges connection high large small mini huge multiple various versatile convenient practical efficient " +
  "effective professional advanced innovative unique stylish fashion fashionable elegant beautiful cute lovely fun creative educational " +
  "learning develop development improve skills").split(" "));
// Characters an edge or a line is read as (one or two strokes).
const STROKES = new Set([..."一二三十八人入丨丿乀乙亅冂冖卜"]);
// Labels products print that a word list may not hold.
const PRINTED = new Set(["usb", "led", "lcd", "hdmi", "abs", "pvc", "diy", "rgb", "eva", "pu", "ml", "mah"]);

const letters = (t) => String(t || "").toLowerCase().match(/[a-z]{3,}/g) || [];

/** The seller's own label in a store title: words in capitals (four letters or more) and a capitalized first word the
 *  dictionary does not know ("EILIECK 316L …", "Lnngy Certified …"), lower case. */
export function labelWords(title = "", dict = null) {
  const t = String(title || "");
  const out = new Set((t.match(/(?<![\p{L}\d])[A-Z]{4,}(?![\p{L}\d])/gu) || []).map((w) => w.toLowerCase()));
  const lead = /^\s*(?:\d+\s*(?:pcs|pc|pieces?|sets?|pairs?)?\s*[,:-]?\s*)?([A-Z][A-Za-z]{3,})/.exec(t)?.[1];
  if (lead && (!dict || !dict.has(lead.toLowerCase()))) out.add(lead.toLowerCase());
  return [...out];
}

/**
 * Pure: may this photo carry the channel's post, by the words tesseract read on it? `words` are tesseract's word boxes
 * ({ text, left, top, width, height, conf }), `size` the photo's { width, height }, `dict` a Set of lower-case words.
 * Returns { ok: true, printed } or { ok: false, reason, words }.
 */
export function photoVerdict(words = [], size = {}, { dict = null, labels = [] } = {}) {
  const clean = (Array.isArray(words) ? words : [])
    .map((w) => ({ ...w, text: String(w?.text || "").trim(), conf: Number(w?.conf) }))
    .filter((w) => w.text && /[\p{L}\p{N}]/u.test(w.text));
  const sensed = clean.filter((w) => w.conf >= OVERLAY.sense);
  const toks = clean.filter((w) => w.conf >= OVERLAY.conf);
  const read = sensed.map((w) => w.text).slice(0, 10);
  const no = (reason) => ({ ok: false, reason, words: read });
  const all = sensed.map((w) => w.text).join(" ");
  // A line or an edge is often read as a one-stroke character (一 二 八 人 十) or a lone Hebrew letter at low
  // confidence (1.12's branch runs); text laid over a photo is read as real characters. So Chinese counts when one
  // character outside the strokes is read at ≥ 60, or three of them at ≥ 30; Hebrew when a run of two letters is
  // read at ≥ 60, or three such runs at ≥ 30.
  const cjk = (w) => [...w.text].filter((ch) => /[\u3400-\u9fff\uf900-\ufaff]/u.test(ch) && !STROKES.has(ch));
  if (sensed.some((w) => w.conf >= 60 && cjk(w).length) || sensed.reduce((n, w) => n + cjk(w).length, 0) >= 3) return no("chinese_text");
  const heb = (w) => /[\u0590-\u05ff]{2,}/u.test(w.text);
  if (sensed.some((w) => w.conf >= 60 && heb(w)) || sensed.filter(heb).length >= 3) return no("hebrew_text");
  if (/\d\s?%|%\s?\d|[$₪¥€£]\s?\d|\d\s?[$₪¥€£]|\b(usd|ils|rmb|nis)\b/i.test(all)) return no("price_or_percent");
  const hit = brandHit(all, toks.map((w) => w.text).join(" "));
  if (hit) return { ...no("brand_or_model"), hit };
  const sensedLatin = letters(all);
  if (sensedLatin.some((w) => MARKETING.has(w))) return no("marketing_text");
  if (sensedLatin.some((w) => labels.includes(w))) return no("brand_or_model");
  const H = Number(size?.height);
  const W = Number(size?.width);
  // A banner is read clearly (1.12: "A GIFT FOR" at 96, "COMPACT TRAVEL SIZE" at 96); noise along an edge is not.
  const banner = H > 0 ? sensed.find((w) => w.conf >= 60 && /[A-Za-z]{3,}/.test(w.text) && Number(w.height) >= OVERLAY.bannerHeight * H && (Number(w.top) + Number(w.height) <= OVERLAY.edge * H || Number(w.top) >= (1 - OVERLAY.edge) * H)) : null;
  if (banner) return { ...no("banner_text"), hit: banner.text };
  if (sensed.filter((w) => /[A-Za-z]{3,}/.test(w.text)).length > OVERLAY.maxWords) return no("text_heavy");
  if (!toks.length && !sensedLatin.length) return { ok: true, printed: [] };
  if (!dict) return hasWords(sensed.map((w) => w.text)) ? no("words_on_photo") : { ok: true, printed: [] };
  const sureLatin = letters(toks.map((w) => w.text).join(" "));
  if (sureLatin.some((w) => !dict.has(w) && !PRINTED.has(w))) return no("unknown_word");
  const area = W * H;
  const covered = sensed.reduce((s, w) => s + Math.max(0, Number(w.width) || 0) * Math.max(0, Number(w.height) || 0), 0);
  if (!(area > 0) || covered / area > OVERLAY.maxArea) return no("text_heavy");
  return { ok: true, printed: sureLatin };
}

/** What on the photo reads as a brand, a maker's brand, a model code or a copy claim (the matched words), or null.
 *  A model code counts only among the words read with confidence (`sure`): noise often reads as letters and digits
 *  ("L347" on a clean photo of tiles in a tin, 1.12); a brand name, a maker's brand or a copy claim counts at any. */
export function brandHit(text = "", sure = text) {
  const t = String(text || "");
  if (hasBrandName(t)) return `brand:${(t.match(/[A-Za-z][A-Za-z'&.-]{1,}/g) || []).find((w) => hasBrandName(w)) || "?"}`;
  const maker = makerBrand(t);
  if (maker) return `maker:${maker}`;
  const model = modelCode(String(sure || ""));
  if (model) return `model:${model}`;
  const copy = COPY_CLAIM.exec(t);
  return copy ? `copy:${copy[1]}` : null;
}

/** The dictionary's lower-case entries (no proper names), or null when the runner has none. */
export function loadDict(path = "/usr/share/dict/words") {
  try {
    if (!existsSync(path)) return null;
    const set = new Set(readFileSync(path, "utf8").split("\n").filter((w) => /^[a-z]{3,}$/.test(w)));
    return set.size > 10_000 ? set : null;
  } catch { return null; }
}

/** Pure: the photos to read for an item, the main one first, unique, https only. */
export function photoList(main, gallery = [], { max = PHOTO.perItem } = {}) {
  const all = [main, ...(Array.isArray(gallery) ? gallery : [])].map((u) => String(u || "").replace(/^\/\//, "https://")).filter((u) => /^https:\/\//.test(u));
  return [...new Set(all)].slice(0, max);
}

/** Pure: tesseract's TSV as word boxes. */
export function tsvWords(tsv = "") {
  return String(tsv || "").split("\n").slice(1).map((l) => l.split("\t")).filter((c) => c.length >= 12 && c[0] === "5" && c[11]?.trim())
    .map((c) => ({ text: c[11], left: Number(c[6]), top: Number(c[7]), width: Number(c[8]), height: Number(c[9]), conf: Number(c[10]) }));
}

function readPhoto(url, dir, { dict = null, labels = [] } = {}) {
  const f = join(dir, "p.img");
  try {
    execFileSync("curl", ["-sfL", "--max-time", "20", "-o", f, url]);
    const [w, h] = execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", f]).toString().trim().split(",").map(Number);
    if (!(w >= PHOTO.minSide && h >= PHOTO.minSide)) return { ok: false, reason: "too_small" };
    execFileSync("ffmpeg", ["-y", "-v", "error", "-i", f, "-frames:v", "1", `${f}.png`]);
    // Three reads, every word kept: the three scripts together (Chinese and Hebrew letters), English alone (a mixed
    // read loses Latin words), and English on the photo doubled in size (small selling text on an infographic).
    const ocr = (file, lang) => execFileSync("tesseract", [file, "-", "-l", lang, "--psm", "11", "tsv"], { stdio: ["ignore", "pipe", "ignore"], timeout: 45_000 }).toString();
    execFileSync("ffmpeg", ["-y", "-v", "error", "-i", `${f}.png`, "-vf", "scale=iw*2:ih*2:flags=lanczos", `${f}.x2.png`]);
    const half = (ws) => ws.map((x) => ({ ...x, left: x.left / 2, top: x.top / 2, width: x.width / 2, height: x.height / 2 }));
    const words = [...tsvWords(ocr(`${f}.png`, "eng+heb+chi_sim")), ...tsvWords(ocr(`${f}.png`, "eng")), ...half(tsvWords(ocr(`${f}.x2.png`, "eng")))];
    const v = photoVerdict(words, { width: w, height: h }, { dict, labels });
    if (process.env.CHANNEL_PHOTOS_DEBUG === "1") console.log(`  read ${url.slice(-60)} ${w}x${h}: ${words.filter((x) => x.conf >= 0).map((x) => `${x.text}@${Math.round(x.conf)}/${Math.round(x.top)}+${Math.round(x.height)}`).join(" ").slice(0, 900)} → ${v.ok ? "ok" : v.reason}${v.hit ? ` (${v.hit})` : ""}`);
    return v;
  } catch { return { ok: false, reason: "photo_unread" }; }
}

async function main() {
  const secret = process.env.AUTOPILOT_SECRET || "";
  if (!secret) { console.error("AUTOPILOT_SECRET missing"); process.exit(2); }
  const auth = { authorization: `Bearer ${secret}` };
  const cand = await fetch(`${API}&op=channel-candidates`, { headers: auth }).then((r) => r.json());
  if (!cand?.ok || !Array.isArray(cand.items)) throw new Error("channel candidates unavailable");
  const todo = cand.items.filter((c) => !c.checked || process.env.CHANNEL_PHOTOS_RECHECK === "1").slice(0, PHOTO.perRun);
  console.log(`board ${cand.board}: ${cand.items.length} candidates, ${todo.length} to read`);
  if (!todo.length) return;
  const facts = new Map();
  for (let i = 0; i < todo.length; i += 20) {
    const ids = todo.slice(i, i + 20).map((c) => c.itemId);
    // The store's keys go in as the env (aeEnv trims them); before 1.12 an empty opts left the call keyless, every
    // answer was refused in silence and each item was read by its one candidate photo only.
    const res = await aeCall("aliexpress.affiliate.productdetail.get", { product_ids: ids.join(","), target_currency: "ILS", target_language: "EN", country: "IL", tracking_id: process.env.ALIEXPRESS_TRACKING_ID }, { env: process.env })
      .catch((e) => { console.log(`store: ${String(e?.message || e).slice(0, 100)}`); return null; });
    const list = res?.aliexpress_affiliate_productdetail_get_response?.resp_result?.result?.products?.product || [];
    for (const x of list) facts.set(String(x.product_id), { photos: photoList(x.product_main_image_url, x.product_small_image_urls?.string), title: String(x.product_title || "") });
  }
  console.log(`store: ${facts.size} of ${todo.length} items answered with their gallery`);
  const dict = loadDict();
  console.log(dict ? `dictionary: ${dict.size} words (printed text allowed by the rule)` : "dictionary: none (any word refuses)");
  const dir = mkdtempSync(join(tmpdir(), "chphoto-"));
  const photos = {};
  try {
    for (const c of todo) {
      const f = facts.get(c.itemId);
      const list = f?.photos?.length ? f.photos : photoList(c.image);
      const labels = labelWords(f?.title || "", dict);
      // Every clean photo, up to 6 (the owner, 7.12: the post is an album like a deals group's — worn, every
      // colour, close up); the first one stays the card's photo.
      const clean = []; let printed = []; const why = [];
      for (const u of list) {
        if (clean.length >= 6) break;
        const r = readPhoto(u, dir, { dict, labels });
        if (r.ok) {
          if (!clean.length) printed = r.printed || [];
          // A copy of each chosen photo for a person's eye (the workflow uploads the folder as a short-lived artifact).
          if (process.env.CHANNEL_PHOTOS_OUT) { try { mkdirSync(process.env.CHANNEL_PHOTOS_OUT, { recursive: true }); copyFileSync(join(dir, "p.img.png"), join(process.env.CHANNEL_PHOTOS_OUT, `${c.itemId}-${clean.length + 1}.png`)); } catch { /* the copy is only for the eye */ } }
          clean.push(u);
          continue;
        }
        why.push(r.words?.length ? `${r.reason}[${r.words.join(" ")}]` : r.reason);
      }
      const chosen = clean[0] || null;
      if (!chosen && (!f || why.some(x=>x.startsWith("photo_unread")))) {
        console.warn("Gallery unreadable. Keeping the last check and retrying on a later run.");
        continue;
      }
      photos[c.itemId] = chosen ? { url: chosen, urls: clean } : { url: null, reason: String(why[0] || "no_photo").replace(/\[.*$/, "") };
      console.log(`PHOTO ${c.itemId} ${chosen ? `clean ${clean.length} of ${list.length}${printed.length ? ` printed: ${printed.join(" ")}` : ""} ${chosen}` : `refused: ${why.join(", ") || "no_photo"}`}`);
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
  if (process.env.CHANNEL_PHOTOS_SAVE !== "1") { console.log(`dry run: ${Object.values(photos).filter((p) => p.url).length} clean of ${todo.length} (main saves)`); return; }
  const saved = await fetch(`${API}&op=channel-photos`, { method: "POST", headers: { ...auth, "content-type": "application/json" }, body: JSON.stringify({ photos }) }).then((r) => r.json());
  if (!saved?.ok) throw new Error("photo checks were not saved");
  console.log(`saved: ${JSON.stringify(saved)}`);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(String(e?.message || e)); process.exit(1); });
