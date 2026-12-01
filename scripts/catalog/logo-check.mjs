// 🔍 The logo screen of the trend shelf (the owner, 1.12: "open shoes and bags too — by one iron rule: the exact look of
// the original, zero logos, zero registered brand names, zero '1:1' / 'original', in the photos and in the titles").
// Two independent checks on every photo of a listing (the main one and up to four of its gallery):
//   • words: tesseract reads every photo. On the main photo (the one the shop shows) any Latin word of three letters or
//     more refuses it — a word laid over the product never reaches the shelf; on the gallery photos a brand's name, a
//     copy claim or the word "logo" refuses it (a seller's size chart or care note is no logo);
//   • marks, for shoes and bags only (where a logo is likeliest): an open image model (CLIP ViT-B/32 through
//     transformers.js, on the runner's CPU; no key, nothing paid) is asked whether the photo looks like a product carrying
//     a brand's logo or monogram, against a plain unbranded product. A share at or above LOGO.max refuses it. On 1.12 the
//     first branch run gave every sampled bag 0.75–0.99: the screen is that strict, so a shoe or a bag joins only when the
//     model reads it clearly plain, and until then waits for her eye.
// A photo that could not be read refuses the listing (unread is never clean). When the model itself cannot load, the
// marks check reports itself unavailable and the shelf keeps shoes and bags for her eye, as before.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { hasBrandName } from "../../src/lib/growth/deals.js";
import { COPY_CLAIM } from "../../src/lib/growth/storeGate.js";

export const LOGO = Object.freeze({
  max: 0.5, // the model's share for "a brand's logo or monogram" at which a photo is refused
  photos: 5,
  labels: Object.freeze([
    "a product photo with a famous brand logo on the product",
    "a product photo with a designer brand monogram pattern",
    "a plain unbranded product photo",
  ]),
  logoLabels: 2, // the first two labels are the logo ones
});

/** Pure: the logo share of one zero-shot answer ([{ label, score }]). */
export function logoShare(answer = [], { rules = LOGO } = {}) {
  const logos = new Set(rules.labels.slice(0, rules.logoLabels));
  return (Array.isArray(answer) ? answer : []).filter((x) => logos.has(x?.label)).reduce((s, x) => s + (Number(x.score) || 0), 0);
}

/** Pure: the photos of a listing (main first, then its gallery), unique, https only, at most `photos`. */
export function photosOf(c = {}, { rules = LOGO } = {}) {
  const all = [c.image, ...(Array.isArray(c.images) ? c.images : [])].map((u) => String(u || "").replace(/^\/\//, "https://")).filter((u) => /^https:\/\//.test(u));
  return [...new Set(all)].slice(0, rules.photos);
}

function wordsOn(url, dir) {
  try {
    const f = join(dir, "p.img");
    execFileSync("curl", ["-sL", "--max-time", "20", "-o", f, url]);
    execFileSync("ffmpeg", ["-y", "-v", "error", "-i", f, "-frames:v", "1", `${f}.png`]);
    const tsv = execFileSync("tesseract", [`${f}.png`, "-", "-l", "eng", "--psm", "11", "tsv"], { stdio: ["ignore", "pipe", "ignore"], timeout: 30_000 }).toString();
    return tsv.split("\n").slice(1).map((l) => l.split("\t")).filter((c) => c.length >= 12 && Number(c[10]) >= 75 && /[A-Za-z]{3,}/.test(c[11] || "")).map((c) => c[11]);
  } catch { return null; }
}

let classifier;
async function model() {
  if (classifier !== undefined) return classifier;
  try {
    const { pipeline, env } = await import("@huggingface/transformers");
    env.allowLocalModels = false;
    classifier = await pipeline("zero-shot-image-classification", "Xenova/clip-vit-base-patch32");
  } catch (e) {
    console.error(`logo model unavailable: ${String(e?.message || e).slice(0, 120)}`);
    classifier = null;
  }
  return classifier;
}

/**
 * Screen one listing. → { clean, reason, marks: "checked" | "unavailable", logo: max share, words: [...] }
 * `clean` only when every photo was read, carries no word, and (when the model loaded) no logo share at the line.
 */
/** Pure: what the words read on a photo refuse — any word on the main photo; a brand, a copy claim or "logo" elsewhere. */
export function wordsRefuse(words = [], { main = false } = {}) {
  const list = (Array.isArray(words) ? words : []).filter(Boolean);
  if (!list.length) return null;
  if (main) return "words_on_photo";
  const text = list.join(" ");
  return hasBrandName(text) || COPY_CLAIM.test(text) || /(^|[^a-z])logo([^a-z]|$)/i.test(text) ? "brand_words_on_photo" : null;
}

export async function screenListing(c = {}, { rules = LOGO, marks = true } = {}) {
  const photos = photosOf(c, { rules });
  if (!photos.length) return { clean: false, reason: "no_photo", marks: "unavailable", logo: null, words: [] };
  const dir = mkdtempSync(join(tmpdir(), "logo-"));
  try {
    for (const [i, u] of photos.entries()) {
      const w = wordsOn(u, dir);
      if (w === null) return { clean: false, reason: "photo_unread", marks: "unavailable", logo: null, words: [] };
      const why = wordsRefuse(w, { main: i === 0 });
      if (why) return { clean: false, reason: why, marks: "unavailable", logo: null, words: w.slice(0, 6) };
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
  if (!marks) return { clean: true, reason: null, marks: "not_needed", logo: null, words: [] };
  const clf = await model();
  if (!clf) return { clean: true, reason: null, marks: "unavailable", logo: null, words: [] };
  let max = 0;
  for (const u of photos) {
    try {
      const ans = await clf(u, rules.labels);
      max = Math.max(max, logoShare(ans, { rules }));
    } catch { return { clean: false, reason: "photo_unread", marks: "checked", logo: null, words: [] }; }
  }
  return max >= rules.max ? { clean: false, reason: "logo_on_photo", marks: "checked", logo: Math.round(max * 100) / 100, words: [] } : { clean: true, reason: null, marks: "checked", logo: Math.round(max * 100) / 100, words: [] };
}
