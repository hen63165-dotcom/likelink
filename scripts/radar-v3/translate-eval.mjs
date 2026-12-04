// 🔬 Which open translation model reads a Japanese press title best? (the hunter's own names, 4.12)
// The first real runs showed the radar's translation model weak on headlines: "The high-cheese, crushed
// grapes became a cute marker charm" for animals making a peace sign. A wrong name is a wrong question,
// so the model is chosen by a reading, not by habit: real titles from the hunter's own Japanese doors,
// each read by every candidate, whole and by the product's own name where the title carries one in
// brackets or quotes. A person reads the results; nothing here decides anything.
//   node scripts/radar-v3/translate-eval.mjs <out dir>      (a working branch, a [probe] commit)
// Out: eval.enc, sealed to the viewing key like the morning's view. The log prints counts only.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { LAUNCHES, parseLaunches } from "../../radar-v3/lib/hunter.js";
import { robotsAllows } from "../../src/lib/growth/israelGap.js";
import { cleanForeign, productNameIn, sealView } from "./run.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const UA = "LikeLink2-radar/1.0 (+https://likelink2.vercel.app/radar)";
const out = process.argv[2] || "hunter-out";
const DOORS = ["kitan", "buntobi", "pouch", "iemone", "sota", "hobbywatch", "makuake", "rocketnews24"];
const PER = Number(process.env.EVAL_PER || 8);

const titles = [];
for (const id of DOORS) {
  const d = LAUNCHES.doors.find((x) => x.id === id);
  if (!d) continue;
  try {
    const rb = await fetch(`${d.site}/robots.txt`, { headers: { "user-agent": UA, accept: "text/plain" }, signal: AbortSignal.timeout(12_000) });
    const rules = rb.status === 200 ? await rb.text() : "";
    if (/^\s*<(?:!doctype\s+html|html)[\s>]/i.test(rules) || !robotsAllows(rb.status, rules, d.feed)) continue;
    const r = await fetch(`${d.site}${d.feed}`, { headers: { "user-agent": UA, accept: "application/rss+xml, application/atom+xml, application/xml, text/xml" }, signal: AbortSignal.timeout(20_000) });
    if (r.status !== 200) continue;
    for (const e of parseLaunches(await r.text(), new Date().toISOString().slice(0, 10)).slice(0, PER)) if (/[぀-ヿ一-鿿]/.test(e.title)) titles.push({ door: id, title: e.title });
  } catch { /* the door stays unread */ }
}
console.log(`translate-eval: ${titles.length} titles from ${new Set(titles.map((t) => t.door)).size} doors`);

const { pipeline, env } = await import("@huggingface/transformers");
env.allowLocalModels = false;
const CANDIDATES = [
  { id: "nllb-600m", load: () => pipeline("translation", "Xenova/nllb-200-distilled-600M", { dtype: "q8" }), run: (t, text) => t(text, { src_lang: "jpn_Jpan", tgt_lang: "eng_Latn", max_new_tokens: 48, no_repeat_ngram_size: 3 }) },
  { id: "opus-mt-ja-en", load: () => pipeline("translation", "Xenova/opus-mt-ja-en", { dtype: "q8" }), run: (t, text) => t(text, { max_new_tokens: 48, no_repeat_ngram_size: 3 }) },
  { id: "opus-mt-ja-en-fp32", load: () => pipeline("translation", "Xenova/opus-mt-ja-en", { dtype: "fp32" }), run: (t, text) => t(text, { max_new_tokens: 48, no_repeat_ngram_size: 3 }) },
  { id: "m2m100-418m", load: () => pipeline("translation", "Xenova/m2m100_418M", { dtype: "q8" }), run: (t, text) => t(text, { src_lang: "ja", tgt_lang: "en", max_new_tokens: 48, no_repeat_ngram_size: 3 }) },
];
const rows = titles.map((t) => ({ ...t, cleaned: cleanForeign(t.title), own: productNameIn(t.title), by: {} }));
const loaded = [];
for (const c of CANDIDATES) {
  let t = null;
  const t0 = Date.now();
  try { t = await c.load(); } catch (e) { console.log(`translate-eval: ${c.id} did not load (${String(e?.message || e).slice(0, 80)})`); continue; }
  let ok = 0;
  for (const r of rows) {
    const one = async (text) => { if (!text) return null; try { const o = await c.run(t, text); return String((Array.isArray(o) ? o[0] : o)?.translation_text || ""); } catch { return null; } };
    r.by[c.id] = { whole: await one(r.cleaned), own: await one(r.own) };
    if (r.by[c.id].whole) ok++;
  }
  loaded.push(c.id);
  console.log(`translate-eval: ${c.id}: read ${ok} of ${rows.length} titles in ${Math.round((Date.now() - t0) / 1000)} s`);
}
mkdirSync(out, { recursive: true });
writeFileSync(join(out, "eval.enc"), sealView({ v: 1, kind: "translate-eval", at: new Date().toISOString(), models: loaded, rows }, readFileSync(join(ROOT, "radar-v3", "view-key.pem"), "utf8")));
console.log("translate-eval: kept eval.enc (encrypted)");
