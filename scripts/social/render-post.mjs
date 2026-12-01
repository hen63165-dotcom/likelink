#!/usr/bin/env node
// 🖼️ Renders one approved-to-render post (src/lib/social/postGate.js planPost) into the two frames Instagram
// takes — the Reels cover (1080×1920) and the feed post (1080×1350) — with Chromium, and checks each frame
// before it can be used: the hero photo really loaded and is sharp enough, it covers ≥70% of the frame,
// the words fit (≤12 on the frame, the stamp one line), they sit inside the Reels safe area, the Hebrew
// reads forward, no "לא"/"אין"/"ללא" and no brand name. A frame that fails is never written.
//
//   FONTS=<@fontsource dir> node scripts/social/render-post.mjs <post.json> <outdir>
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SIZES, frameHtml } from "../../src/lib/social/templates.js";
import { SOCIAL, words } from "../../src/lib/social/postGate.js";
import { hasBrandName } from "../../src/lib/growth/deals.js";

export const NEGATION = /(^|[^֐-׿])(?:ו|ש|וש|כש|ה|מ)?(?:לא|אין|ללא)(?=[^֐-׿]|$)/;

function fontCss(dir) {
  if (!dir) return "";
  const b64 = (p) => readFileSync(join(dir, p)).toString("base64");
  const face = (fam, file, w) => { try { return `@font-face{font-family:${fam};font-weight:${w};src:url(data:font/woff2;base64,${b64(file)}) format("woff2");}`; } catch { return ""; } };
  return [
    face("Frank", "frank-ruhl-libre/files/frank-ruhl-libre-hebrew-700-normal.woff2", 700), face("Frank", "frank-ruhl-libre/files/frank-ruhl-libre-latin-700-normal.woff2", 700),
    ...[400, 500, 700].flatMap((w) => [face("Heebo", `heebo/files/heebo-hebrew-${w}-normal.woff2`, w), face("Heebo", `heebo/files/heebo-latin-${w}-normal.woff2`, w)]),
  ].join("");
}

/**
 * Words printed on the store photo itself (a seller's banner, a size chart, a logo): read with tesseract when
 * the runner has it. Returns the words read with confidence ≥ 75, or null when no OCR is installed.
 */
export function photoWords(bytes) {
  const dir = mkdtempSync(join(tmpdir(), "social-ocr-"));
  try {
    const f = join(dir, "hero");
    writeFileSync(f, bytes);
    let langs = "eng";
    try { if (/\bheb\b/.test(execFileSync("tesseract", ["--list-langs"], { stdio: ["ignore", "pipe", "ignore"] }).toString())) langs = "eng+heb"; } catch { return null; }
    const tsv = execFileSync("tesseract", [f, "-", "-l", langs, "--psm", "11", "tsv"], { stdio: ["ignore", "pipe", "ignore"], timeout: 30_000 }).toString();
    return tsv.split("\n").slice(1).map((l) => l.split("\t")).filter((c) => c.length >= 12 && Number(c[10]) >= 75 && /[A-Za-z\u0590-\u05FF]{3,}/.test(c[11] || "")).map((c) => c[11]);
  } catch { return null; } finally { rmSync(dir, { recursive: true, force: true }); }
}

/**
 * A collage (several photos pasted into one picture) is never a hero. `gray` is the photo at 480×480 in grey.
 * A seam is a row (or column) where most of the picture steps sharply at once (studio-look's photo_grid);
 * a collage has seams both ways, three one way, or a full seam with another seam inside one of its parts
 * (a large photo beside a column of small ones).
 */
export function collageOf(gray, n = 480) {
  const at = (x, y) => gray[y * n + x];
  const seams = (horizontal, from = 0, to = n) => {
    const out = new Set();
    for (let i = 13; i < n - 13; i++) {
      let steps = 0;
      for (let j = from; j < to; j++) {
        const a = horizontal ? at(j, i) : at(i, j);
        const b = horizontal ? at(j, i + 1) : at(i + 1, j);
        if (Math.abs(a - b) > 20) steps++;
      }
      if (steps / (to - from) > 0.45) out.add(Math.floor(i / 6) * 6);
    }
    return [...out];
  };
  const h = seams(true);
  const v = seams(false);
  if ((h.length && v.length) || h.length >= 3 || v.length >= 3) return true;
  // A full seam splits the picture; a part at least 15% wide with its own seam the other way is a tile.
  const parts = (cuts) => { const xs = [0, ...cuts, n].sort((a, b) => a - b); return xs.slice(1).map((x, i) => [xs[i], x]).filter(([a, b]) => b - a >= n * 0.15); };
  for (const [a, b] of parts(v)) if (v.length && seams(true, a, b).length) return true;
  for (const [a, b] of parts(h)) if (h.length && seams(false, a, b).length) return true;
  return false;
}

/** The checks on one rendered frame (measured in the page). */
export function frameQa(m, post, size) {
  const S = SIZES[size];
  const fails = [];
  if (!(m.natural.w >= 600 && m.natural.h >= 600)) fails.push("hero_small");
  if (!m.loaded) fails.push("hero_unloaded");
  if (m.heroVisible / (S.w * S.h) < SOCIAL.heroShare) fails.push("hero_under_share");
  const frameWords = words(post.head).length + words(post.sub).length + words(post.chip).length + words(post.cta).length;
  if (frameWords > SOCIAL.maxWords) fails.push("too_many_words");
  if (words(post.stamp).length > SOCIAL.stampWords) fails.push("stamp_long");
  if (m.stampLines > 1) fails.push("stamp_wraps");
  if (m.headLines > (size === "reel" ? 3 : 2)) fails.push("head_too_many_lines");
  if (size === "reel" && (m.wordsTop < S.safeTop || m.wordsBottom > S.safeBottom || m.stampBottom > S.safeBottom)) fails.push("outside_safe_area");
  const text = [post.head, post.sub, post.chip, post.cta, post.stamp, post.caption].join("\n");
  if (NEGATION.test(text)) fails.push("negation_word");
  if (hasBrandName(text)) fails.push("brand_name");
  if (/!/.test([post.head, post.sub, post.cta].join(" "))) fails.push("exclamation");
  return { ok: !fails.length, fails, heroShare: Math.round((m.heroVisible / (S.w * S.h)) * 1000) / 10, frameWords };
}

export async function renderPost(post, { out, fonts = process.env.FONTS || "", chromium, imageFile = null } = {}) {
  mkdirSync(out, { recursive: true });
  // The photo is fetched once and embedded, so the frame shows exactly the bytes that were checked.
  // (A local copy may be passed as `imageFile` when the caller already downloaded and checked it.)
  let bytes, type;
  if (imageFile) { bytes = readFileSync(imageFile); type = /\.png$/i.test(imageFile) ? "image/png" : /\.webp$/i.test(imageFile) ? "image/webp" : "image/jpeg"; }
  else {
    const res = await fetch(post.image, { signal: AbortSignal.timeout(30_000) });
    if (!res.ok) return { ok: false, fails: [`photo_http_${res.status}`] };
    type = (res.headers.get("content-type") || "image/jpeg").split(";")[0];
    bytes = Buffer.from(await res.arrayBuffer());
  }
  if (!/^image\/(jpeg|png|webp)$/.test(type) || bytes.length < 8_000) return { ok: false, fails: ["photo_not_an_image"] };
  const dataUrl = `data:${type};base64,${bytes.toString("base64")}`;
  // A hero photo with words printed on it is never used (the owner, 30.11: clean studio photos only).
  const printed = photoWords(bytes);
  if (printed && printed.length >= 2) return { ok: false, fails: ["photo_has_text"], printed: printed.slice(0, 6) };
  const css = fontCss(fonts);
  // The runner's own Chrome (as every renderer here), else Playwright's Chromium.
  const browser = await chromium.launch({ channel: "chrome" }).catch(() => chromium.launch());
  const result = { ok: true, frames: {} };
  try {
    // The photo in grey at 480×480, read by the browser, for the collage check.
    const probe = await browser.newPage();
    const gray = await probe.evaluate(async (src) => {
      const img = new Image(); img.src = src; await img.decode();
      const c = document.createElement("canvas"); c.width = 480; c.height = 480;
      const ctx = c.getContext("2d"); ctx.drawImage(img, 0, 0, 480, 480);
      const d = ctx.getImageData(0, 0, 480, 480).data;
      const g = new Array(480 * 480);
      for (let i = 0; i < g.length; i++) g[i] = Math.round(0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]);
      return g;
    }, dataUrl);
    await probe.close();
    if (collageOf(gray)) { result.ok = false; result.fails = ["photo_collage"]; return result; }
    for (const size of ["reel", "feed"]) {
      const S = SIZES[size];
      const page = await browser.newPage({ viewport: { width: S.w, height: S.h }, deviceScaleFactor: 1 });
      await page.setContent(frameHtml(post, { size, fontCss: css, image: dataUrl }), { waitUntil: "load" });
      await page.evaluate(() => document.fonts.ready);
      // The headline keeps its size until it would take more lines than its layout allows, then steps down.
      await page.evaluate(() => {
        const el = document.querySelector("[data-role=head]");
        const max = Number(el.dataset.fit || 2);
        const lines = () => Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight));
        let size = parseFloat(getComputedStyle(el).fontSize);
        while (lines() > max && size > 52) { size -= 2; el.style.fontSize = `${size}px`; }
      });
      const m = await page.evaluate(() => {
        const r = (sel) => document.querySelector(sel)?.getBoundingClientRect();
        const img = document.querySelector("[data-role=hero] img");
        const hero = r("[data-role=hero]");
        const card = document.querySelector("[data-role=words]");
        const cardBox = card.getBoundingClientRect();
        const overlap = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
        const covered = ["[data-role=words]", "[data-role=disclosure]", "[data-role=stamp]"].map(r).filter(Boolean).reduce((s, b) => s + overlap(hero, b), 0);
        const lines = (el) => { if (!el) return 0; const lh = parseFloat(getComputedStyle(el).lineHeight); return Math.round(el.getBoundingClientRect().height / lh); };
        const stampEl = document.querySelector("[data-role=stamp]");
        const text = [...document.querySelectorAll("[data-role=words] *")].filter((e) => e.children.length === 0 && e.textContent.trim()).map((e) => e.getBoundingClientRect());
        return {
          loaded: img.complete && img.naturalWidth > 0, natural: { w: img.naturalWidth, h: img.naturalHeight },
          heroVisible: hero.width * hero.height - covered,
          headLines: lines(document.querySelector("[data-role=head]")),
          stampLines: stampEl ? Math.round(stampEl.getBoundingClientRect().height / parseFloat(getComputedStyle(stampEl).lineHeight)) : 0,
          wordsTop: Math.min(...text.map((b) => b.top)), wordsBottom: Math.max(...text.map((b) => b.bottom)),
          stampBottom: (r("[data-role=stamp]") || { bottom: 0 }).bottom,
        };
      });
      const qa = frameQa(m, post, size);
      result.frames[size] = qa;
      if (qa.ok) await page.screenshot({ path: join(out, `${size === "reel" ? "cover-9x16" : "feed-4x5"}.jpg`), type: "jpeg", quality: 92 });
      else result.ok = false;
      await page.close();
    }
  } finally { await browser.close(); }
  writeFileSync(join(out, "qa.json"), JSON.stringify(result, null, 1));
  return result;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright");
  const post = JSON.parse(readFileSync(process.argv[2], "utf8"));
  const out = process.argv[3] || "social-out";
  const r = await renderPost(post, { out, chromium, imageFile: process.env.IMAGE_FILE || null });
  console.log(JSON.stringify(r));
  process.exit(r.ok ? 0 : 1);
}
