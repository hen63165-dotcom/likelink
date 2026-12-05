// 🌍 Which doors outside AliExpress exist, read once from a runner (the owner, 4.12: "why only
// AliExpress, what about every possible site in the world?"). Three kinds, one request each, nothing
// kept, nothing printed but statuses and counts:
//   • official APIs of the world's big stores, asked WITHOUT a key: the answer shows whether the door
//     exists and what it asks for (a free registration is the owner's step, never guessed here);
//   • feeds and open APIs that sites publish for automated readers (design and gadget press, launch
//     sites, an open social network's trends), each after its own robots.txt;
//   • the big stores' own pages: only their robots.txt is read, for the paths a reader would want.
//     Their terms forbid automated reading whatever robots says, so no page is ever asked.
//   node scripts/radar-v3/doors-world.mjs
import { robotsAllows } from "../../src/lib/growth/israelGap.js";

const UA = "LikeLink2-radar/1.0 (+https://likelink2.vercel.app/radar)";

export const APIS = [
  { id: "rakuten ichiba ranking (Japan)", url: "https://app.rakuten.co.jp/services/api/IchibaItem/Ranking/20220601?format=json" },
  { id: "rakuten ichiba ranking, new host", url: "https://openapi.rakuten.co.jp/ichibaranking/api/IchibaItem/Ranking/20220601?format=json" },
  { id: "yahoo shopping (Japan)", url: "https://shopping.yahooapis.jp/ShoppingWebService/V3/itemSearch?query=test&results=1" },
  { id: "naver shopping search (Korea)", url: "https://openapi.naver.com/v1/search/shop.json?query=test&display=1" },
  { id: "ebay browse", url: "https://api.ebay.com/buy/browse/v1/item_summary/search?q=test&limit=1" },
  { id: "etsy open api", url: "https://openapi.etsy.com/v3/application/listings/active?limit=1" },
  { id: "mercado libre trends (Brazil)", url: "https://api.mercadolibre.com/trends/MLB" },
  { id: "best buy trending", url: "https://api.bestbuy.com/v1/products/trendingViewed?format=json" },
  { id: "walmart trends", url: "https://developer.api.walmart.com/api-proxy/service/affil/product/v2/trends" },
  { id: "japan e-stat (customs and statistics)", url: "https://api.e-stat.go.jp/rest/3.0/app/json/getStatsList?limit=1" },
  { id: "patentsview (US design patents)", url: "https://search.patentsview.org/api/v1/patent/" },
];

export const FEEDS = [
  { id: "mastodon trends: tags (open social network)", site: "https://mastodon.social", path: "/api/v1/trends/tags?limit=20", json: true },
  { id: "mastodon trends: links", site: "https://mastodon.social", path: "/api/v1/trends/links?limit=20", json: true },
  { id: "hacker news: show (official api)", site: "https://hacker-news.firebaseio.com", path: "/v0/showstories.json", json: true },
  { id: "product hunt", site: "https://www.producthunt.com", path: "/feed" },
  { id: "yanko design", site: "https://www.yankodesign.com", path: "/feed/" },
  { id: "dezeen", site: "https://www.dezeen.com", path: "/feed/" },
  { id: "designboom", site: "https://www.designboom.com", path: "/feed/" },
  { id: "core77", site: "https://www.core77.com", path: "/rss.xml" },
  { id: "the gadgeteer", site: "https://the-gadgeteer.com", path: "/feed/" },
  { id: "new atlas", site: "https://newatlas.com", path: "/index.rss" },
  { id: "trend hunter", site: "https://www.trendhunter.com", path: "/rss" },
  { id: "cool things", site: "https://www.coolthings.com", path: "/feed/" },
  { id: "gizmodo japan", site: "https://www.gizmodo.jp", path: "/index.xml" },
  { id: "gigazine (Japan)", site: "https://gigazine.net", path: "/news/rss_2.0/" },
  { id: "prtimes (Japan's press wire)", site: "https://prtimes.jp", path: "/index.rdf" },
  { id: "makuake (Japan)", site: "https://www.makuake.com", path: "/rss/" },
  { id: "36kr (China)", site: "https://36kr.com", path: "/feed" },
  { id: "ifanr (China)", site: "https://www.ifanr.com", path: "/feed" },
  { id: "sspai (China)", site: "https://sspai.com", path: "/feed" },
  { id: "smzdm (China, what is worth buying)", site: "https://www.smzdm.com", path: "/feed" },
  // 4.12, after the owner's "only impulse hits like the squishy": the press of cheap, fun things
  // (novelty finds, toys, Japan's cute goods), where an impulse hit is written about first.
  { id: "shut up and take my money", site: "https://www.shutupandtakemymoney.com", path: "/feed/" },
  { id: "this is why i'm broke", site: "https://www.thisiswhyimbroke.com", path: "/feed/" },
  { id: "the awesomer", site: "https://theawesomer.com", path: "/feed/" },
  { id: "dude i want that", site: "https://www.dudeiwantthat.com", path: "/rss" },
  { id: "odditymall", site: "https://odditymall.com", path: "/feed" },
  { id: "laughing squid", site: "https://laughingsquid.com", path: "/feed/" },
  { id: "soranews24 (Japan)", site: "https://soranews24.com", path: "/feed/" },
  { id: "grape (Japan)", site: "https://grapee.jp", path: "/en/feed" },
  { id: "spoon & tamago (Japan)", site: "https://www.spoon-tamago.com", path: "/feed/" },
  { id: "super cute kawaii", site: "https://www.supercutekawaii.com", path: "/feed/" },
  { id: "the toy book", site: "https://toybook.com", path: "/feed/" },
  { id: "the toy insider", site: "https://www.thetoyinsider.com", path: "/feed/" },
  { id: "toy world magazine", site: "https://toyworldmag.co.uk", path: "/feed/" },
  { id: "toynews", site: "https://www.toynews-online.biz", path: "/feed/" },
  { id: "netlab (Japan)", site: "https://rss.itmedia.co.jp", path: "/rss/2.0/netlab.xml" },
  { id: "fashion press (Japan)", site: "https://www.fashion-press.net", path: "/news/line.rss" },
  { id: "dengeki hobby (Japan)", site: "https://hobby.dengeki.com", path: "/feed/" },
  { id: "hypebeast", site: "https://hypebeast.com", path: "/feed" },
];

export const STORES = [
  { id: "amazon", site: "https://www.amazon.com", paths: ["/gp/movers-and-shakers", "/gp/new-releases", "/gp/bestsellers", "/Best-Sellers/zgbs"] },
  { id: "temu", site: "https://www.temu.com", paths: ["/", "/search_result.html"] },
  { id: "shein", site: "https://www.shein.com", paths: ["/", "/pdsearch/x/"] },
  { id: "etsy", site: "https://www.etsy.com", paths: ["/search", "/market/x"] },
  { id: "ebay", site: "https://www.ebay.com", paths: ["/sch/i.html", "/b/x"] },
  { id: "walmart", site: "https://www.walmart.com", paths: ["/search", "/shop/x"] },
  { id: "tiktok creative center", site: "https://ads.tiktok.com", paths: ["/business/creativecenter/top-products/pc/en", "/business/creativecenter/inspiration/popular/hashtag/pc/en"] },
  { id: "alibaba", site: "https://www.alibaba.com", paths: ["/trade/search", "/"] },
  { id: "coupang (Korea)", site: "https://www.coupang.com", paths: ["/np/search", "/"] },
  { id: "mercari (Japan)", site: "https://jp.mercari.com", paths: ["/search", "/"] },
  { id: "shopee", site: "https://shopee.sg", paths: ["/search", "/"] },
  { id: "jd (China)", site: "https://www.jd.com", paths: ["/", "/allSort.aspx"] },
];

async function get(url, accept = "*/*") {
  try {
    const r = await fetch(url, { headers: { "user-agent": UA, accept }, redirect: "follow", signal: AbortSignal.timeout(15_000) });
    return { status: r.status, type: (r.headers.get("content-type") || "").split(";")[0], text: await r.text() };
  } catch (e) { return { status: 0, type: "", text: "", err: String(e?.cause?.code || e?.name || e).slice(0, 40) }; }
}
const rules = async (site) => {
  const rb = await get(`${site}/robots.txt`, "text/plain");
  const page = rb.status === 200 && /^\s*<(?:!doctype\s+html|html)[\s>]/i.test(rb.text);
  const readable = !page && (rb.status === 200 || rb.status === 404);
  return { label: `${rb.status || rb.err}${page ? " (a web page, not a rules file)" : ""}`, allows: (p) => readable && robotsAllows(rb.status, rb.status === 200 ? rb.text : "", p.split("?")[0]) };
};
/** What an answer is, in a few words: never its content. */
function shape(r) {
  if (!r.status) return `no answer (${r.err})`;
  let json = null;
  try { json = JSON.parse(r.text); } catch { json = null; }
  if (json !== null) {
    const n = Array.isArray(json) ? json.length : null;
    const asks = /key|token|auth|appid|applicationid|client|credential|permission|unauthori[sz]ed|forbidden/i.test(r.text.slice(0, 600));
    return `${r.status} · json${n !== null ? ` · ${n} rows` : ` · keys: ${Object.keys(json).slice(0, 5).join(", ")}`}${r.status >= 400 && asks ? " · asks for a key" : ""}`;
  }
  const items = (r.text.match(/<(?:item|entry)[\s>]/g) || []).length;
  const xml = /xml|rss|atom/i.test(r.type) || /^\s*<\?xml|<rss|<feed/i.test(r.text);
  return `${r.status} · ${r.type || "-"}${xml ? ` · ${items} entries` : ""}`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  console.log("=== official APIs, asked once without a key");
  for (const a of APIS) console.log(`${a.id}: ${shape(await get(a.url, "application/json"))}`);

  console.log("\n=== feeds and open APIs, each after its own robots.txt");
  for (const f of FEEDS) {
    const rb = await rules(f.site);
    if (!rb.allows(f.path)) { console.log(`${f.id}: robots ${rb.label} · not asked (closed or unreadable)`); continue; }
    console.log(`${f.id}: robots ${rb.label} · ${shape(await get(`${f.site}${f.path}`, f.json ? "application/json" : "application/atom+xml, application/rss+xml, application/xml, text/xml"))}`);
  }

  console.log("\n=== the big stores: their robots.txt only (no page is asked; their terms forbid automated reading)");
  for (const s of STORES) {
    const rb = await rules(s.site);
    console.log(`${s.id}: robots ${rb.label} · ${s.paths.map((p) => `${p} ${rb.allows(p) ? "allowed" : "closed"}`).join(" · ")}`);
  }
}
