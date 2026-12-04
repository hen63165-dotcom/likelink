// 👁️ The eye on the runner (radar-v3/lib/eye.js): the open picture model's two halves through
// transformers.js on the runner's CPU (CLIP ViT-B/16, OpenAI's open weights: no key, nothing paid), a polite reader of
// pictures (each host's own robots.txt first, pictures only, a size limit), and small copies for the
// owner's eyes that live only inside the encrypted view.
import { EYE, WOW_LABELS, WOW_TEMPLATES, unitVec } from "../../radar-v3/lib/eye.js";
import { robotsAllows } from "../../src/lib/growth/israelGap.js";

const UA = "LikeLink2-radar/1.0 (+https://likelink2.vercel.app/radar)";
const MAX_BYTES = 8_000_000;

/** The store CDN's own small size of a listing photo (the radar reads the same size). */
export const storeThumb = (url) => {
  const u = String(url || "").trim().replace(/^\/\//, "https://").replace(/^http:/, "https:");
  return /\.(jpe?g|png|webp)$/i.test(u) && !/_\d+x\d+\.\w+$/.test(u) ? `${u}_350x350.jpg` : u;
};
/** Only the store's own picture hosts are ever asked for a listing photo. */
export const isStorePhoto = (url) => /^https:\/\/[a-z0-9-]+\.(?:alicdn\.com|aliexpress-media\.com)\//i.test(String(url || ""));

/**
 * The picture a page names as its own (og:image, else twitter:image), as an absolute https address, or
 * null. Only the page's own statement is read; nothing is guessed from its body.
 */
export function ogImage(html = "", link = "") {
  const head = String(html || "").slice(0, 300_000);
  for (const key of ["og:image:secure_url", "og:image", "twitter:image"]) {
    const tag = new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]*>`, "i").exec(head)?.[0];
    const raw = tag ? /\bcontent=["']([^"']+)["']/i.exec(tag)?.[1] : null;
    if (!raw) continue;
    try {
      const u = new URL(raw.replace(/&amp;|&#0?38;/g, "&"), link);
      if (u.protocol === "https:" && !/gravatar|avatar|logo|favicon|sprite/i.test(u.pathname)) return u.href;
    } catch { /* not an address */ }
  }
  return null;
}

/**
 * The model as functions, or null when it is not on this runner:
 *   picture(url) → { v, vs, bytes }   (v: a unit vector; vs: the whole picture and its centre; bytes: as read)
 *   pageImage(link) → the picture a story's own page names as its own
 *   texts([..])  → unit vectors
 *   small(bytes) → a small JPEG as base64 (for the encrypted view), or null
 */
export async function loadEye({ fetchImpl = globalThis.fetch, model = EYE.model, log = () => {} } = {}) {
  let lib;
  try { lib = await import("@huggingface/transformers"); } catch { return null; }
  const { AutoProcessor, AutoTokenizer, CLIPTextModelWithProjection, CLIPVisionModelWithProjection, RawImage, env } = lib;
  env.allowLocalModels = false;
  let processor, vision, tokenizer, text;
  try {
    processor = await AutoProcessor.from_pretrained(model);
    vision = await CLIPVisionModelWithProjection.from_pretrained(model, { dtype: "fp32" });
    tokenizer = await AutoTokenizer.from_pretrained(model);
    text = await CLIPTextModelWithProjection.from_pretrained(model, { dtype: "fp32" });
  } catch (e) { log(`eye: the picture model did not load (${String(e?.message || e).slice(0, 80)})`); return null; }
  let sharp = null;
  try { sharp = (await import("sharp")).default; } catch { sharp = null; }

  const robots = new Map();
  const allowed = async (url) => {
    const u = new URL(url);
    if (isStorePhoto(url)) return true; // the store's own CDN, the address its API handed us
    if (!robots.has(u.origin)) {
      let ok = false;
      try {
        const r = await fetchImpl(`${u.origin}/robots.txt`, { headers: { "user-agent": UA, accept: "text/plain" }, signal: AbortSignal.timeout(10_000) });
        const body = r.status === 200 ? await r.text() : "";
        ok = !/^\s*<(?:!doctype\s+html|html)[\s>]/i.test(body) && (r.status === 200 || r.status === 404) ? (p) => robotsAllows(r.status, body, p) : false;
      } catch { ok = false; }
      robots.set(u.origin, ok);
    }
    const rule = robots.get(u.origin);
    return typeof rule === "function" ? rule(u.pathname + u.search) : false;
  };

  // A story's own page, read once for the picture it names as its own: its site's robots.txt first,
  // one polite request, and nothing of the page is kept but that one address.
  const pageImage = async (link) => {
    if (!/^https:\/\//.test(String(link || ""))) throw new Error("not_https");
    if (!(await allowed(link))) throw new Error("closed_by_its_rules");
    const res = await fetchImpl(link, { headers: { "user-agent": UA, accept: "text/html" }, signal: AbortSignal.timeout(15_000) });
    if (!res.ok) throw new Error(`http_${res.status}`);
    if (!/text\/html|xhtml/.test(res.headers.get("content-type") || "")) throw new Error("not_a_page");
    const img = ogImage(await res.text(), link);
    if (!img) throw new Error("no_picture_named");
    return img;
  };

  const picture = async (url) => {
    if (!/^https:\/\//.test(String(url || ""))) throw new Error("not_https");
    if (!(await allowed(url))) throw new Error("closed_by_its_rules");
    const res = await fetchImpl(url, { headers: { "user-agent": UA, accept: "image/*" }, signal: AbortSignal.timeout(15_000) });
    if (!res.ok) throw new Error(`http_${res.status}`);
    if (!/^image\//.test(res.headers.get("content-type") || "")) throw new Error("not_a_picture");
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (!bytes.length || bytes.length > MAX_BYTES) throw new Error("size");
    const image = await RawImage.fromBlob(new Blob([bytes]));
    if (image.width < 64 || image.height < 64) throw new Error("too_small");
    const read = async (img) => unitVec(Array.from((await vision(await processor(img))).image_embeds.data));
    const vs = [await read(image)];
    // The centre of the picture, read on its own: a caption or a frame around the thing moves the whole
    // picture's vector; the centre keeps the thing.
    if (sharp) {
      try {
        const w = Math.round(image.width * EYE.crop);
        const h = Math.round(image.height * EYE.crop);
        const cut = await sharp(Buffer.from(bytes)).extract({ left: Math.round((image.width - w) / 2), top: Math.round((image.height - h) / 2), width: w, height: h }).jpeg().toBuffer();
        vs.push(await read(await RawImage.fromBlob(new Blob([cut]))));
      } catch { /* the whole picture alone */ }
    }
    return { v: vs[0], vs, bytes };
  };

  const texts = async (list) => {
    const out = [];
    for (let i = 0; i < list.length; i += 32) {
      const inputs = tokenizer(list.slice(i, i + 32), { padding: "max_length", truncation: true });
      const { text_embeds } = await text(inputs);
      for (const v of text_embeds.tolist()) out.push(unitVec(v));
    }
    return out;
  };

  const small = async (bytes) => {
    if (!sharp || !bytes?.length) return null;
    try { return (await sharp(Buffer.from(bytes)).resize(EYE.thumb, EYE.thumb, { fit: "inside" }).flatten({ background: "#ffffff" }).jpeg({ quality: 55 }).toBuffer()).toString("base64"); } catch { return null; }
  };

  return { picture, pageImage, texts, small, model };
}

/** One description through every template, averaged: the label's vector. */
export async function labelVectors(eye, labels = WOW_LABELS, templates = WOW_TEMPLATES) {
  const flat = labels.flatMap((l) => templates.map((t) => t.replace("{}", l.text)));
  const vecs = await eye.texts(flat);
  return labels.map((l, k) => {
    const mine = vecs.slice(k * templates.length, (k + 1) * templates.length);
    return { ...l, v: unitVec(mine[0].map((_, d) => mine.reduce((t, v) => t + v[d], 0) / mine.length)) };
  });
}
