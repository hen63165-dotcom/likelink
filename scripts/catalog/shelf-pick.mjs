#!/usr/bin/env node
// The trend shelf's daily choice (the owner, 30.11: "only the hottest dupes of every category, always upgrading itself,
// automatically, like the biggest influencers"). From today's look candidates (look-candidates.mjs: the look of what
// is trendy, never a brand word or a copy claim, ≥ 95% satisfaction, ≥ 300 orders), it keeps the items the shop does
// not have yet, drops any whose main photo carries words laid over it (a logo, a slogan, a size chart: OCR), takes the
// best-selling one of each look, and leaves shoes and bags out of the automatic add (a logo is likelier there; they
// stay on the candidates sheet for her eye). Prints the chosen item numbers, comma separated, for trend-finder --add.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const SHELF = Object.freeze({ perDay: 8, perLook: 1, needsHerEye: /boots|slippers|sneaker|flats|loafers|mary-janes|bag|sneakerina/ });

/** Pure: the day's picks from the candidates, the ids already on the site and the ids whose photo carries text. */
export function choose(candidates = [], { onSite = new Set(), withText = new Set(), rules = SHELF } = {}) {
  const out = [];
  const perLook = new Map();
  for (const c of [...candidates].sort((a, b) => (b.orders || 0) - (a.orders || 0))) {
    if (out.length >= rules.perDay) break;
    if (onSite.has(String(c.id)) || withText.has(String(c.id)) || rules.needsHerEye.test(String(c.look || ""))) continue;
    if ((perLook.get(c.look) || 0) >= rules.perLook) continue;
    perLook.set(c.look, (perLook.get(c.look) || 0) + 1);
    out.push(c);
  }
  return out;
}

function overlayWords(url, dir) {
  try {
    const f = join(dir, "p.img");
    execFileSync("curl", ["-sL", "--max-time", "20", "-o", f, url]);
    execFileSync("ffmpeg", ["-y", "-v", "error", "-i", f, "-frames:v", "1", `${f}.png`]);
    const tsv = execFileSync("tesseract", [`${f}.png`, "-", "-l", "eng", "--psm", "11", "tsv"], { stdio: ["ignore", "pipe", "ignore"], timeout: 30_000 }).toString();
    return tsv.split("\n").slice(1).map((l) => l.split("\t")).filter((c) => c.length >= 12 && Number(c[10]) >= 75 && /[A-Za-z]{3,}/.test(c[11] || "")).map((c) => c[11]);
  } catch { return null; }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const cands = JSON.parse(readFileSync(process.argv[2], "utf8")).picks || [];
  const kv = JSON.parse(readFileSync("public/snapshot/kv.json", "utf8"));
  const onSite = new Set((kv.keys?.["marketplace:products"] || []).map((p) => String(p.id || "").replace(/^ae-/, "")));
  const dir = mkdtempSync(join(tmpdir(), "shelf-"));
  const withText = new Set();
  for (const c of cands) {
    if (onSite.has(String(c.id))) continue;
    const words = overlayWords(c.image, dir);
    if (words === null || words.length) withText.add(String(c.id));
  }
  rmSync(dir, { recursive: true, force: true });
  const picks = choose(cands, { onSite, withText });
  writeFileSync(process.env.SHELF_OUT || "shelf-picks.json", JSON.stringify(picks, null, 1));
  console.error(`shelf: ${cands.length} candidates, ${withText.size} with words on the photo, ${picks.length} chosen: ${picks.map((p) => p.look).join(", ")}`);
  console.log(picks.map((p) => p.id).join(","));
}
