// 🔤 Which open model names a product from a Japanese title best, read fairly (5.12).
// The first reading (keyless-eval.mjs, run 47454214900) gave the instruction model a headline from
// which the product's own name had been cut (the cleaner drops short bracketed parts, and at some
// doors the name itself is the bracketed part), and it named about half of the products rightly.
// This reading gives every model the product's own name first and the whole headline second, and adds
// a model trained only to translate between Japanese and English, a less squeezed copy of the first
// model, and larger ones. A person reads the result; nothing here decides anything.
//   node scripts/radar-v3/names-eval.mjs <out dir>
// Out: names.enc, sealed to the viewing key. The log prints counts only.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { LAUNCHES, parseLaunches, storyRefusal } from "../../radar-v3/lib/hunter.js";
import { robotsAllows } from "../../src/lib/growth/israelGap.js";
import { productNameIn, sealView } from "./run.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const UA = "LikeLink2-radar/1.0 (+https://likelink2.vercel.app/radar)";
const out = process.argv[2] || "hunter-out";
const DEADLINE = Date.now() + Number(process.env.EVAL_MINUTES || 42) * 60_000;
const left = () => DEADLINE - Date.now();
const short = (e) => String(e?.message || e).replace(/\s+/g, " ").slice(0, 160);
const result = { v: 1, kind: "names-eval", at: new Date().toISOString(), log: [], rows: [] };
const say = (line) => { console.log(line); result.log.push(line); };
mkdirSync(out, { recursive: true });
const pem = readFileSync(join(ROOT, "radar-v3", "view-key.pem"), "utf8");
const keep = () => writeFileSync(join(out, "names.enc"), sealView(result, pem));

/** A headline as a person reads it: its marks and pictographs dropped, its brackets and their words kept. */
const plain = (t) => String(t || "").replace(/&#0?124;|&#x7c;/gi, "|").replace(/&[a-z]{2,8};|&#\d{1,7};/gi, " ").replace(/[！!？?☆★♪♡◎●■□▼▲※〜~]+/gu, " ").replace(/\p{Extended_Pictographic}/gu, " ").replace(/\s+/g, " ").trim().slice(0, 160);

const DOORS = ["kitan", "buntobi", "hobbywatch", "makuake", "prtimes", "iemone", "pouch", "sota"];
for (const id of DOORS) {
  const d = LAUNCHES.doors.find((x) => x.id === id);
  if (!d) continue;
  try {
    const rb = await fetch(`${d.site}/robots.txt`, { headers: { "user-agent": UA, accept: "text/plain" }, signal: AbortSignal.timeout(12_000) });
    const rules = rb.status === 200 ? await rb.text() : "";
    if (/^\s*<(?:!doctype\s+html|html)[\s>]/i.test(rules) || !robotsAllows(rb.status, rules, d.feed)) continue;
    const r = await fetch(`${d.site}${d.feed}`, { headers: { "user-agent": UA, accept: "application/rss+xml, application/atom+xml, application/xml, text/xml" }, signal: AbortSignal.timeout(20_000) });
    if (r.status !== 200) continue;
    let n = 0;
    for (const e of parseLaunches(await r.text(), new Date().toISOString().slice(0, 10))) {
      if (n >= Number(process.env.EVAL_PER || 7)) break;
      if (!/[぀-ヿ一-鿿]/.test(e.title) || (d.match && !d.match.test(e.title)) || storyRefusal(e.title)) continue;
      result.rows.push({ door: id, title: e.title, own: productNameIn(e.title), plain: plain(e.title), names: {} });
      n++;
    }
  } catch { /* the door stays unread */ }
}
const rows = result.rows;
say(`names-eval: ${rows.length} titles from ${new Set(rows.map((t) => t.door)).size} doors · with the product's own name in brackets ${rows.filter((r) => r.own).length}`);
keep();

const SYSTEM = [
  "You are given a product's own name and a news headline about it, written in Japanese. Answer with the English words a shopper would type into an online store to find that kind of object.",
  "Rules: 2 to 5 plain lowercase English words. Say what the object is (its kind) and its one distinctive feature. Translate; never invent. Never a brand, a company, a character or a shop name. Never a sentence. Answer with the words only.",
  "Examples:",
  "Name: すわるカエル ミニフィギュア\nHeadline: すみっこに座るカエルのミニフィギュアがカプセルトイで登場\nAnswer: sitting frog mini figure",
  "Name: 恐竜たまごバスボール\nHeadline: 光る恐竜のたまご型バスボールが新発売\nAnswer: glowing dinosaur egg bath bomb",
  "Name: 食パンけしごむ\nHeadline: 消しゴムになった食パンがかわいい\nAnswer: bread shaped eraser",
  "Name: くまのクリップ式ペンホルダー\nHeadline: ノートに挟めるクリップ式のペンホルダー\nAnswer: bear clip pen holder",
].join("\n");
const tidy = (s) => String(s || "").replace(/<think>[\s\S]*?<\/think>/g, " ").trim().split("\n")[0].toLowerCase().replace(/^answer:\s*/, "").replace(/^[^a-z0-9]+/, "").replace(/[^a-z0-9' -]+/g, " ").replace(/\s+/g, " ").trim().split(" ").slice(0, 7).join(" ");
const userOf = (r) => `Name: ${r.own || "-"}\nHeadline: ${r.plain}\nAnswer:`;

const CANDIDATES = [
  // A model trained only to translate between Japanese and English: the name alone, and the headline alone.
  { id: "lfm2-enjp-mt", model: "onnx-community/LFM2-350M-ENJP-MT-ONNX", dtypes: ["q8", "fp32", "q4"], translate: true },
  // The first reading's model again with the fair question, and a less squeezed copy of it.
  { id: "qwen2.5-1.5b-q4", model: "onnx-community/Qwen2.5-1.5B-Instruct", dtypes: ["q4"] },
  { id: "qwen2.5-1.5b-q8", model: "onnx-community/Qwen2.5-1.5B-Instruct", dtypes: ["q8", "int8", "fp16"] },
  { id: "qwen3-1.7b", model: "onnx-community/Qwen3-1.7B-ONNX", dtypes: ["q4", "q8", "q4f16"], noThink: true },
  { id: "gemma-3-1b", model: "onnx-community/gemma-3-1b-it-ONNX", dtypes: ["q4", "q8", "fp32"], noSystem: true },
  { id: "qwen3-4b", model: "onnx-community/Qwen3-4B-ONNX", dtypes: ["q4", "q4f16"], noThink: true, max: 30 },
  { id: "phi-3.5-mini", model: "onnx-community/Phi-3.5-mini-instruct-onnx-web", dtypes: ["q4", "q4f16"], max: 24 },
];

let lib = null;
try { lib = await import("@huggingface/transformers"); lib.env.allowLocalModels = false; } catch (e) { say(`the open models' library is not on this runner: ${short(e)}`); }
for (const c of lib ? CANDIDATES : []) {
  if (left() < 6 * 60_000) { say(`${c.id}: not tried (the reading's time is nearly over)`); continue; }
  let gen = null;
  let used = null;
  const t0 = Date.now();
  for (const dtype of c.dtypes) {
    try { gen = await lib.pipeline("text-generation", c.model, { dtype }); used = dtype; break; } catch (e) { say(`${c.id} (${dtype}) did not load: ${short(e)}`); }
  }
  if (!gen) continue;
  const loadS = Math.round((Date.now() - t0) / 1000);
  let ok = 0;
  let failed = 0;
  const t1 = Date.now();
  const ask = async (messages, n) => {
    const o = await gen(messages, { max_new_tokens: n, do_sample: false });
    const last = o?.[0]?.generated_text;
    return String(Array.isArray(last) ? last.at(-1)?.content : last || "");
  };
  for (const r of rows.slice(0, c.max || 48)) {
    if (left() < 4 * 60_000 || Date.now() - t1 > 8 * 60_000) break;
    try {
      if (c.translate) {
        const sys = { role: "system", content: "Translate to English." };
        const own = r.own ? (await ask([sys, { role: "user", content: r.own }], 24)).split("\n")[0].trim().slice(0, 120) : null;
        const whole = (await ask([sys, { role: "user", content: r.plain }], 60)).split("\n")[0].trim().slice(0, 200);
        r.names[c.id] = { own, whole };
      } else {
        const user = `${userOf(r)}${c.noThink ? " /no_think" : ""}`;
        const messages = c.noSystem ? [{ role: "user", content: `${SYSTEM}\n\n${user}` }] : [{ role: "system", content: SYSTEM }, { role: "user", content: user }];
        r.names[c.id] = tidy(await ask(messages, c.noThink ? 40 : 16));
      }
      if (r.names[c.id]) ok++;
    } catch (e) { r.names[c.id] = null; if (++failed === 1) say(`${c.id} could not write one: ${short(e)}`); if (failed >= 3 && !ok) break; }
  }
  try { await gen.dispose?.(); } catch { /* freed with the process */ }
  say(`${c.id} (${used}): loaded in ${loadS} s · named ${ok} titles in ${Math.round((Date.now() - t1) / 1000)} s${failed ? ` · failed ${failed}` : ""}`);
  keep();
}
keep();
console.log("names-eval: kept names.enc (encrypted)");
