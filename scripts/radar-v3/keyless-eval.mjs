// 🗝️ The doors that ask the owner for nothing (the owner, 5.12: "why are you looking for keys from me
// again… find the way"). One reading from a runner, with what the hunter already holds (her affiliate
// account for the store's own search) and open things only: no new key, no account, nothing paid.
// A person reads the result; nothing here decides anything or is kept by the hunter.
//   1. names: an open instruction model on this runner reads a Japanese press title and says, in plain
//      English store words, what the thing is (the translation models of 4.12 could not);
//   2. names from the picture: an open picture-and-words model says what a story's own picture shows,
//      whatever language its title is in;
//   3. the store asked in the story's own language (its own search translates), and by each made name:
//      do the photos of what it answers show things of the story's kind?
//   4. YouTube's own search box as a spark reader: what it completes for makers' and unboxers' words in
//      Korea, Japan and the US (public suggestions, the host's robots.txt first; never YouTube's pages);
//   5. Bluesky's open search: posts with a picture whose likes are many times their writer's followers;
//   6. makers' and small chains' own sitemaps: does the site publish, for robots, what it newly lists?
//   node scripts/radar-v3/keyless-eval.mjs <out dir>      (a working branch, a [probe] commit)
// Out: eval.enc, sealed to the viewing key like the morning's view. The log prints counts only.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { aeCall, aeEnv } from "../../api/_utils/aliexpressAffiliate.mjs";
import { EYE, cosine, nearness } from "../../radar-v3/lib/eye.js";
import { LAUNCHES, parseLaunches, storyRefusal } from "../../radar-v3/lib/hunter.js";
import { SUGGEST_HOST, SUGGEST_PATH, parseSuggest, robotsAllows } from "../../src/lib/growth/israelGap.js";
import { isStorePhoto, loadEye, storeThumb } from "./eye.mjs";
import { cleanForeign, productNameIn, sealView } from "./run.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const UA = "LikeLink2-radar/1.0 (+https://likelink2.vercel.app/radar)";
const out = process.argv[2] || "hunter-out";
const DEADLINE = Date.now() + Number(process.env.EVAL_MINUTES || 40) * 60_000;
const left = () => DEADLINE - Date.now();
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const short = (e) => String(e?.message || e).replace(/\s+/g, " ").slice(0, 160);
const result = { v: 1, kind: "keyless-eval", at: new Date().toISOString(), log: [] };
const say = (line) => { console.log(line); result.log.push(line); };
mkdirSync(out, { recursive: true });
const pem = readFileSync(join(ROOT, "radar-v3", "view-key.pem"), "utf8");
const keep = () => writeFileSync(join(out, "eval.enc"), sealView(result, pem));

async function get(url, { accept = "*/*", lang = "en", ms = 15_000, max = 6_000_000 } = {}) {
  try {
    const r = await fetch(url, { headers: { "user-agent": UA, accept, "accept-language": lang }, redirect: "follow", signal: AbortSignal.timeout(ms) });
    const buf = new Uint8Array(await r.arrayBuffer());
    return { status: r.status, type: (r.headers.get("content-type") || "").split(";")[0], text: new TextDecoder("utf-8").decode(buf.slice(0, max)), bytes: buf.length, url: r.url };
  } catch (e) { return { status: 0, type: "", text: "", bytes: 0, err: String(e?.cause?.code || e?.name || e).slice(0, 40) }; }
}
const rulesOf = async (site) => {
  const rb = await get(`${site}/robots.txt`, { accept: "text/plain" });
  const page = rb.status === 200 && /^\s*<(?:!doctype\s+html|html)[\s>]/i.test(rb.text);
  const readable = !page && (rb.status === 200 || rb.status === 404);
  return { label: `${rb.status || rb.err}${page ? " (a web page)" : ""}`, text: readable && rb.status === 200 ? rb.text : "", readable, allows: (p) => readable && robotsAllows(rb.status, rb.status === 200 ? rb.text : "", p) };
};

// ───────────────────────── 4. YouTube's own search box ─────────────────────────
async function youtubeBox() {
  const res = { door: null, tests: [], soups: [] };
  const rb = await rulesOf(SUGGEST_HOST);
  res.door = rb.allows(SUGGEST_PATH);
  say(`youtube box: the suggestion host's robots ${rb.label} · the path ${res.door ? "open" : "closed"}`);
  if (!res.door) return res;
  const ask = async (q, { hl, gl, extra = {} }) => {
    const p = new URLSearchParams({ client: "firefox", ds: "yt", hl, gl, ie: "utf-8", oe: "utf-8", q, ...extra });
    const r = await get(`${SUGGEST_HOST}${SUGGEST_PATH}?${p}`, { lang: hl, ms: 12_000 });
    await pause(650);
    return r.status === 200 ? parseSuggest(r.text) : null;
  };
  // Does the box fill a blank BEFORE the typed words (the cursor at the start)? Three ways it might.
  for (const t of [
    { id: "cursor at 0, ' asmr'", q: " asmr", o: { hl: "en", gl: "us", extra: { cp: "0" } }, tail: /asmr$/i },
    { id: "cursor at 0, ' unboxing'", q: " unboxing", o: { hl: "en", gl: "us", extra: { cp: "0" } }, tail: /unboxing$/i },
    { id: "star, '* asmr'", q: "* asmr", o: { hl: "en", gl: "us" }, tail: /asmr$/i },
    { id: "underscore, '_ asmr'", q: "_ asmr", o: { hl: "en", gl: "us" }, tail: /asmr$/i },
    { id: "cursor at 0, ' 만들기'", q: " 만들기", o: { hl: "ko", gl: "kr", extra: { cp: "0" } }, tail: /만들기$/ },
    { id: "cursor at 0, ' 開封'", q: " 開封", o: { hl: "ja", gl: "jp", extra: { cp: "0" } }, tail: /開封$/ },
    { id: "plain, 'squishy '", q: "squishy ", o: { hl: "en", gl: "us" }, tail: /^squishy /i },
    { id: "plain, '말랑이 '", q: "말랑이 ", o: { hl: "ko", gl: "kr" }, tail: /^말랑이/ },
    { id: "plain, 'ガチャガチャ '", q: "ガチャガチャ ", o: { hl: "ja", gl: "jp" }, tail: /^ガチャガチャ/ },
  ]) {
    const got = await ask(t.q, t.o);
    const fit = (got || []).filter((s) => t.tail.test(s.trim()));
    res.tests.push({ id: t.id, got: got || null, fit: fit.length });
    say(`youtube box: ${t.id}: ${got === null ? "no valid answer" : `${got.length} completions, ${fit.length} of the asked shape, ${new Set(fit.map((s) => s.trim().split(/\s+/)[0])).size} different first words`}`);
  }
  // The alphabet soup: a maker's or an unboxer's opening words, then every first letter.
  const SOUPS = [
    { id: "en: how to make a ", stem: "how to make a ", o: { hl: "en", gl: "us" }, letters: "abcdefghijklmnopqrstuvwxyz".split("") },
    { id: "en: diy ", stem: "diy ", o: { hl: "en", gl: "us" }, letters: "abcdefghijklmnopqrstuvwxyz".split("") },
    { id: "en: squishy ", stem: "squishy ", o: { hl: "en", gl: "us" }, letters: "abcdefghijklmnoprstuvw".split("") },
    { id: "ko: 말랑이 ", stem: "말랑이 ", o: { hl: "ko", gl: "kr" }, letters: "가나다라마바사아자차카타파하".split("") },
    { id: "ko: 만들기 (making), by first syllable", stem: "", tail: " 만들기", o: { hl: "ko", gl: "kr" }, letters: "가나다라마바사아자차카타파하".split("") },
    { id: "ja: ガチャガチャ ", stem: "ガチャガチャ ", o: { hl: "ja", gl: "jp" }, letters: "あかさたなはまやらわ".split("") },
    { id: "ja: 手作り ", stem: "手作り ", o: { hl: "ja", gl: "jp" }, letters: "あかさたなはまやらわ".split("") },
  ];
  for (const s of SOUPS) {
    if (left() < 0) break;
    const all = new Set();
    let ok = 0;
    for (const l of s.letters) {
      const got = await ask(s.tail ? `${l}${s.tail}` : `${s.stem}${l}`, s.o);
      if (got) { ok++; for (const x of got) all.add(x.trim()); }
    }
    res.soups.push({ id: s.id, asked: s.letters.length, answered: ok, completions: [...all] });
    say(`youtube box: ${s.id}: asked ${s.letters.length}, answered ${ok}, ${all.size} different completions`);
  }
  return res;
}

// ───────────────────────── 5. Bluesky: likes many times the writer's followers ─────────────────────────
async function blueskySparks() {
  const HOST = "https://api.bsky.app";
  const res = { door: null, seeds: [], sparks: [] };
  const rb = await rulesOf(HOST);
  res.door = rb.allows("/xrpc/app.bsky.feed.searchPosts");
  say(`bluesky: robots ${rb.label} · the search ${res.door ? "open" : "closed"}`);
  if (!res.door) return res;
  const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const SEEDS = ["squishy", "fidget toy", "blind box", "gachapon", "stationery haul", "found this at daiso", "ガチャガチャ", "文房具 買った", "ダイソー 購入品", "スクイーズ", "말랑이", "다이소 신상"];
  const posts = new Map();
  for (const q of SEEDS) {
    const p = new URLSearchParams({ q, sort: "top", since, limit: "100" });
    const r = await get(`${HOST}/xrpc/app.bsky.feed.searchPosts?${p}`, { accept: "application/json" });
    let list = [];
    try { list = r.status === 200 ? JSON.parse(r.text).posts || [] : []; } catch { list = []; }
    res.seeds.push({ q, status: r.status || r.err, posts: list.length });
    for (const x of list) if (x?.uri && !posts.has(x.uri)) posts.set(x.uri, { q, uri: x.uri, did: x.author?.did, text: String(x.record?.text || "").slice(0, 200), at: x.record?.createdAt || x.indexedAt, likes: Number(x.likeCount) || 0, reposts: Number(x.repostCount) || 0, img: x.embed?.images?.[0]?.thumb || x.embed?.thumbnail || x.embed?.media?.images?.[0]?.thumb || null });
    await pause(500);
  }
  say(`bluesky: ${res.seeds.filter((s) => s.status === 200).length} of ${SEEDS.length} searches answered · ${posts.size} posts of the last 7 days · ${[...posts.values()].filter((p) => p.img).length} with a picture`);
  const dids = [...new Set([...posts.values()].map((p) => p.did).filter(Boolean))];
  const followers = new Map();
  for (let i = 0; i < dids.length && i < 1500; i += 25) {
    const p = new URLSearchParams();
    for (const d of dids.slice(i, i + 25)) p.append("actors", d);
    const r = await get(`${HOST}/xrpc/app.bsky.actor.getProfiles?${p}`, { accept: "application/json" });
    try { for (const x of r.status === 200 ? JSON.parse(r.text).profiles || [] : []) followers.set(x.did, Number(x.followersCount)); } catch { /* unread */ }
    await pause(250);
  }
  const rows = [...posts.values()].filter((p) => Number.isFinite(followers.get(p.did))).map((p) => ({ ...p, followers: followers.get(p.did), ratio: Math.round((p.likes / Math.max(1, followers.get(p.did))) * 100) / 100 }));
  const small = rows.filter((p) => p.followers <= 5000 && p.likes >= 30);
  res.read = rows.length;
  res.sparks = small.filter((p) => p.ratio >= 1).sort((a, b) => b.ratio - a.ratio).slice(0, 60);
  say(`bluesky: writers read ${followers.size} of ${dids.length} · posts by small writers (to 5,000 followers) with 30+ likes: ${small.length} · likes at least their followers ${small.filter((p) => p.ratio >= 1).length}, 5 times ${small.filter((p) => p.ratio >= 5).length}, 10 times ${small.filter((p) => p.ratio >= 10).length} · of those with a picture ${small.filter((p) => p.ratio >= 5 && p.img).length}`);
  return res;
}

// ───────────────────────── 6. Makers' and small chains' own sitemaps ─────────────────────────
const SITES = [
  // Chains that design cheap fun things themselves.
  "https://flyingtiger.com", "https://www.miniso.com", "https://jp.daisonet.com", "https://daisous.com", "https://www.daisomall.co.kr", "https://netshop.cando-web.co.jp", "https://sostrenegrene.com", "https://www.smiggle.co.uk", "https://www.typo.com",
  // Makers of capsule toys, squishes and fidgets.
  "https://gashapon.jp", "https://www.takaratomy-arts.co.jp", "https://www.qualia-45.jp", "https://toyscabin.com", "https://www.yell-world.jp", "https://www.stasto.jp", "https://bushiroad-creative.com", "https://www.re-ment.co.jp", "https://epoch.jp", "https://www.kenelephant.co.jp", "https://www.ibloom-japan.com", "https://schylling.com", "https://www.fatbraintoys.com", "https://speks.com", "https://kaikofidgets.com",
  // Small shops of cute stationery and novelties, near the factories or the designers.
  "https://stationerypal.com", "https://kawaiipenshop.com", "https://notebooktherapy.com", "https://www.blippo.com", "https://www.sugoimart.com", "https://www.tofucute.com", "https://www.japantrendshop.com",
  // Korea.
  "https://www.10x10.co.kr", "https://www.artboxmall.com", "https://wiggle-wiggle.com", "https://oh-lolly-day.com", "https://dailylike.co.kr", "https://www.buttershop.co.kr", "https://www.wadiz.kr", "https://tumblbug.com",
  // Marketplaces of small designers and makers (their rules decide; nothing is asked beyond a sitemap).
  "https://en.pinkoi.com", "https://www.creema.jp", "https://minne.com", "https://booth.pm", "https://www.idus.com",
  // Where the factories themselves list.
  "https://en.yiwugo.com", "https://www.globalsources.com", "https://sourcing.hktdc.com", "https://www.made-in-china.com", "https://www.dhgate.com", "https://www.modian.com",
];
async function sitemapDoors() {
  const rows = [];
  for (const site of SITES) {
    if (left() < 0) break;
    const row = { site };
    const rb = await rulesOf(site);
    row.robots = rb.label;
    const named = [...rb.text.matchAll(/^\s*sitemap:\s*(\S+)/gim)].map((m) => m[1]).slice(0, 6);
    row.named = named.length;
    const first = named[0] || `${site}/sitemap.xml`;
    let cur = first;
    let hops = 0;
    let doc = null;
    while (cur && hops < 3) {
      let u; try { u = new URL(cur); } catch { break; }
      if (u.origin !== new URL(site).origin && !named.includes(cur)) { row.note = "sitemap on another host"; }
      const rr = u.origin === new URL(site).origin ? rb : await rulesOf(u.origin);
      if (!rr.allows(u.pathname + u.search)) { row.sitemap = "closed by its rules"; break; }
      const r = await get(cur, { accept: "application/xml, text/xml, */*", ms: 20_000 });
      if (r.status !== 200 || !/<(?:urlset|sitemapindex)\b/i.test(r.text)) { row.sitemap = `${r.status || r.err} · ${r.type || "-"}`; break; }
      if (/<sitemapindex\b/i.test(r.text)) {
        const kids = [...r.text.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => m[1].replace(/&amp;/g, "&"));
        row.children = kids.length;
        cur = kids.find((k) => /product|item|goods|shop/i.test(k)) || kids[0] || null;
        row.productChild = Boolean(kids.find((k) => /product|item|goods/i.test(k)));
        hops++;
        continue;
      }
      doc = r.text;
      break;
    }
    if (doc) {
      const urls = doc.match(/<url>[\s\S]*?<\/url>/gi) || [];
      const mods = urls.map((b) => (b.match(/<lastmod>\s*([^<\s]+)/i) || [])[1]).filter(Boolean).map((d) => d.slice(0, 10)).sort();
      const week = new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10);
      Object.assign(row, { sitemap: "open", urls: urls.length, lastmod: mods.length, newest: mods.at(-1) || null, lastWeek: mods.filter((d) => d >= week).length, pictures: urls.filter((b) => /<image:loc>/i.test(b)).length, titles: urls.filter((b) => /<image:title>/i.test(b)).length });
    }
    rows.push(row);
    say(`sitemap ${site.replace(/^https:\/\/(www\.)?/, "")}: robots ${row.robots} · named ${row.named} · ${row.sitemap || "-"}${row.urls !== undefined ? ` · ${row.urls} addresses · with a day ${row.lastmod} (newest ${row.newest || "-"}, last 7 days ${row.lastWeek}) · with a picture ${row.pictures} · with a title ${row.titles}` : ""}${row.children !== undefined ? ` · an index of ${row.children}${row.productChild ? " (a products part)" : ""}` : ""}`);
  }
  // YouTube's own rules for its channel feeds: only its rules file is read, nothing else is asked.
  const yt = await rulesOf("https://www.youtube.com");
  say(`youtube.com robots ${yt.label} · a channel's feed (/feeds/videos.xml) ${yt.readable ? (yt.allows("/feeds/videos.xml") ? "open" : "closed by its rules") : "unreadable"} · its search pages (/results) ${yt.readable ? (yt.allows("/results") ? "open" : "closed by its rules") : "unreadable"}`);
  return rows;
}

// ───────────────────────── 1–3. Names, and the store asked by them ─────────────────────────
const DOORS = ["kitan", "buntobi", "pouch", "iemone", "sota", "hobbywatch", "yomuno", "rocketnews24", "makuake", "prtimes"];
async function titlesOf() {
  const rows = [];
  for (const id of DOORS) {
    const d = LAUNCHES.doors.find((x) => x.id === id);
    if (!d) continue;
    const rb = await rulesOf(d.site);
    if (!rb.allows(d.feed)) continue;
    const r = await get(`${d.site}${d.feed}`, { accept: "application/rss+xml, application/atom+xml, application/xml, text/xml", ms: 20_000 });
    if (r.status !== 200) continue;
    let n = 0;
    for (const e of parseLaunches(r.text, new Date().toISOString().slice(0, 10))) {
      if (n >= Number(process.env.EVAL_PER || 8)) break;
      if (!/[぀-ヿ一-鿿]/.test(e.title) || (d.match && !d.match.test(e.title)) || storyRefusal(e.title)) continue;
      rows.push({ door: id, title: e.title, link: e.link, img: e.img || null, cleaned: cleanForeign(e.title), own: productNameIn(e.title), names: {} });
      n++;
    }
  }
  say(`titles: ${rows.length} from ${new Set(rows.map((t) => t.door)).size} doors (after the hunter's own word gate) · with a picture in the feed ${rows.filter((r) => r.img).length} · with the product's own name in brackets ${rows.filter((r) => r.own).length}`);
  return rows;
}

const SYSTEM = [
  "You read a product news headline written in Japanese, Korean or Chinese and answer with the English words a shopper would type into an online store to find that kind of object.",
  "Rules: 2 to 5 plain lowercase English words. Name the object itself and its one distinctive feature. Never a brand, a company, a character or a shop name. Never a sentence. Answer with the words only.",
  "Examples:",
  "Headline: すみっこに座るカエルのミニフィギュアがカプセルトイで登場 → sitting frog mini figure",
  "Headline: 光る恐竜のたまご型バスボールが新発売 → glowing dinosaur egg bath bomb",
  "Headline: 消しゴムになった食パンがかわいい → bread shaped eraser",
].join("\n");
const tidy = (s) => String(s || "").split("\n")[0].toLowerCase().replace(/^[^a-z0-9]+/, "").replace(/[^a-z0-9' -]+/g, " ").replace(/\s+/g, " ").trim().split(" ").slice(0, 6).join(" ");

async function nameByWords(rows, lib) {
  const CANDIDATES = [
    { id: "qwen2.5-1.5b", model: "onnx-community/Qwen2.5-1.5B-Instruct", dtypes: ["q4", "q8", "q4f16"], max: 80 },
    { id: "qwen2.5-0.5b", model: "onnx-community/Qwen2.5-0.5B-Instruct", dtypes: ["q8", "q4", "fp32"], max: 80 },
    { id: "gemma-2-2b-jpn", model: "onnx-community/gemma-2-2b-jpn-it", dtypes: ["q4", "q4f16"], max: 40, noSystem: true },
  ];
  const done = [];
  for (const c of CANDIDATES) {
    if (left() < 8 * 60_000) { say(`names by words: ${c.id} not tried (the reading's time is nearly over)`); continue; }
    let gen = null;
    let used = null;
    const t0 = Date.now();
    for (const dtype of c.dtypes) {
      try { gen = await lib.pipeline("text-generation", c.model, { dtype }); used = dtype; break; } catch (e) { say(`names by words: ${c.id} (${dtype}) did not load: ${short(e)}`); }
    }
    if (!gen) continue;
    const loadS = Math.round((Date.now() - t0) / 1000);
    let ok = 0;
    const t1 = Date.now();
    for (const r of rows.slice(0, c.max)) {
      if (left() < 6 * 60_000 || Date.now() - t1 > 9 * 60_000) break;
      const user = `Headline: ${r.cleaned || r.title} →`;
      const messages = c.noSystem ? [{ role: "user", content: `${SYSTEM}\n${user}` }] : [{ role: "system", content: SYSTEM }, { role: "user", content: user }];
      try {
        const o = await gen(messages, { max_new_tokens: 14, do_sample: false });
        const last = o?.[0]?.generated_text;
        r.names[c.id] = tidy(Array.isArray(last) ? last.at(-1)?.content : last);
        if (r.names[c.id]) ok++;
      } catch (e) { r.names[c.id] = null; if (!ok) { say(`names by words: ${c.id} could not write: ${short(e)}`); break; } }
    }
    try { await gen.dispose?.(); } catch { /* freed with the process */ }
    done.push({ id: c.id, dtype: used, loadS, named: ok, seconds: Math.round((Date.now() - t1) / 1000) });
    say(`names by words: ${c.id} (${used}): loaded in ${loadS} s · named ${ok} titles in ${Math.round((Date.now() - t1) / 1000)} s`);
    keep();
  }
  return done;
}

async function nameByPicture(rows, lib, pics) {
  const done = [];
  const withPic = rows.filter((r) => pics.has(r.link));
  // Florence-2: a caption and a long caption of the picture.
  if (left() > 8 * 60_000) {
    const id = "onnx-community/Florence-2-base-ft";
    try {
      const t0 = Date.now();
      const model = await lib.Florence2ForConditionalGeneration.from_pretrained(id, { dtype: "fp32" });
      const processor = await lib.AutoProcessor.from_pretrained(id);
      const tokenizer = await lib.AutoTokenizer.from_pretrained(id);
      const loadS = Math.round((Date.now() - t0) / 1000);
      let ok = 0;
      const t1 = Date.now();
      for (const r of withPic) {
        if (left() < 6 * 60_000 || Date.now() - t1 > 6 * 60_000) break;
        try {
          const image = await lib.RawImage.fromBlob(new Blob([pics.get(r.link).bytes]));
          const vision = await processor(image);
          for (const [task, key, n] of [["<CAPTION>", "florence", 24], ["<MORE_DETAILED_CAPTION>", "florence-long", 70]]) {
            const prompts = processor.construct_prompts(task);
            const ids = await model.generate({ ...tokenizer(prompts), ...vision, max_new_tokens: n });
            const text = tokenizer.batch_decode(ids, { skip_special_tokens: false })[0];
            const got = processor.post_process_generation(text, task, image.size);
            r.names[key] = String(got?.[task] ?? text).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 400);
          }
          if (r.names.florence) ok++;
        } catch (e) { if (!ok) { say(`names by picture: florence-2 could not read: ${short(e)}`); break; } }
      }
      try { await model.dispose?.(); } catch { /* freed with the process */ }
      done.push({ id: "florence-2-base", loadS, named: ok, seconds: Math.round((Date.now() - t1) / 1000) });
      say(`names by picture: florence-2-base: loaded in ${loadS} s · read ${ok} of ${withPic.length} pictures in ${Math.round((Date.now() - t1) / 1000)} s`);
    } catch (e) { say(`names by picture: florence-2 did not load: ${short(e)}`); }
    keep();
  }
  // SmolVLM: asked for a store name outright.
  for (const [key, id] of [["smolvlm-500m", "HuggingFaceTB/SmolVLM-500M-Instruct"], ["smolvlm-256m", "HuggingFaceTB/SmolVLM-256M-Instruct"]]) {
    if (left() < 8 * 60_000) break;
    let model = null;
    const t0 = Date.now();
    for (const dtype of [{ embed_tokens: "fp32", vision_encoder: "fp32", decoder_model_merged: "q4" }, "fp32", "q8"]) {
      try { model = await lib.AutoModelForVision2Seq.from_pretrained(id, { dtype }); break; } catch (e) { say(`names by picture: ${key} (${typeof dtype === "string" ? dtype : "mixed"}) did not load: ${short(e)}`); }
    }
    if (!model) continue;
    try {
      const processor = await lib.AutoProcessor.from_pretrained(id);
      const loadS = Math.round((Date.now() - t0) / 1000);
      let ok = 0;
      const t1 = Date.now();
      const messages = [{ role: "user", content: [{ type: "image" }, { type: "text", text: "What product is shown? Answer with 2 to 5 plain English words a shopper would search for: the object and its one distinctive feature. No brand names." }] }];
      const prompt = processor.apply_chat_template(messages, { add_generation_prompt: true });
      for (const r of withPic) {
        if (left() < 6 * 60_000 || Date.now() - t1 > 6 * 60_000) break;
        try {
          const image = await lib.RawImage.fromBlob(new Blob([pics.get(r.link).bytes]));
          const inputs = await processor(prompt, [image], { do_image_splitting: false });
          const ids = await model.generate({ ...inputs, max_new_tokens: 20, do_sample: false });
          const text = processor.batch_decode(ids.slice(null, [inputs.input_ids.dims.at(-1), null]), { skip_special_tokens: true })[0];
          r.names[key] = tidy(text);
          if (r.names[key]) ok++;
        } catch (e) { if (!ok) { say(`names by picture: ${key} could not read: ${short(e)}`); break; } }
      }
      try { await model.dispose?.(); } catch { /* freed with the process */ }
      done.push({ id: key, loadS, named: ok, seconds: Math.round((Date.now() - t1) / 1000) });
      say(`names by picture: ${key}: loaded in ${loadS} s · read ${ok} of ${withPic.length} pictures in ${Math.round((Date.now() - t1) / 1000)} s`);
      keep();
      break; // one of the two is enough for a reading
    } catch (e) { say(`names by picture: ${key} failed: ${short(e)}`); }
  }
  return done;
}

/** One question to the store, and how near the photos of its answer are to the story's own picture. */
async function askStore(e, eye, pic, keywords, { lang = "EN", ship = "IL", sort = "LAST_VOLUME_DESC", photos = 10 } = {}) {
  const row = { q: keywords, lang, sort: sort || "relevance", code: null, total: null, rows: 0, read: 0, kin: 0, near: 0, same: 0, best: null, top: [] };
  try {
    const res = await aeCall("aliexpress.affiliate.product.query", { keywords, tracking_id: e.ALIEXPRESS_TRACKING_ID, target_currency: "ILS", target_language: lang, ship_to_country: ship, page_size: "20", ...(sort ? { sort } : {}) }, { env: e, now: Date.now() });
    const rr = res?.aliexpress_affiliate_product_query_response?.resp_result;
    row.code = Number(rr?.resp_code);
    row.total = Number(rr?.result?.total_record_count ?? 0);
    const raw = rr?.result?.products?.product;
    const list = (Array.isArray(raw) ? raw : raw ? [raw] : []).map((p) => ({ title: String(p?.product_title || "").slice(0, 120), orders: Number(p?.lastest_volume), image: storeThumb(p?.product_main_image_url) })).filter((p) => isStorePhoto(p.image));
    row.rows = list.length;
    const scored = [];
    for (const p of list.slice(0, photos)) {
      try { const got = await eye.picture(p.image); const n = nearness(pic.vs, got.vs); scored.push({ ...p, n: Math.round(n * 1000) / 1000, bytes: got.bytes }); } catch { /* unread */ }
    }
    row.read = scored.length;
    row.kin = scored.filter((s) => s.n >= EYE.kin).length;
    row.near = scored.filter((s) => s.n >= EYE.near).length;
    row.same = scored.filter((s) => s.n >= EYE.same).length;
    scored.sort((a, b) => b.n - a.n);
    row.best = scored[0]?.n ?? null;
    for (const s of scored.slice(0, 3)) row.top.push({ title: s.title, orders: s.orders, n: s.n, thumb: await eye.small(s.bytes) });
  } catch (err) { row.code = short(err).replace(/aliexpress_provider_/, "").slice(0, 60); }
  await pause(400);
  return row;
}

// ───────────────────────── the reading ─────────────────────────
result.youtube = await youtubeBox().catch((e) => { say(`youtube box failed: ${short(e)}`); return null; });
keep();
result.bluesky = await blueskySparks().catch((e) => { say(`bluesky failed: ${short(e)}`); return null; });
keep();
result.sitemaps = await sitemapDoors().catch((e) => { say(`sitemaps failed: ${short(e)}`); return null; });
keep();

const rows = await titlesOf();
result.rows = rows;
keep();

let lib = null;
try { lib = await import("@huggingface/transformers"); lib.env.allowLocalModels = false; } catch (e) { say(`the open models' library is not on this runner: ${short(e)}`); }
if (lib && rows.length) {
  const eye = await loadEye({ log: say });
  const pics = new Map();
  if (eye) {
    for (const r of rows) {
      if (!r.img || pics.size >= Number(process.env.EVAL_PICS || 36)) continue;
      try { const got = await eye.picture(r.img); pics.set(r.link, got); r.thumb = await eye.small(got.bytes); } catch (e) { r.picWhy = short(e).slice(0, 40); }
    }
    say(`pictures: read ${pics.size} of ${rows.filter((r) => r.img).length} stories' own pictures`);
  }
  result.models = { words: await nameByWords(rows, lib), picture: eye ? await nameByPicture(rows, lib, pics) : [] };
  // How well does each made name fit the story's own picture (the eye's words-and-picture reading)?
  if (eye) {
    for (const r of rows) {
      const pic = pics.get(r.link);
      if (!pic) continue;
      r.fit = {};
      const keys = Object.keys(r.names).filter((k) => r.names[k] && k !== "florence-long");
      if (!keys.length) continue;
      const vecs = await eye.texts(keys.map((k) => `a photo of a ${r.names[k]}`));
      keys.forEach((k, i) => { r.fit[k] = Math.round(cosine(pic.v, vecs[i]) * 1000) / 1000; });
    }
    keep();
    // The store, asked in the story's own language and by each made name.
    const e = aeEnv(process.env);
    if (e.ALIEXPRESS_APP_KEY && e.ALIEXPRESS_APP_SECRET) {
      let asked = 0;
      for (const r of rows) {
        const pic = pics.get(r.link);
        if (!pic || left() < 3 * 60_000 || asked >= Number(process.env.EVAL_STORE || 22)) continue;
        asked++;
        const own = (r.own || r.cleaned || "").slice(0, 60);
        r.store = {};
        if (own) {
          r.store["own, by sales"] = await askStore(e, eye, pic, own, { lang: "JA", ship: "JP" });
          r.store["own, by relevance"] = await askStore(e, eye, pic, own, { lang: "JA", ship: "JP", sort: "" });
        }
        for (const k of ["qwen2.5-1.5b", "gemma-2-2b-jpn", "qwen2.5-0.5b"]) if (r.names[k]) { r.store[k] = await askStore(e, eye, pic, r.names[k]); break; }
        for (const k of ["smolvlm-500m", "smolvlm-256m", "florence"]) if (r.names[k]) { r.store[k] = await askStore(e, eye, pic, k === "florence" ? tidy(r.names[k]).split(" ").slice(0, 5).join(" ") : r.names[k]); break; }
        keep();
      }
      const tally = {};
      for (const r of rows) for (const [k, s] of Object.entries(r.store || {})) {
        const key = /^own/.test(k) ? k : /qwen|gemma/.test(k) ? "a name by words" : "a name by picture";
        const t = (tally[key] ||= { asked: 0, answered: 0, kin3: 0, near1: 0, same1: 0 });
        t.asked++;
        if (s.rows > 0) t.answered++;
        if (s.kin >= 3) t.kin3++;
        if (s.near >= 1) t.near1++;
        if (s.same >= 1) t.same1++;
      }
      for (const [k, t] of Object.entries(tally)) say(`the store, asked by ${k}: ${t.asked} questions · answered ${t.answered} · three or more things of the story's kind in the answer ${t.kin3} · something that may be it ${t.near1} · something surely it ${t.same1}`);
    } else say("the store: no keys on this runner");
  }
}
keep();
console.log("keyless-eval: kept eval.enc (encrypted)");
