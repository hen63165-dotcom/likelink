// 🐣 Where a cheap fun thing is designed, before anyone copies it (the owner, 5.12: "for every door that
// is closed there is another… worldwide"). The first runs of the eye showed the pattern: a crab-shaped
// spoon holder the press called new was already sold in thousands on the marketplace under other words,
// a copy of a design house's own product. So the place a thing is born is the design house, the maker
// and the small chain that commissions its own novelties, and each of them publishes, for robots, what
// it sells: a sitemap (named in its own robots.txt), and on many shops a feed of its products.
// Read once from a runner, nothing kept. For each site, only what the site publishes for automated
// readers and what its own terms say about them:
//   • its robots.txt (the radar's own RFC 9309 reading), the sitemaps it names, its products' sitemap:
//     how many addresses, how many with a day, a picture and a title;
//   • its products' feed, where a shop has one (/collections/all.atom), when its rules leave it open;
//   • its terms of use, found from its own front page: every sentence about automated reading, quoted,
//     so a decision rests on the site's own words. A site whose terms forbid it is never read.
//   node scripts/radar-v3/doors-born.mjs
import { robotsAllows } from "../../src/lib/growth/israelGap.js";

const UA = "LikeLink2-radar/1.0 (+https://likelink2.vercel.app/radar)";

export const BORN = [
  // Design houses of novelty gifts and kitchen fun (the West and Israel).
  ["ototo (Israel)", "https://ototodesign.com"], ["peleg design (Israel)", "https://www.peleg-design.com"], ["monkey business (Israel)", "https://www.monkeybusiness.co.il"], ["animi causa (Israel)", "https://www.animicausa.com"], ["artori design (Israel)", "https://www.artoridesign.com"],
  ["fred", "https://www.genuinefred.com"], ["kikkerland", "https://kikkerland.com"], ["suck uk", "https://www.suck.uk.com"], ["luckies", "https://luckies.co.uk"], ["doiy", "https://doiydesign.com"], ["balvi", "https://balvi.com"], ["mustard", "https://www.justmustard.com"],
  ["legami (Italy)", "https://www.legami.com"], ["gamago", "https://gamago.com"], ["npw", "https://www.npwgifts.com"], ["thumbs up", "https://www.thumbsupuk.com"], ["bigmouth", "https://bigmouthinc.com"], ["archie mcphee", "https://mcphee.com"], ["rex london", "https://www.rexlondon.com"], ["sass & belle", "https://www.sassandbelle.co.uk"], ["zipit", "https://www.zipit.com"], ["umbra", "https://www.umbra.com"],
  // Makers of squishes, fidgets and small toys.
  ["schylling", "https://schylling.com"], ["fat brain toys", "https://www.fatbraintoys.com"], ["speks", "https://speks.com"], ["tangle", "https://www.tanglecreations.com"], ["foxmind", "https://foxmind.com"], ["fun in motion", "https://funinmotiontoys.com"], ["kaiko fidgets", "https://kaikofidgets.com"], ["zuru", "https://zuru.com"], ["top trenz", "https://toptrenz.com"], ["iscream", "https://www.iscream.com"],
  // Japan: stationery and small-goods makers, capsule toys, the chains of small fun things.
  ["iwako (erasers)", "https://www.iwako.com"], ["ibloom", "https://www.ibloom-japan.com"], ["sun-star stationery", "https://www.sun-star-st.jp"], ["kutsuwa", "https://www.kutsuwa.co.jp"], ["king jim", "https://www.kingjim.co.jp"], ["sonic", "https://www.sonic-s.co.jp"], ["midori", "https://www.midori-japan.co.jp"],
  ["gashapon (Bandai)", "https://gashapon.jp"], ["takara tomy arts", "https://www.takaratomy-arts.co.jp"], ["qualia", "https://www.qualia-45.jp"], ["toys cabin", "https://toyscabin.com"], ["yell", "https://www.yell-world.jp"], ["stasto", "https://www.stasto.jp"], ["bushiroad creative", "https://bushiroad-creative.com"], ["ken elephant", "https://www.kenelephant.co.jp"], ["re-ment", "https://www.re-ment.co.jp"], ["tarlin", "https://tarlin-capsule.jp"],
  ["daiso japan (shop)", "https://jp.daisonet.com"], ["daiso us (shop)", "https://daisous.com"], ["3coins", "https://www.3coins.jp"], ["village vanguard", "https://vvstore.jp"], ["loft", "https://www.loft.co.jp"], ["hands", "https://hands.net"], ["plaza", "https://www.plazastyle.com"],
  // Korea.
  ["10x10", "https://www.10x10.co.kr"], ["artbox", "https://www.artboxmall.com"], ["daiso korea", "https://www.daisomall.co.kr"], ["wiggle wiggle", "https://wiggle-wiggle.com"], ["oh lolly day", "https://oh-lolly-day.com"], ["dailylike", "https://dailylike.co.kr"], ["butter", "https://www.buttershop.co.kr"], ["iconic", "https://iconic.co.kr"], ["kakao makers", "https://makers.kakao.com"],
  // The chains that commission their own small novelties, and curators that find early.
  ["flying tiger", "https://flyingtiger.com"], ["sostrene grene", "https://sostrenegrene.com"], ["miniso", "https://www.miniso.com"], ["smiggle", "https://www.smiggle.co.uk"], ["typo", "https://www.typo.com"], ["hema", "https://www.hema.com"], ["five below", "https://www.fivebelow.com"], ["claire's", "https://www.claires.com"],
  ["firebox", "https://firebox.com"], ["menkind", "https://www.menkind.co.uk"], ["uncommon goods", "https://www.uncommongoods.com"], ["perpetual kid", "https://www.perpetualkid.com"], ["stationery pal", "https://stationerypal.com"], ["kawaii pen shop", "https://kawaiipenshop.com"], ["notebook therapy", "https://notebooktherapy.com"], ["blippo", "https://www.blippo.com"], ["japan trend shop", "https://www.japantrendshop.com"],
];

// Asked on this change only (the rest of the list was read on 5.12, Actions runs 47456978209 and
// 47459445354): the sites whose products are listed for robots in a sitemap (no shop feed), and the
// shops whose terms were not found. For each: the address of its products' sitemap, the tags one of its
// entries carries (tag names only), and its terms, looked for at more addresses and in more languages.
export const ASK = new Set(["hema", "ken elephant", "kutsuwa", "sonic", "sostrene grene", "daiso korea", "uncommon goods", "qualia", "toys cabin", "midori", "kikkerland", "wiggle wiggle"]);
const TERMS_PATHS = ["/policies/terms-of-service", "/pages/terms-of-service", "/pages/terms-and-conditions", "/pages/terms-conditions", "/pages/terms-of-use", "/pages/terms", "/terms", "/terms/", "/terms-of-use", "/terms-and-conditions", "/terms-conditions", "/legal", "/legal/terms", "/help/terms-of-use", "/policy", "/policy/", "/sitepolicy", "/sitepolicy/", "/site-policy", "/site-policy/", "/kiyaku", "/about/terms", "/guide/terms", "/disclaimer", "/algemene-voorwaarden", "/gebruiksvoorwaarden", "/handelsbetingelser", "/terms-of-service"];

const AUTO = /robot|spider|scrap|crawl|automat|data.?min|harvest|systematic|bulk|geautomatiseerd|systematisch|スクレイピング|クローリング|クローラ|自動|ロボット|機械的|크롤링|스크래핑|자동화|로봇|매크로/i;
const TERMS_LINK = /terms|conditions|legal|site-?policy|sitepolicy|policy|voorwaarden|disclaimer|betingelser|vilk[aå]r|nutzungsbedingungen|サイトについて|当サイト|利用規約|サイトポリシー|ご利用|規約|이용약관|약관/i;

async function get(url, { accept = "*/*", ms = 15_000, max = 4_000_000 } = {}) {
  try {
    const r = await fetch(url, { headers: { "user-agent": UA, accept, "accept-language": "en" }, redirect: "follow", signal: AbortSignal.timeout(ms) });
    const buf = new Uint8Array(await r.arrayBuffer());
    return { status: r.status, type: (r.headers.get("content-type") || "").split(";")[0], text: new TextDecoder("utf-8").decode(buf.slice(0, max)), url: r.url };
  } catch (e) { return { status: 0, type: "", text: "", err: String(e?.cause?.code || e?.name || e).slice(0, 30) }; }
}
const rulesOf = async (site) => {
  const rb = await get(`${site}/robots.txt`, { accept: "text/plain" });
  const page = rb.status === 200 && /^\s*<(?:!doctype\s+html|html)[\s>]/i.test(rb.text);
  const readable = !page && (rb.status === 200 || rb.status === 404);
  return { label: `${rb.status || rb.err}${page ? " (a web page)" : ""}`, text: readable && rb.status === 200 ? rb.text : "", readable, allows: (p) => readable && robotsAllows(rb.status, rb.status === 200 ? rb.text : "", p) };
};
const ENT = { "&nbsp;": " ", "&amp;": "&", "&#39;": "'", "&rsquo;": "'", "&quot;": '"', "&ldquo;": '"', "&rdquo;": '"', "&lt;": "<", "&gt;": ">" };
/** A page's readable sentences, for a log line only: tags dropped whole, entities decoded in one pass. */
function sentencesOf(html = "") {
  const outside = String(html || "").split(/<script\b[\s\S]*?<\/script[^>]*>|<style\b[\s\S]*?<\/style[^>]*>/gi).join("\n").replace(/<\/(?:p|li|h\d|td|tr|div|br)[^>]*>/gi, "\n").replace(/<[^>]*>/g, " ");
  const text = outside.replace(/&(?:nbsp|amp|#39|rsquo|quot|ldquo|rdquo|lt|gt);/g, (e) => ENT[e]).replace(/[ \t]+/g, " ");
  return text.split(/\n+|(?<=[.!?。])\s+/).map((s) => s.trim()).filter((s) => s.length >= 25 && s.length <= 600);
}

async function one([id, site]) {
  const out = [];
  const rb = await rulesOf(site);
  const origin = new URL(site).origin;
  // The sitemaps it names for robots, down to its products.
  const named = [...rb.text.matchAll(/^\s*sitemap:\s*(\S+)/gim)].map((m) => m[1]).slice(0, 8);
  let cur = named.find((u) => /product|item|goods/i.test(u)) || named[0] || `${site}/sitemap.xml`;
  let map = "no sitemap read";
  let index = "";
  for (let hop = 0; cur && hop < 3; hop++) {
    let u; try { u = new URL(cur); } catch { break; }
    const rr = u.origin === origin ? rb : await rulesOf(u.origin);
    if (!rr.allows(u.pathname + u.search)) { map = "its sitemap is closed by its own rules"; break; }
    const r = await get(cur, { accept: "application/xml, text/xml, */*", ms: 20_000 });
    if (r.status !== 200 || !/<(?:urlset|sitemapindex)\b/i.test(r.text)) { map = `sitemap ${r.status || r.err} (${r.type || "-"})`; break; }
    if (/<sitemapindex\b/i.test(r.text)) {
      const kids = [...r.text.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => m[1].replace(/&amp;/g, "&"));
      cur = kids.find((k) => /product|item|goods/i.test(k)) || kids[0] || null;
      index = map = `an index of ${kids.length} (${kids.slice(0, 12).map((k) => { try { return new URL(k).pathname.slice(0, 60); } catch { return "?"; } }).join(" ")})`;
      continue;
    }
    const urls = r.text.match(/<url>[\s\S]*?<\/url>/gi) || [];
    const mods = urls.map((b) => (b.match(/<lastmod>\s*([^<\s]+)/i) || [])[1]).filter(Boolean).map((d) => d.slice(0, 10)).sort();
    const week = new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10);
    const products = urls.filter((b) => /\/products?\/|\/item\/|\/goods\/|\/p\//i.test(b)).length;
    const tags = [...new Set(((urls.find((b) => /<image:loc>/i.test(b)) || urls[0] || "").match(/<([a-z:]+)[\s>]/gi) || []).map((t) => t.slice(1, -1).toLowerCase()))].join(" ");
    const where = `${u.pathname}${u.search}`.slice(0, 120);
    map = `${/product|item|goods/i.test(cur) ? "products' sitemap" : "sitemap"} ${where} [${tags}]: ${urls.length} addresses (${products} look like product pages) · with a day ${mods.length} (newest ${mods.at(-1) || "-"}, last 7 days ${mods.filter((d) => d >= week).length}) · with a picture ${urls.filter((b) => /<image:loc>/i.test(b)).length} · with a title ${urls.filter((b) => /<image:title>/i.test(b)).length}`;
    break;
  }
  // A shop's own feed of its products.
  let feed = "-";
  for (const p of ["/collections/all.atom", "/collections/new.atom", "/collections/new-arrivals.atom"]) {
    if (!rb.allows(p)) { feed = `${p} closed by its rules`; continue; }
    const r = await get(`${site}${p}`, { accept: "application/atom+xml, application/xml, text/xml" });
    const entries = r.status === 200 ? r.text.match(/<entry[\s>][\s\S]*?<\/entry>/g) || [] : [];
    if (entries.length) {
      const days = entries.map((b) => (b.match(/<published>\s*([^<\s]+)/) || [])[1]).filter(Boolean).map((d) => d.slice(0, 10)).sort();
      feed = `${p}: ${entries.length} entries · with a picture ${entries.filter((b) => /<img|&lt;img/i.test(b)).length} · published ${days[0] || "-"} to ${days.at(-1) || "-"}`;
      break;
    }
    feed = `${p}: ${r.status || r.err}`;
    if (r.status === 404 || r.status === 0) continue;
  }
  out.push(`${id} · robots ${rb.label} · sitemaps named ${named.length}${index && index !== map ? ` · ${index}` : ""} · ${map} · feed: ${feed}`);
  // Its terms, from its own front page.
  if (rb.allows("/")) {
    const home = await get(site, { accept: "text/html" });
    const links = [...home.text.matchAll(/<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]{0,120}?)<\/a>/gi)].map((m) => ({ href: m[1], text: m[2].replace(/<[^>]+>/g, " ") })).filter((l) => TERMS_LINK.test(l.href) || TERMS_LINK.test(l.text));
    const seen = new Set();
    const pages = [];
    for (const l of links) { try { const u = new URL(l.href, home.url || site); if (u.origin === new URL(home.url || site).origin && /terms|conditions|legal|policy|kiyaku|規約|약관|agreement|voorwaarden|disclaimer|betingelser|vilk|サイトについて|当サイト/i.test(u.pathname + l.text) && !/privacy|cookie|shipping|refund|return/i.test(u.pathname) && !seen.has(u.pathname)) { seen.add(u.pathname); pages.push(u); } } catch { /* not an address */ } }
    if (!pages.length) {
      // No link on its front page: a shop's standard terms addresses, each after its own rules.
      for (const tp of TERMS_PATHS) {
        if (!rb.allows(tp)) continue;
        const r = await get(`${site}${tp}`, { accept: "text/html" });
        if (r.status === 200 && sentencesOf(r.text).length >= 8 && TERMS_LINK.test(r.text.slice(0, 200_000))) { pages.push(new URL(r.url || `${site}${tp}`)); break; }
      }
      if (!pages.length) out.push(`   terms: none found on its front page (${home.status || home.err}) or at a shop's standard addresses`);
    }
    for (const u of pages.slice(0, 2)) {
      if (!rb.allows(u.pathname)) { out.push(`   terms ${u.pathname}: closed by its rules`); continue; }
      const r = await get(u.href, { accept: "text/html" });
      const all = r.status === 200 ? sentencesOf(r.text) : [];
      const hit = all.filter((s) => AUTO.test(s)).slice(0, 4);
      out.push(`   terms ${u.pathname}: ${r.status || r.err} · ${all.length} sentences · about automated reading ${hit.length}`);
      for (const s of hit) out.push(`      · ${s.slice(0, 420)}`);
    }
  } else out.push("   terms: its front page is closed by its rules");
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const list = ASK.size ? BORN.filter(([id]) => ASK.has(id)) : BORN;
  console.log(`=== where a cheap fun thing is designed: ${list.length} of ${BORN.length} sites asked now, each by what it publishes for robots and by its own terms`);
  let k = 0;
  const results = new Array(list.length);
  await Promise.all(Array.from({ length: 6 }, async () => { while (k < list.length) { const i = k++; try { results[i] = await one(list[i]); } catch (e) { results[i] = [`${list[i][0]} · failed (${String(e?.message || e).slice(0, 60)})`]; } } }));
  for (const lines of results) for (const l of lines || []) console.log(l);
}
