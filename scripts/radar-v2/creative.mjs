// 🎬 Radar V2's daily creative package, rendered on a GitHub runner (never in a Vercel or Supabase function).
// 1. Facts, verified here first: the existing radar's public root recomputed from its books (SHA-256) and its
//    Ed25519 signature checked with the pinned key; the Bitcoin anchor's block hash compared with mempool.space;
//    V2's chain recomputed from the public rows (src/lib/v2/verify.js) once a day is sealed.
// 2. The template per kind: the function's bandit chooses (POST /api/v2/creative/plan, main only).
// 3. The package (radar-v2/lib/creative.js) and its text gate; a refused package stops here.
// 4. A natural Hebrew voice (edge-tts, he-IL-HilaNeural, free), frames drawn by Chromium in RTL (so Hebrew is
//    never reversed and the font is the site's own), FFmpeg for the 9:16 reel, six 1080×1350 carousel slides.
// 5. The measured gate: format, length, OCR of every frame (Hebrew read forward, never backward), spelling
//    (hunspell he_IL + the skill's word list), six slides. Only a package that passes is uploaded.
// 6. Main only: the files on the `v2-creative` pre-release and the package in her approval queue (ingest).
//    Any other branch writes to `v2-creative-preview` and never reaches the queue.
// No music is made or added (the owner, 27.11): the reel carries the voice only; the trending sound is picked in
// the app at posting time. Run: node scripts/radar-v2/creative.mjs  (BOARD_FILE=… NO_TTS=1 for a local check).
import { createHash, createPublicKey, verify as edVerify } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { CREATIVE, buildPackage, creativeFacts, creativeQa, estimateSeconds, forcedFormat, ocrVerdict, withoutVoiceLabel } from "../../radar-v2/lib/creative.js";
import { V2 } from "../../radar-v2/lib/config.js";
import { loadRows, verifyRows } from "../../src/lib/v2/verify.js";
import { verifyBundle } from "./verify-bundle.mjs";
import { disguiseFilter, openToFile, sayAs, voiceConfig } from "./voice.mjs";

const FN = "https://vjitiuirqfysexsxdxqx.supabase.co/functions/v1/radar-v2";
const CLOUD = { url: "https://vjitiuirqfysexsxdxqx.supabase.co", anonKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZqaXRpdWlycWZ5c2V4c3hkeHF4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTIxODA4NDgsImV4cCI6MjEwNzc1Njg0OH0.zjxyDbAQggiFAUwlldvcDFoL8Sae5hyhqXITZLclD4Y" };
const BOARD_URL = "https://hen63165-dotcom.github.io/likelink/radar/board.json";
const REPO = "hen63165-dotcom/likelink";
const OUT = resolve(process.env.CREATIVE_OUT || "creative-out");
const MAIN = process.env.CREATIVE_PUBLISH === "main";
const TAG = MAIN ? "v2-creative" : "v2-creative-preview";
const VOICE = "he-IL-HilaNeural";
const FPS = 30;
const israelDay = (now = Date.now()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(new Date(now));
const sha = (b) => createHash("sha256").update(b).digest("hex");
const log = (...a) => console.log(...a);
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024, ...opts });

async function getJson(url, init) {
  const r = await fetch(url, { ...init, signal: AbortSignal.timeout(30_000) });
  if (!r.ok) throw new Error(`${new URL(url).host} ${r.status}`);
  return r.json();
}

/* ------------------------------------------------------------------------------ 1. the facts, verified here */

const ED_SPKI = Buffer.from("302a300506032b6570032100", "hex");
export function v1Checks(board, keyFile = "public/radar-key.json") {
  const L = board?.ledger || {};
  const rootOk = typeof L.text === "string" && /^[0-9a-f]{64}$/.test(String(L.sha256)) && sha(L.text) === L.sha256;
  let sigOk = false;
  try {
    const key = JSON.parse(readFileSync(keyFile, "utf8"));
    if (L.sig?.kid === key.kid && L.sig?.b64) {
      const pub = createPublicKey({ key: Buffer.concat([ED_SPKI, Buffer.from(key.pub, "base64")]), format: "der", type: "spki" });
      sigOk = edVerify(null, Buffer.from(`likelink2-radar|root|v1|${L.d}|${L.sha256}`), pub, Buffer.from(L.sig.b64, "base64"));
    }
  } catch { sigOk = false; }
  return { rootOk, sigOk };
}

async function anchorOk(board) {
  const a = board?.anchors?.list?.[0];
  if (!a?.height || !/^[0-9a-f]{64}$/.test(String(a.block || ""))) return false;
  try {
    const r = await fetch(`https://mempool.space/api/block-height/${Number(a.height)}`, { signal: AbortSignal.timeout(20_000) });
    return r.ok && (await r.text()).trim() === a.block;
  } catch { return false; }
}

async function v2Checks() {
  try {
    const pulse = await getJson(`${FN}/api/v2/pulse`);
    if (!(Number(pulse?.sealedDays) > 0)) return { pulse, ok: false };
    const { rows, keyText } = await loadRows(CLOUD);
    const v = await verifyRows(rows, keyText);
    return { pulse, ok: v.chain.state === "OK" && v.sig.state === "OK" && v.latest?.root === pulse.latest?.root };
  } catch (e) {
    log("v2 checks:", String(e.message || e).slice(0, 80));
    return { pulse: null, ok: false };
  }
}

/**
 * The newest graded V2 claim that hit (growth) and the newest trap that held, each used only when its offline proof
 * bundle verified here with the same zero-dependency checker anyone runs (scripts/radar-v2/verify-bundle.mjs).
 */
export async function v2GradedFacts(pulse, today, { fetchImpl = fetch, maxDays = 12 } = {}) {
  const out = {};
  if (!(Number(pulse?.sealedDays) > 0) || !pulse.latest?.d) return out;
  const add = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
  for (let k = 0, d = add(today, -3); k < maxDays && d >= String(pulse.first || d); k++, d = add(d, -1)) {
    let list = [];
    try { const r = await fetchImpl(`${FN}/api/v2/proofs/${d}`, { signal: AbortSignal.timeout(20_000) }); list = r.ok ? ((await r.json())?.claims || []) : []; } catch { list = []; }
    for (const [key, kind] of [["hit", "g"], ["trap", "t"]]) {
      if (out[key]) continue;
      // A gold envelope that hit comes first (its receipt after its 14 days), then any V2 hit of the day.
      const c = (kind === "g" ? list.find((x) => x.contender === "v2" && x.kind === "g" && x.gold === true && x.result === "HIT") : null)
        || list.find((x) => x.contender === "v2" && x.kind === kind && x.result === "HIT");
      if (!c) continue;
      try {
        const b = await (await fetchImpl(`${FN}/api/v2/proof/${d}/${c.i}`, { signal: AbortSignal.timeout(20_000) })).json();
        const v = verifyBundle(b);
        if (v.ok && Number.isFinite(Number(b.grade?.pct))) out[key] = { ok: true, d, h: Number(c.h), pct: Number(b.grade.pct), line: V2.growLine[Number(c.h)], graded: b.grade.graded_on, ...(c.gold === true ? { gold: true } : {}), ...(kind === "g" ? receiptFacts(b, c, list, d) : {}) };
        log(`v2 ${key} ${d} #${c.i}: bundle ${v.ok ? "verified" : `REFUSED (${v.steps.filter((x) => !x.ok).map((x) => x.step).join(",")})`}`);
      } catch (e) { log(`v2 ${key} ${d}: ${String(e.message || e).slice(0, 60)}`); }
    }
    if (out.hit && out.trap) break;
  }
  return out;
}

/** A growth hit's measured counter, read from its own sealed line (the bundle's Merkle inclusion verified it), its
 *  sheet (the same day and horizon, growth claims of V2 and of the simple ranking, closed only) and its two public
 *  proofs (15.12, the owner: every package about one product says what was measured and links that product's proof). */
export function receiptFacts(b, c, list, d) {
  const SITE = "https://likelink2.vercel.app";
  const base = Number(String(b?.claim?.line || "").split("|")[5]);
  const pct = Number(b?.grade?.pct);
  if (!(base > 0) || !Number.isFinite(pct)) return {};
  const count = (who) => {
    const rows = (list || []).filter((x) => x.contender === who && x.kind === "g" && Number(x.h) === Number(c.h) && (x.result === "HIT" || x.result === "MISS"));
    return { hits: rows.filter((x) => x.result === "HIT").length, closed: rows.length };
  };
  return {
    base, final: Math.round(base * (1 + pct / 100)), sheet: { v2: count("v2"), rank: count("rank") }, leaf: c.i,
    proofPage: `${SITE}/proof/grade-${d.replace(/-/g, "")}-h${c.h}`, bundle: `${SITE}/api/v2/proof/${d}/${c.i}`,
  };
}

/* ------------------------------------------------------------------------------ 4. the frames */

const FONT_DIR = resolve("marketing/remotion/public");
const fontFace = ["500", "800", "900"].map((w) => `@font-face{font-family:Heebo;font-weight:${w};src:url("${pathToFileURL(join(FONT_DIR, `heebo-hebrew-${w}-normal.woff2`)).href}") format("woff2");unicode-range:U+0590-05FF,U+200C-2010,U+20AA,U+25CC,U+FB1D-FB4F}
@font-face{font-family:Heebo;font-weight:${w};src:url("${pathToFileURL(join(FONT_DIR, `heebo-latin-${w}-normal.woff2`)).href}") format("woff2");unicode-range:U+0000-00FF,U+2000-206F,U+2190-22FF}`).join("\n");

const GLYPH = {
  hook: '<path d="M30 70h60M30 50h60M30 30h40" /><circle cx="88" cy="30" r="6"/>',
  lock: '<rect x="28" y="52" width="64" height="48" rx="8"/><path d="M42 52V38a18 18 0 0 1 36 0v14"/>',
  proof: '<path d="M44 22l-8 76M76 22l-8 76M24 44h76M20 76h76"/>',
  anchor: '<path d="M60 18l34 20v40L60 98 26 78V38z"/><path d="M26 38l34 20 34-20M60 58v40"/>',
  sign: '<path d="M24 86c14-30 26-30 34 0s20 30 38-4"/><path d="M24 100h72"/>',
  market: '<path d="M24 96h72"/><rect x="30" y="62" width="12" height="30"/><rect x="54" y="44" width="12" height="48"/><rect x="78" y="28" width="12" height="64"/>',
  cta: '<path d="M22 30h76v46H54l-18 16V76H22z"/>',
};
const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
// "רדאר V2: 7 מתוך 10" drew as "7 :V2" (24.12): the Latin name pulled the number after it into its own direction.
export const heb = (t) => esc(t).replace(/\bV2\b/g, "<bdi>V2</bdi>");

// The visual of a scene or slide (scene.visual), drawn in SVG/CSS by Chromium: a sealed envelope, a locked product
// shown blurred (never the product itself before its day), the verification stamp, the demand chart of a graded
// claim (its own measured change against its line) and the trap's warning. Decoration carries no number that is not
// in the facts; the chart is relative (no axis numbers).
export function visualHtml(v, facts, scene = {}) {
  const teal = "#5eead4";
  if (v === "envelope") return `<svg class="vis" viewBox="0 0 320 220"><defs><linearGradient id="ev" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#1b2f52"/><stop offset="1" stop-color="#0f1c33"/></linearGradient></defs>
<rect x="10" y="30" width="300" height="180" rx="18" fill="url(#ev)" stroke="${teal}" stroke-width="4"/><path d="M10 48 L160 140 L310 48" fill="none" stroke="${teal}" stroke-width="4" stroke-linejoin="round"/>
<circle cx="160" cy="140" r="34" fill="#0b6b5e" stroke="${teal}" stroke-width="4"/><path d="M147 140v-8a13 13 0 0 1 26 0v8" fill="none" stroke="#e8fffa" stroke-width="5"/><rect x="142" y="139" width="36" height="24" rx="5" fill="#e8fffa"/></svg>`;
  if (v === "blur") return `<div class="locked"><div class="ph"><i></i><i></i><i></i></div><div class="lk"><svg viewBox="0 0 64 64"><rect x="14" y="28" width="36" height="28" rx="6" fill="${teal}"/><path d="M22 28v-8a10 10 0 0 1 20 0v8" fill="none" stroke="${teal}" stroke-width="6"/></svg></div>${Number.isInteger(scene.countdown) && scene.countdown > 0 ? `<div class="cd">עוד <b>${esc(scene.countdown)}</b> ימים</div>` : ""}</div>`;
  if (v === "stamp") return `<svg class="vis stamp" viewBox="0 0 260 300"><circle cx="130" cy="130" r="118" fill="none" stroke="${teal}" stroke-width="6"/><circle cx="130" cy="130" r="96" fill="none" stroke="${teal}" stroke-width="2" stroke-dasharray="6 6"/>
<path d="M84 132l30 30 62-66" fill="none" stroke="${teal}" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/><text x="130" y="290" text-anchor="middle" font-size="24" font-weight="800" fill="${teal}" font-family="DejaVu Sans Mono">SHA-256 · Ed25519</text></svg>`;
  if (v === "curve") {
    const x = facts?.hit || facts?.trap;
    if (!x) return "";
    const line = facts?.trap && !facts?.hit ? Number(facts.trap.line) : null;
    // Both bars to one scale, in their true ratio (24.12: the base bar was fixed at 50 px and a rise of 17% drew 25 px,
    // so the picture fell while the words said it rose). Hebrew reads from the right: the seal's day stands there.
    const after = 1 + Number(x.pct) / 100;
    const unit = 160 / Math.max(1, after, line ? 1 + line / 100 : 1);
    const px = (n) => Math.round(Math.max(4, n * unit) * 10) / 10;
    const base = px(1), then = px(after), lineY = line ? 200 - px(1 + line / 100) : null;
    return `<svg class="vis chart" viewBox="0 0 360 230"><path d="M30 200H340" stroke="rgba(255,255,255,.35)" stroke-width="3"/>
<rect data-bar="base" x="210" y="${200 - base}" width="80" height="${base}" rx="10" fill="rgba(255,255,255,.28)"/><rect data-bar="after" x="70" y="${200 - then}" width="80" height="${then}" rx="10" fill="${line ? "#f59e0b" : teal}"/>
${lineY !== null ? `<path d="M30 ${lineY}H340" stroke="#f87171" stroke-width="4" stroke-dasharray="10 8"/>` : ""}
<text x="250" y="226" text-anchor="middle" font-size="22" fill="#cbd5e1" font-family="Heebo">בנעילה</text><text x="110" y="226" text-anchor="middle" font-size="22" fill="#cbd5e1" font-family="Heebo">אחרי ${esc(x.h)} ימים</text></svg>`;
  }
  if (v === "question") return `<svg class="vis q" viewBox="0 0 220 220"><circle cx="110" cy="110" r="96" fill="rgba(94,234,212,.08)" stroke="${teal}" stroke-width="6"/><path d="M80 86a30 30 0 1 1 42 28c-8 4-12 10-12 18v8" fill="none" stroke="${teal}" stroke-width="14" stroke-linecap="round"/><circle cx="110" cy="168" r="9" fill="${teal}"/></svg>`;
  if (v === "cta") return `<svg class="vis q" viewBox="0 0 220 200"><path d="M20 28h180v110H96l-42 38v-38H20z" fill="rgba(94,234,212,.08)" stroke="${teal}" stroke-width="7" stroke-linejoin="round"/><path d="M62 72h96M62 100h60" stroke="${teal}" stroke-width="9" stroke-linecap="round"/></svg>`;
  if (v === "trap") return `<svg class="vis" viewBox="0 0 240 220"><path d="M120 16 L228 204 H12 Z" fill="rgba(245,158,11,.14)" stroke="#f59e0b" stroke-width="8" stroke-linejoin="round"/><path d="M120 80v62" stroke="#f59e0b" stroke-width="14" stroke-linecap="round"/><circle cx="120" cy="172" r="9" fill="#f59e0b"/></svg>`;
  return "";
}

/** Rendered lines that hold one word alone (Chromium's own line boxes), per caption and body. Runs after the screenshot:
 *  each word of the element itself is wrapped in a span (inline spans do not move a line break) and the spans' tops
 *  are grouped into lines; a block of 3+ words whose last line holds one word is a widow. */
function measureWidows() {
  const out = [];
  for (const el of document.querySelectorAll(".cap, .body")) {
    const total = el.textContent.trim().split(/\s+/).filter(Boolean).length;
    if (total < 3) continue;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    const spans = [];
    for (const n of nodes) {
      const frag = document.createDocumentFragment();
      for (const part of n.textContent.split(/(\s+)/)) {
        if (!part) continue;
        if (/^\s+$/.test(part)) { frag.append(document.createTextNode(part)); continue; }
        const sp = document.createElement("span");
        sp.textContent = part;
        spans.push(sp);
        frag.append(sp);
      }
      n.replaceWith(frag);
    }
    // A <br> starts a new block of lines: check the last line of each block.
    const lines = [];
    for (const sp of spans) {
      const top = Math.round(sp.getBoundingClientRect().top);
      const last = lines.at(-1);
      if (last && Math.abs(last.top - top) <= 4) last.words.push(sp.textContent); else lines.push({ top, words: [sp.textContent] });
    }
    if (lines.length > 1 && lines.at(-1).words.length < 2) out.push(lines.at(-1).words[0]);
  }
  return out;
}
const STYLE = `${fontFace}
*{box-sizing:border-box;margin:0;padding:0}
html,body{background:#060b16;color:#f4f7fb;font-family:Heebo,"DejaVu Sans",sans-serif}
.f{position:relative;overflow:hidden;background:radial-gradient(120% 70% at 50% 35%,#13223f 0%,#0a1428 55%,#050912 100%)}
.grid{position:absolute;inset:0;background-image:linear-gradient(rgba(255,255,255,.035) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.035) 1px,transparent 1px);background-size:60px 60px}
.brand{position:absolute;top:270px;right:72px;display:flex;align-items:center;gap:14px;font-size:34px;font-weight:800;color:rgba(244,247,251,.78)}
.brand i{width:16px;height:16px;border-radius:50%;background:#5eead4;box-shadow:0 0 18px #5eead4}
.count{position:absolute;top:270px;left:72px;font-size:30px;font-weight:800;color:rgba(244,247,251,.55);direction:ltr}
.glyph{width:150px;height:150px;fill:none;stroke:#5eead4;stroke-width:6;stroke-linecap:round;stroke-linejoin:round;filter:drop-shadow(0 0 18px rgba(94,234,212,.35))}
.cap{font-weight:900;line-height:1.12;text-align:center;letter-spacing:-.5px;text-wrap:balance}
.cap.l2,.cap .l2{color:#5eead4}
.big{font-size:300px;font-weight:900;line-height:.9;color:#5eead4;direction:ltr;letter-spacing:-6px;text-shadow:0 0 60px rgba(94,234,212,.35)}
.f::after{content:"";position:absolute;inset:0;background:radial-gradient(80% 60% at 50% 45%,transparent 55%,rgba(0,0,0,.45) 100%);pointer-events:none}
.mono{direction:ltr;unicode-bidi:isolate;font-family:"DejaVu Sans Mono",monospace;font-weight:700;color:#5eead4;background:rgba(94,234,212,.08);border:2px solid rgba(94,234,212,.45);border-radius:28px;letter-spacing:2px}
.label{position:absolute;bottom:430px;left:0;right:0;text-align:center;font-size:28px;font-weight:500;color:rgba(244,247,251,.6)}
.bar{position:absolute;bottom:390px;left:120px;right:120px;display:flex;gap:12px;direction:rtl}
.bar b{flex:1;height:8px;border-radius:4px;background:rgba(255,255,255,.18)}
.bar b.on{background:#5eead4}
.body{font-weight:500;color:rgba(244,247,251,.78);text-align:center;line-height:1.35;text-wrap:pretty}
.cap{text-wrap:balance}
.vis{width:420px;height:auto;filter:drop-shadow(0 18px 40px rgba(0,0,0,.45))}.vis.stamp{width:300px}.vis.chart{width:520px}.vis.q{width:240px}
.locked{position:relative;width:520px;height:300px;border-radius:32px;background:linear-gradient(160deg,#1c2f50,#0f1b31);border:3px solid rgba(94,234,212,.4);overflow:hidden}
.locked .ph{position:absolute;inset:26px;filter:blur(14px);display:grid;grid-template-columns:1fr 1fr;gap:18px}
.locked .ph i{display:block;border-radius:20px;background:linear-gradient(135deg,#5eead4,#3b82f6 60%,#a855f7)}
.locked .ph i:first-child{grid-row:span 2}
.locked .lk{position:absolute;inset:0;display:flex;align-items:center;justify-content:center}.locked .lk svg{width:110px;height:110px;filter:drop-shadow(0 0 22px rgba(94,234,212,.6))}
.locked .cd{position:absolute;bottom:18px;left:0;right:0;text-align:center;font-size:34px;font-weight:800;color:#e8fffa}.locked .cd b{color:#5eead4}`;

// A caption line that opens with a number shows the number big (the hook's "stop": a verified number).
function capHtml(line, size) {
  const m = /^([\d.,]+)(?::)?\s+(.+)$/.exec(String(line || ""));
  if (m && !/\./.test(m[1])) return `<div class="big">${esc(m[1])}</div><div class="cap" style="font-size:${size}px">${heb(m[2])}</div>`;
  return `<div class="cap" style="font-size:${String(line).length > 15 ? Math.round(size * 0.86) : size}px">${heb(line)}</div>`;
}
function reelFrame(scene, i, total, { full, voice }) {
  const [l1, l2] = String(scene.caption).split("\n");
  const glyph = GLYPH[scene.key] || GLYPH.hook;
  const size = scene.key === "hook" ? 100 : 92;
  return `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><style>${STYLE}
.f{width:1080px;height:1920px}.mid{position:absolute;top:360px;bottom:500px;left:60px;right:60px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:34px}
.glyph{width:190px;height:190px;margin-bottom:22px}.mono{font-size:66px;padding:30px 44px;margin-top:22px}</style></head><body><div class="f"><div class="grid"></div>
<div class="brand"><i></i>LikeLink · רדאר</div><div class="count">${i + 1}/${total}</div>
<div class="mid">${scene.visual && visualHtml(scene.visual, FACTS, scene) ? visualHtml(scene.visual, FACTS, scene) : `<svg class="glyph" viewBox="0 0 120 120">${glyph}</svg>`}
${capHtml(l1, size)}${full && l2 ? `<div class="cap l2" style="font-size:${l2.length > 15 ? Math.round(size * 0.8) : size}px">${heb(l2)}</div>` : ""}
${full && scene.mono ? `<div class="mono">${esc(scene.mono)}</div>` : ""}</div>
${voice ? `<div class="label">${esc(CREATIVE.voiceLabel)}</div>` : ""}
<div class="bar">${Array.from({ length: total }, (_, k) => `<b class="${k <= i ? "on" : ""}"></b>`).join("")}</div></div></body></html>`;
}

// A title line keeps its last two words together (a no-break space), so a wrapped line never ends on one word
// (2.12: the trap warning's first slide left "כמלכודת" alone and the measured gate refused it). Typesetting only:
// the package's text, the OCR and the spelling check read the same words.
const glue = (line) => String(line || "").replace(/\s+(\S+)\s*$/, "\u00a0$1");
function slideFrame(slide, i, total) {
  const [t1, t2] = String(slide.title).split("\n");
  const glyph = GLYPH[slide.key] || GLYPH.hook;
  const first = i === 0;
  return `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><style>${STYLE}
.f{width:1080px;height:1350px}.brand{top:70px}.count{top:70px}.mid{position:absolute;top:190px;bottom:170px;left:80px;right:80px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:44px}
.cap{font-size:${first ? 84 : 74}px}.mono{font-size:58px;padding:26px 40px}.body{font-size:44px;max-width:880px}
.bar{bottom:80px}.glyph{width:${first ? 0 : 120}px;height:${first ? 0 : 120}px}</style></head><body><div class="f"><div class="grid"></div>
<div class="brand"><i></i>LikeLink · רדאר</div><div class="count">${i + 1}/${total}</div>
<div class="mid">${slide.visual && visualHtml(slide.visual, FACTS, slide) ? visualHtml(slide.visual, FACTS, slide) : first ? "" : `<svg class="glyph" viewBox="0 0 120 120">${glyph}</svg>`}
<div class="cap">${heb(glue(t1))}${t2 ? `<br><span class="l2">${heb(glue(t2))}</span>` : ""}</div>
${slide.mono ? `<div class="mono">${esc(slide.mono)}</div>` : ""}
<div class="body">${heb(slide.body || "")}</div></div>
<div class="bar">${Array.from({ length: total }, (_, k) => `<b class="${k <= i ? "on" : ""}"></b>`).join("")}</div></div></body></html>`;
}

async function launch() {
  let pw;
  try { pw = await import("playwright-core"); } catch { pw = createRequire(import.meta.url)("playwright"); }
  const exe = process.env.CHROME || (existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined);
  return pw.chromium.launch({ executablePath: exe, args: ["--no-sandbox", "--allow-file-access-from-files"] });
}
async function shoot(browser, html, file, w, h) {
  const tmp = `${file}.html`;
  writeFileSync(tmp, html);
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await page.goto(pathToFileURL(tmp).href);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: file, type: "png" });
  const widows = await page.evaluate(measureWidows);
  await page.close();
  rmSync(tmp);
  return widows;
}
let FACTS = null;

/* ------------------------------------------------------------------------------ 4b. voice, video */

const probe = (file) => JSON.parse(run("ffprobe", ["-v", "error", "-show_entries", "stream=codec_type,codec_name,width,height:format=duration", "-of", "json", file]).toString());
const seconds = (file) => Number(probe(file).format?.duration) || 0;

// The computer voice reads at its own pace (the owner, 30.11: "it sounds unnatural"; it used to be sped up 12%), and
// reads dates, small numbers and "ביטקוין" as a person says them (voice.mjs sayAs). The captions never change.
function speak(text, file, rate = "+0%") {
  for (let t = 0; t < 3; t++) {
    try {
      run("edge-tts", ["--voice", VOICE, `--rate=${rate}`, "--text", sayAs(text), "--write-media", file], { timeout: 60_000 });
      if (existsSync(file) && seconds(file) > 0.3) return true;
    } catch { /* try again */ }
  }
  return false;
}

// The reel's voice (the owner, 30.11: "clone it so nobody knows it's me; a beautiful voice"), chosen by her ear in
// scripts/radar-v2/voice.json: "model" — the open model's own voice, nobody's; "disguised" — her sealed sample with its
// timbre moved (pitch and formants together, so nobody recognises her) before the model clones it; "edge" — the
// computer voice. The sample opens only on a workflow runner and is deleted at the end of this step; her voice is
// never cloned unchanged. Every line is read three times and kept only when Hebrew speech recognition hears exactly
// the line (scripts/media/voice/speak.py). Anything short of that: the computer voice.
const voiceChoice = () => { try { return voiceConfig(JSON.parse(readFileSync("scripts/radar-v2/voice.json", "utf8"))); } catch { return voiceConfig({}); } };
async function ownVoice(scenes) {
  const choice = voiceChoice();
  if (process.env.NO_TTS || process.env.CREATIVE_VOICE === "edge" || choice.style === "edge") return null;
  const ref = join(process.env.RUNNER_TEMP || OUT, `owner-voice-${process.pid}.wav`);
  const moved = `${ref}.moved.wav`;
  try {
    const args = [];
    if (choice.style === "disguised") {
      if (!(await openToFile(ref))) { log("voice: no sealed sample on this runner; the computer voice is used"); return null; }
      run("ffmpeg", ["-y", "-v", "error", "-i", ref, "-af", disguiseFilter(choice.pitch), "-ar", "24000", "-ac", "1", moved]);
      rmSync(ref, { force: true });
      args.push("--ref", moved);
    }
    const dir = join(OUT, "own");
    mkdirSync(dir, { recursive: true });
    const spec = { id: "own", variants: [{ id: "own", exaggeration: 0.45, cfg: 0.5, temperature: 0.7, seed: 7 }], lines: scenes.map((sc) => ({ say: sayAs(sc.say, { vowels: false }) })) };
    writeFileSync(join(dir, "spec.json"), JSON.stringify(spec));
    const out = run(process.env.PYTHON || "python3", ["scripts/media/voice/speak.py", "--script", join(dir, "spec.json"), "--out", dir, "--takes", "3", ...args],
      { timeout: 45 * 60_000, stdio: ["ignore", "pipe", "ignore"], env: { ...process.env, LIKELINK_MAX_CER: "0.08" } }).toString();
    for (const l of out.split("\n").filter((x) => /^(line \d+ take|variant |tts loaded|asr loaded|niqqud:)/.test(x))) log(`  ${l}`);
    const v = JSON.parse(readFileSync(join(dir, "own-lines.json"), "utf8")).variants[0];
    if (!v.pass) { log("voice: a line did not read back exactly; the computer voice is used"); return null; }
    v.clips.forEach((c, i) => run("ffmpeg", ["-y", "-v", "error", "-i", join(dir, c.file), "-ar", "48000", "-ac", "1", "-b:a", "160k", join(OUT, `v${i}.mp3`)]));
    return choice.style === "model" ? "chatterbox-multilingual:own-voice" : `chatterbox-multilingual:disguised×${choice.pitch}`;
  } catch (e) {
    log(`voice: ${String(e.message || e).split("\n")[0].slice(0, 120)}; the computer voice is used`);
    return null;
  } finally { rmSync(ref, { force: true }); rmSync(moved, { force: true }); }
}
// A voice a little longer than the reel allows is played up to 12% faster (pitch kept), never cut.
function fitVoice(files, limit) {
  const total = files.reduce((s, f) => s + seconds(f) + 0.3, 0);
  if (total <= limit) return true;
  const k = total / limit;
  if (k > 1.12) return false;
  for (const f of files) { const t = `${f}.t.mp3`; run("ffmpeg", ["-y", "-v", "error", "-i", f, "-af", `atempo=${k.toFixed(3)}`, t]); rmSync(f); run("mv", [t, f]); }
  return true;
}

function clip(png, dur, out, push) {
  const n = Math.max(1, Math.round(dur * FPS));
  const z = push ? `1+0.04*on/${n}` : `1.04-0.04*on/${n}`;
  run("ffmpeg", ["-y", "-v", "error", "-loop", "1", "-framerate", String(FPS), "-t", (n / FPS).toFixed(3), "-i", png,
    "-vf", `scale=2160:3840,zoompan=z='${z}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=1080x1920:fps=${FPS},format=yuv420p`,
    "-frames:v", String(n), "-c:v", "libx264", "-preset", "medium", "-crf", "19", "-pix_fmt", "yuv420p", "-r", String(FPS), out]);
}

/* ------------------------------------------------------------------------------ 5. the measured checks */

function ocr(png) {
  try { return run("tesseract", [png, "-", "-l", "heb", "--psm", "6"], { timeout: 60_000 }).toString(); } catch { return ""; }
}
function spelling(pkg) {
  const words = new Set();
  const all = [...pkg.reel.scenes.flatMap((s) => [s.caption, s.say]), ...pkg.carousel.slides.flatMap((s) => [s.title, s.body]), ...Object.values(pkg.posts)];
  for (const t of all) for (const w of String(t).split(/[^א-ת]+/)) if (w.length > 1) words.add(w);
  const allow = new Set(readFileSync(".claude/skills/viral-creative-engine/words.txt", "utf8").split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#")));
  let unknown = [];
  try { unknown = run("hunspell", ["-i", "utf-8", "-d", "he_IL", "-l"], { input: [...words].join("\n"), stdio: ["pipe", "pipe", "pipe"] }).toString().split("\n").map((x) => x.trim()).filter(Boolean); } catch (e) { return { unknown: ["hunspell_unavailable"], checked: 0 }; }
  return { unknown: [...new Set(unknown)].filter((w) => !allow.has(w)), checked: words.size };
}

/* ------------------------------------------------------------------------------ the run */

/**
 * The Bitcoin block a package may name belongs to the system the package is about. The board's anchors are the existing
 * radar's roots (1.12: "רדאר V2 נעל 387 תחזיות … בבלוק 978,087" took the existing radar's block for V2's). Radar V2's own
 * days are anchored by its own hourly run (v2_anchors, `/api/v2/anchors`), so a V2 package names the block that holds the
 * very day it shows — and, for a receipt or a trap, the day its claim was sealed — and only a block whose hash
 * mempool.space confirmed on this runner (`v2Anchors`). A live package names no block: its slide says "the previous day
 * is already inside block N" while its seal shows today's root, which one block cannot both be (2.12). Without a block a
 * V2 package said "של רדאר V2", whose digit the gate rightly counts as an untraced number (2.12: the trap warning was
 * refused twice).
 */
export function ownAnchor(facts, v2 = null) {
  if (!facts || facts.subject?.system === "V1") return facts;
  facts.anchor = null;
  const format = forcedFormat(facts);
  const list = Array.isArray(v2?.list) ? v2.list : [];
  if (!format || !list.length) return facts;
  const lowest = (d) => list.filter((a) => a?.d === d && Number.isInteger(Number(a.height)) && Number(a.height) > 0).sort((a, b) => a.height - b.height)[0] || null;
  const own = lowest(facts.subject.d);
  const claim = format === "receipt" ? facts.hit : format === "trap" ? facts.trap : null;
  if (!own || (claim && !lowest(claim.d))) return facts;
  facts.anchor = { d: own.d, height: Number(own.height) };
  return facts;
}

/** V2's anchored days, each day's lowest block kept only when mempool.space gives that height the same block hash. */
export async function v2Anchors({ since, fetchImpl = fetch } = {}) {
  try {
    const r = await fetchImpl(`${FN}/api/v2/anchors`, { signal: AbortSignal.timeout(20_000) });
    const list = r.ok ? (await r.json())?.anchors : null;
    if (!Array.isArray(list)) return { list: [] };
    const days = [...new Set(list.map((a) => a?.d).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d)) && (!since || d >= since)))];
    const kept = [];
    for (const d of days) {
      const a = list.filter((x) => x.d === d && Number(x.height) > 0 && /^[0-9a-f]{64}$/.test(String(x.block))).sort((x, y) => x.height - y.height)[0];
      if (!a) continue;
      try {
        const m = await fetchImpl(`https://mempool.space/api/block-height/${Number(a.height)}`, { signal: AbortSignal.timeout(20_000) });
        if (m.ok && (await m.text()).trim() === a.block) kept.push({ d: a.d, height: Number(a.height) });
      } catch { /* an unread block is no block */ }
    }
    return { list: kept };
  } catch { return { list: [] }; }
}

export async function main() {
  const today = process.env.CREATIVE_DAY || israelDay();
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  const board = process.env.BOARD_FILE ? JSON.parse(readFileSync(process.env.BOARD_FILE, "utf8")) : await getJson(BOARD_URL);
  const { rootOk, sigOk } = v1Checks(board);
  const anchor = process.env.BOARD_FILE && process.env.NO_NET ? true : await anchorOk(board);
  const v2 = process.env.NO_NET ? { pulse: null, ok: false } : await v2Checks();
  log(`facts: V1 root ${rootOk ? "recomputed" : "FAILED"}, signature ${sigOk ? "OK" : "FAILED"}, anchor ${anchor ? "matches mempool.space" : "not verified"}, V2 ${v2.ok ? "chain verified" : "not sealed or not verified"}`);
  const graded = v2.ok && !process.env.NO_NET ? await v2GradedFacts(v2.pulse, today) : {};
  const v2a = v2.ok && !process.env.NO_NET ? await v2Anchors({ since: v2.pulse?.latest?.d ? new Date(Date.parse(`${v2.pulse.latest.d}T00:00:00Z`) - 14 * 864e5).toISOString().slice(0, 10) : null }) : { list: [] };
  const facts = ownAnchor(creativeFacts({ pulse: v2.pulse, board, today, verified: { v1Root: rootOk, v1Sig: sigOk, anchor, v2: v2.ok, ...graded } }), v2a);
  if (facts?.subject?.system === "V2") log(`V2 anchors checked on mempool.space: ${v2a.list.map((a) => `${a.d}→${a.height}`).join(", ") || "none"}; this package names ${facts.anchor ? `block ${facts.anchor.height} (${facts.anchor.d})` : "no block"}`);
  if (!facts) { log("no verified subject today: no package"); process.exitCode = 1; return null; }
  FACTS = facts;
  log(`formats with facts today: live ${facts.open ? "yes" : "no"} · receipt ${facts.hit ? `yes (bundle verified${facts.hit.gold ? ", a gold envelope" : ""})` : "no graded hit yet"} · trap ${facts.trap ? "yes (bundle verified)" : "no graded trap yet"} · trap warning ${facts.trapsOpen ? `${facts.trapsOpen.n} sealed${[0, 3].includes(facts.weekday) ? " (a warning day)" : ""}` : "none sealed"}`);

  let variants = {};
  if (MAIN && process.env.AUTOPILOT_SECRET) {
    try { variants = (await getJson(`${FN}/api/v2/creative/plan`, { method: "POST", headers: { authorization: `Bearer ${process.env.AUTOPILOT_SECRET}`, "content-type": "application/json" }, body: "{}" })).variants || {}; } catch (e) { log("plan:", String(e.message || e).slice(0, 80)); }
  } else if (process.env.CREATIVE_VARIANTS) {
    const [reel, carousel, post] = process.env.CREATIVE_VARIANTS.split(",").map(Number);
    variants = { reel, carousel, post };
  }
  let pkg = buildPackage(facts, { variants });
  const textQa = creativeQa(pkg, facts);
  log(`package ${pkg.id}: ${pkg.templates.reel} · ${pkg.templates.carousel} · ${pkg.templates.post}; text gate ${textQa.ok ? "passed" : "REFUSED"}`);
  if (!textQa.ok) { for (const c of textQa.checks.filter((x) => !x.ok)) log(`  ✗ ${c.id} ${JSON.stringify(c.detail)}`); process.exitCode = 1; return null; }

  // Voice: one line per scene; all or nothing, so the reel never mixes a voiced and a silent scene.
  const scenes = pkg.reel.scenes;
  const vfiles = scenes.map((_, i) => join(OUT, `v${i}.mp3`));
  const limit = CREATIVE.maxSec - 0.5;
  // The voice she chose first; the computer voice at its natural pace otherwise (a little faster only when too long).
  const chosen = await ownVoice(scenes);
  let voice = chosen && fitVoice(vfiles, limit) ? chosen : null;
  if (!voice && !process.env.NO_TTS) {
    for (const rate of ["+0%", "+10%", "+20%"]) {
      if (!scenes.every((s, i) => speak(s.say, vfiles[i], rate))) break;
      if (fitVoice(vfiles, limit)) { voice = VOICE; if (rate !== "+0%") log(`voice: the computer voice at ${rate} to stay within ${CREATIVE.maxSec}s`); break; }
    }
  }
  let voiced = Boolean(voice);
  if (voiced) log(`voice (${voice}) per scene: ${scenes.map((_, i) => seconds(vfiles[i]).toFixed(1)).join(" ")}`);
  if (!voiced && !process.env.NO_TTS) log("voice: no voice answered within the length; the reel is rendered silent with its captions");
  if (!voiced) pkg = withoutVoiceLabel(pkg); // the posts never say a voice narrates a silent reel
  const durs = scenes.map((s, i) => Math.max(1.8, voiced ? seconds(join(OUT, `v${i}.mp3`)) + 0.3 : estimateSeconds([s])));

  const browser = await launch();
  const parts = [];
  const ocrs = [];
  const widows = [];
  try {
    for (let i = 0; i < scenes.length; i++) {
      const a = join(OUT, `f${i}a.png`); const b = join(OUT, `f${i}b.png`);
      await shoot(browser, reelFrame(scenes[i], i, scenes.length, { full: false, voice: voiced }), a, 1080, 1920);
      for (const w of await shoot(browser, reelFrame(scenes[i], i, scenes.length, { full: true, voice: voiced }), b, 1080, 1920)) widows.push(`reel.${scenes[i].key}:${w}`);
      // A new picture every 1–2 s: the first line, then the whole caption (and the hash) with the voice.
      const first = Math.min(Math.max(0.8, durs[i] * 0.42), 1.6);
      clip(a, first, join(OUT, `c${i}a.mp4`), true); parts.push(join(OUT, `c${i}a.mp4`));
      clip(b, durs[i] - first, join(OUT, `c${i}b.mp4`), false); parts.push(join(OUT, `c${i}b.mp4`));
      ocrs.push(ocrVerdict(`reel.${scenes[i].key}`, scenes[i].caption, ocr(b)));
    }
    for (let i = 0; i < pkg.carousel.slides.length; i++) {
      const s = pkg.carousel.slides[i];
      const f = join(OUT, `${pkg.id}-s${i + 1}.png`);
      for (const w of await shoot(browser, slideFrame(s, i, pkg.carousel.slides.length), f, 1080, 1350)) widows.push(`carousel.${s.key}:${w}`);
      ocrs.push(ocrVerdict(`carousel.${s.key}`, `${s.title} ${s.body || ""}`, ocr(f)));
    }
  } finally { await browser.close(); }

  writeFileSync(join(OUT, "parts.txt"), parts.map((p) => `file '${p}'`).join("\n"));
  run("ffmpeg", ["-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", join(OUT, "parts.txt"), "-c", "copy", join(OUT, "video.mp4")]);
  const total = durs.reduce((s, d) => s + d, 0);
  if (voiced) {
    const pads = scenes.map((_, i) => { const w = join(OUT, `p${i}.wav`); run("ffmpeg", ["-y", "-v", "error", "-i", join(OUT, `v${i}.mp3`), "-af", `apad=whole_dur=${durs[i].toFixed(3)}`, "-t", durs[i].toFixed(3), "-ar", "48000", "-ac", "2", w]); return w; });
    writeFileSync(join(OUT, "voice.txt"), pads.map((p) => `file '${p}'`).join("\n"));
    run("ffmpeg", ["-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", join(OUT, "voice.txt"), "-af", "loudnorm=I=-16:TP=-1.5:LRA=11", "-ar", "48000", join(OUT, "voice.wav")]);
  } else {
    run("ffmpeg", ["-y", "-v", "error", "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo", "-t", total.toFixed(3), join(OUT, "voice.wav")]);
  }
  const reel = join(OUT, `${pkg.id}-reel.mp4`);
  run("ffmpeg", ["-y", "-v", "error", "-i", join(OUT, "video.mp4"), "-i", join(OUT, "voice.wav"), "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-shortest", "-movflags", "+faststart", reel]);
  run("ffmpeg", ["-y", "-v", "error", "-i", join(OUT, "f0b.png"), "-q:v", "3", join(OUT, `${pkg.id}-poster.jpg`)]);

  const p = probe(reel);
  const v = p.streams.find((s) => s.codec_type === "video") || {};
  const au = p.streams.find((s) => s.codec_type === "audio") || {};
  const sp = spelling(pkg);
  const measured = { seconds: Math.round(seconds(reel) * 10) / 10, width: v.width, height: v.height, codec: v.codec_name, audio: au.codec_name, voice: voiced ? voice : "none", slides: pkg.carousel.slides.length, ocr: ocrs, unknownWords: sp.unknown, spellChecked: sp.checked, widows };
  const qa = creativeQa(pkg, facts, { measured });
  log(`widows (one word alone on a rendered line): ${widows.length ? widows.join(", ") : "none"}`);
  log(`reel ${measured.seconds}s ${measured.width}×${measured.height} ${measured.codec}/${measured.audio} voice=${measured.voice}; OCR ${ocrs.map((o) => `${o.where}=${o.forward}`).join(" ")}; spelling ${sp.checked} words, unknown ${JSON.stringify(sp.unknown)}`);
  log(`measured gate: ${qa.ok ? "passed" : "REFUSED"}`);
  for (const c of qa.checks.filter((x) => !x.ok)) log(`  ✗ ${c.id} ${JSON.stringify(c.detail)}`);

  const files = [reel, join(OUT, `${pkg.id}-poster.jpg`), ...pkg.carousel.slides.map((_, i) => join(OUT, `${pkg.id}-s${i + 1}.png`))];
  const url = (f) => `https://github.com/${REPO}/releases/download/${TAG}/${f.split("/").pop()}`;
  const record = {
    pkg, facts, qa: { ok: qa.ok, checks: qa.checks }, measured,
    files: { reel: url(reel), poster: url(files[1]), slides: files.slice(2).map(url), sha256: Object.fromEntries(files.map((f) => [f.split("/").pop(), sha(readFileSync(f))])) },
    run: process.env.GITHUB_RUN_ID ? `https://github.com/${REPO}/actions/runs/${process.env.GITHUB_RUN_ID}` : null,
  };
  writeFileSync(join(OUT, `${pkg.id}.json`), JSON.stringify(record, null, 1));
  for (const f of readdirSafe(OUT)) if (/^(f\d+[ab]\.png|c\d+[ab]\.mp4|v\d+\.mp3|p\d+\.wav|parts\.txt|voice\.(txt|wav)|video\.mp4)$/.test(f)) rmSync(join(OUT, f));
  rmSync(join(OUT, "own"), { recursive: true, force: true }); // her cloned lines stay on the runner, only inside the reel
  if (!qa.ok) { process.exitCode = 1; return record; }

  if (process.env.CREATIVE_UPLOAD === "1") {
    try { run("gh", ["release", "view", TAG, "-R", REPO]); } catch { run("gh", ["release", "create", TAG, "-R", REPO, "--prerelease", "--title", MAIN ? "Radar V2 creative (approval queue)" : "Radar V2 creative (preview)", "--notes", "Daily reels, carousels and posts made from Radar V2's verified public records. Nothing here is published before the owner approves it in /admin."]); }
    run("gh", ["release", "upload", TAG, "-R", REPO, "--clobber", ...files, join(OUT, `${pkg.id}.json`)]);
    log(`uploaded to ${TAG}: ${record.files.reel}`);
  }
  if (MAIN && process.env.AUTOPILOT_SECRET && process.env.CREATIVE_UPLOAD === "1") {
    const r = await fetch(`${FN}/api/v2/creative/ingest`, { method: "POST", headers: { authorization: `Bearer ${process.env.AUTOPILOT_SECRET}`, "content-type": "application/json" }, body: JSON.stringify({ pkg, facts, qa: record.qa, measured, files: record.files, run: record.run }), signal: AbortSignal.timeout(30_000) });
    const j = await r.json().catch(() => null);
    log(`approval queue: ${r.status} ${JSON.stringify(j)}`);
    if (!r.ok) process.exitCode = 1;
  }
  return record;
}
function readdirSafe(d) { try { return run("ls", ["-1", d]).toString().split("\n").filter(Boolean); } catch { return []; } }

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  main().catch((e) => { console.error("creative:", String(e?.stack || e).slice(0, 600)); process.exit(1); });
}
