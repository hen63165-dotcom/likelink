// 🚪 Which doors upstream of TikTok are open to an honest reader (the owner, 3.12: "where a product
// exists before it reaches TikTok in the West": the factories' platforms, crowdfunding, design
// registrations, Korea's and Japan's own networks). For each site this asks only what the site itself
// publishes for automated readers: its robots.txt (read by the radar's own RFC 9309 rule), the feeds
// it offers, and what its terms say about automated reading. One request each; nothing is kept.
//   node scripts/radar-v3/doors.mjs
import { robotsAllows } from "../../src/lib/growth/israelGap.js";

const UA = "LikeLink2-radar/1.0 (+https://likelink2.vercel.app/radar)";
export const DOORS = [
  { id: "kickstarter", site: "https://www.kickstarter.com", paths: ["/discover/advanced", "/projects/feed.atom", "/discover/categories/technology"], feeds: ["/projects/feed.atom"], terms: "/terms-of-use" },
  { id: "indiegogo", site: "https://www.indiegogo.com", paths: ["/explore/all", "/projects"], feeds: [], terms: "/about/terms" },
  { id: "makuake (Japan)", site: "https://www.makuake.com", paths: ["/discover/new/", "/project/x/", "/rss/"], feeds: ["/rss/", "/feed/", "/discover/new/rss/"], terms: "/pages/term/" },
  { id: "campfire (Japan)", site: "https://camp-fire.jp", paths: ["/projects", "/feed"], feeds: ["/feed", "/projects/feed", "/projects.rss"], terms: "/term" },
  { id: "greenfunding (Japan)", site: "https://greenfunding.jp", paths: ["/portals/search", "/feed"], feeds: ["/feed", "/rss"], terms: null },
  { id: "wadiz (Korea)", site: "https://www.wadiz.kr", paths: ["/web/wreward/main", "/web/main"], feeds: ["/rss", "/feed"], terms: null },
  { id: "zeczec (Taiwan)", site: "https://www.zeczec.com", paths: ["/categories", "/projects.atom"], feeds: ["/projects.atom", "/feed"], terms: null },
  { id: "prtimes (Japan's press wire)", site: "https://prtimes.jp", paths: ["/index.rdf", "/main/html/rd/p/1.html"], feeds: ["/index.rdf"], terms: null },
  { id: "google news feed", site: "https://news.google.com", paths: ["/rss/search", "/rss"], feeds: ["/rss/search?q=Makuake&hl=ja&gl=JP&ceid=JP:ja"], terms: null },
  { id: "euipo (EU designs)", site: "https://euipo.europa.eu", paths: ["/eSearch/", "/ohimportal/en/open-data"], feeds: [], terms: null },
  { id: "uspto open data", site: "https://data.uspto.gov", paths: ["/apis/", "/bulkdata/"], feeds: [], terms: null },
  { id: "1688", site: "https://www.1688.com", paths: ["/", "/offer/x.html"], feeds: [], terms: null },
  { id: "taobao", site: "https://www.taobao.com", paths: ["/", "/list/item/x.htm"], feeds: [], terms: null },
  { id: "xiaohongshu", site: "https://www.xiaohongshu.com", paths: ["/explore", "/search_result"], feeds: [], terms: null },
  { id: "douyin", site: "https://www.douyin.com", paths: ["/", "/search/x"], feeds: [], terms: null },
  { id: "naver shopping", site: "https://search.shopping.naver.com", paths: ["/best/home", "/search/all"], feeds: [], terms: null },
  { id: "rakuten ranking", site: "https://ranking.rakuten.co.jp", paths: ["/", "/daily/"], feeds: [], terms: null },
  { id: "reddit", site: "https://www.reddit.com", paths: ["/r/gadgets/new", "/r/gadgets/.rss"], feeds: [], terms: null },
  { id: "tiktok", site: "https://www.tiktok.com", paths: ["/discover", "/tag/x"], feeds: [], terms: null },
];
const AUTO = /robot|spider|scrap|crawl|automat|data.?min|harvest|スクレイピング|クローリング|クローラ|自動|ロボット|크롤링|스크래핑|자동화|로봇/i;

async function get(url, accept = "*/*") {
  try {
    const r = await fetch(url, { headers: { "user-agent": UA, accept }, redirect: "follow", signal: AbortSignal.timeout(15_000) });
    const text = await r.text();
    return { status: r.status, type: r.headers.get("content-type") || "", text, url: r.url };
  } catch (e) { return { status: 0, type: "", text: "", err: String(e?.cause?.code || e?.name || e).slice(0, 40) }; }
}
const strip = (html) => html.replace(/<script\b[\s\S]*?<\/script\b[^>]*>|<style\b[\s\S]*?<\/style\b[^>]*>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/\s+/g, " ");

for (const d of DOORS) {
  console.log(`\n=== ${d.id} · ${d.site}`);
  const rb = await get(`${d.site}/robots.txt`, "text/plain");
  const page = rb.status === 200 && /^\s*<(?:!doctype\s+html|html)[\s>]/i.test(rb.text);
  console.log(`robots.txt: ${rb.status || rb.err}${page ? " (a web page, not a rules file: unreadable)" : ""}${rb.status === 200 && !page ? ` · ${rb.text.split("\n").length} lines` : ""}`);
  if (!page && (rb.status === 200 || rb.status === 404)) for (const p of d.paths) console.log(`  ${p} → ${robotsAllows(rb.status, rb.status === 200 ? rb.text : "", p) ? "allowed" : "DISALLOWED"}`);
  for (const f of d.feeds) {
    const allowed = !page && (rb.status === 200 || rb.status === 404) && robotsAllows(rb.status, rb.status === 200 ? rb.text : "", f.split("?")[0]);
    if (!allowed) { console.log(`  feed ${f}: not asked (robots closes it or is unreadable)`); continue; }
    const r = await get(`${d.site}${f}`, "application/atom+xml, application/rss+xml, application/xml, text/xml");
    const items = (r.text.match(/<(?:item|entry)[\s>]/g) || []).length;
    const xml = /xml|rss|atom/i.test(r.type) || /^\s*<\?xml|<rss|<feed/i.test(r.text);
    console.log(`  feed ${f}: ${r.status || r.err} · ${r.type.split(";")[0] || "-"} · ${xml ? `${items} entries` : "not a feed"}`);
    if (xml && items) console.log(`    first titles: ${[...r.text.matchAll(/<title[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/g)].slice(1, 4).map((m) => m[1].replace(/\s+/g, " ").trim().slice(0, 70)).join(" | ")}`);
  }
  if (d.terms) {
    const t = await get(`${d.site}${d.terms}`, "text/html");
    const lines = t.status === 200 ? strip(t.text).split(/(?<=[.。!?])\s+/).filter((s) => AUTO.test(s) && s.length < 600).slice(0, 4) : [];
    console.log(`  terms ${d.terms}: ${t.status || t.err}${lines.length ? "" : " · no sentence about automated reading found in the page as served"}`);
    for (const l of lines) console.log(`    “${l.trim().slice(0, 300)}”`);
  }
}
