#!/usr/bin/env node
// 🖼️ One clean photo per channel post (src/lib/growth/channelCard.js; the owner, 1.12: "one clean product photo
// only — no collage of five, no photos loaded with coupons in English"). Runs on a GitHub runner (Actions →
// "Channel photos"): asks the server which items the channel engine would post next (op=channel-candidates, cron),
// reads each item's own store photos (productdetail.get: the main photo, then its gallery), and keeps the first one
// that is at least 600×600 and carries no word at all — Latin, Hebrew or Chinese letters, a price, a percent — read
// by tesseract. An item with no such photo is saved as refused, so the engine skips it. Main only saves
// (CHANNEL_PHOTOS_SAVE=1); a branch run prints what it would save.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { aeCall } from "../../api/_utils/aliexpressAffiliate.mjs";

const API = process.env.CHANNEL_API || "https://vjitiuirqfysexsxdxqx.supabase.co/functions/v1/api/store?mode=growth-engine";
export const PHOTO = Object.freeze({ minSide: 600, perItem: 6, perRun: 30, conf: 70 });

/** Pure: does what tesseract read on a photo count as words? (any real token refuses the photo) */
export function hasWords(tokens = []) {
  return (Array.isArray(tokens) ? tokens : []).some((t) => /[A-Za-z]{3,}|[֐-׿]{2,}|[一-鿿]|\d+\s?%|[$₪¥€]\s?\d|\d\s?[$₪¥€]/.test(String(t || "")));
}

/** Pure: the photos to read for an item, the main one first, unique, https only. */
export function photoList(main, gallery = [], { max = PHOTO.perItem } = {}) {
  const all = [main, ...(Array.isArray(gallery) ? gallery : [])].map((u) => String(u || "").replace(/^\/\//, "https://")).filter((u) => /^https:\/\//.test(u));
  return [...new Set(all)].slice(0, max);
}

function readPhoto(url, dir) {
  const f = join(dir, "p.img");
  try {
    execFileSync("curl", ["-sfL", "--max-time", "20", "-o", f, url]);
    const [w, h] = execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", f]).toString().trim().split(",").map(Number);
    if (!(w >= PHOTO.minSide && h >= PHOTO.minSide)) return { ok: false, reason: "too_small" };
    execFileSync("ffmpeg", ["-y", "-v", "error", "-i", f, "-frames:v", "1", `${f}.png`]);
    const tsv = execFileSync("tesseract", [`${f}.png`, "-", "-l", "eng+heb+chi_sim", "--psm", "11", "tsv"], { stdio: ["ignore", "pipe", "ignore"], timeout: 45_000 }).toString();
    const tokens = tsv.split("\n").slice(1).map((l) => l.split("\t")).filter((c) => c.length >= 12 && Number(c[10]) >= PHOTO.conf).map((c) => c[11]);
    return hasWords(tokens) ? { ok: false, reason: "words_on_photo", words: tokens.filter(Boolean).slice(0, 6) } : { ok: true };
  } catch { return { ok: false, reason: "photo_unread" }; }
}

async function main() {
  const secret = process.env.AUTOPILOT_SECRET || "";
  if (!secret) { console.error("AUTOPILOT_SECRET missing"); process.exit(2); }
  const auth = { authorization: `Bearer ${secret}` };
  const cand = await fetch(`${API}&op=channel-candidates`, { headers: auth }).then((r) => r.json());
  if (!cand?.ok) { console.log(`candidates: ${cand?.error || "unavailable"}`); return; }
  const todo = cand.items.filter((c) => !c.checked || process.env.CHANNEL_PHOTOS_RECHECK === "1").slice(0, PHOTO.perRun);
  console.log(`board ${cand.board}: ${cand.items.length} candidates, ${todo.length} to read`);
  const facts = new Map();
  for (let i = 0; i < todo.length; i += 20) {
    const ids = todo.slice(i, i + 20).map((c) => c.itemId);
    const res = await aeCall("aliexpress.affiliate.productdetail.get", { product_ids: ids.join(","), target_currency: "ILS", target_language: "EN", country: "IL", tracking_id: process.env.ALIEXPRESS_TRACKING_ID }, {}).catch(() => null);
    const list = res?.aliexpress_affiliate_productdetail_get_response?.resp_result?.result?.products?.product || [];
    for (const x of list) facts.set(String(x.product_id), photoList(x.product_main_image_url, x.product_small_image_urls?.string));
  }
  const dir = mkdtempSync(join(tmpdir(), "chphoto-"));
  const photos = {};
  try {
    for (const c of todo) {
      const list = facts.get(c.itemId) || photoList(c.image);
      let chosen = null; const why = [];
      for (const u of list) {
        const r = readPhoto(u, dir);
        if (r.ok) { chosen = u; break; }
        why.push(r.reason);
      }
      photos[c.itemId] = chosen ? { url: chosen } : { url: null, reason: why[0] || "no_photo" };
      console.log(`PHOTO ${c.itemId} ${chosen ? `clean (${list.indexOf(chosen) + 1} of ${list.length})` : `refused: ${why.join(",") || "no_photo"}`}`);
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
  if (process.env.CHANNEL_PHOTOS_SAVE !== "1") { console.log(`dry run: ${Object.values(photos).filter((p) => p.url).length} clean of ${todo.length} (main saves)`); return; }
  const saved = await fetch(`${API}&op=channel-photos`, { method: "POST", headers: { ...auth, "content-type": "application/json" }, body: JSON.stringify({ photos }) }).then((r) => r.json());
  console.log(`saved: ${JSON.stringify(saved)}`);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(String(e?.message || e)); process.exit(1); });
