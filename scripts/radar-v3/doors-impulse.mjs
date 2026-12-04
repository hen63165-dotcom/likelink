// 🍬 Where a cheap, fun thing is shown first (the owner, 4.12: "the sources where impulse hits are really
// born… Korea and Japan, where a squishy starts to run"). Read once from a runner, nothing kept:
//   • feeds of the press and the makers of cheap fun things in Japan, Korea and the West (capsule toys,
//     100-yen shops, stationery, novelty finds), each after its own robots.txt: status, entries, how
//     many carry a picture in the feed itself, and the newest entry's day. Counts only, never a title;
//   • the rules of the official doors the hunter may use next, in their owners' own words: the
//     sentences of YouTube's API policies about metrics made from its data and about keeping data, and
//     the quota table. Public documentation, quoted so a decision rests on the text and not on memory.
//   node scripts/radar-v3/doors-impulse.mjs
import { robotsAllows } from "../../src/lib/growth/israelGap.js";
import { parseLaunches } from "../../radar-v3/lib/hunter.js";

const UA = "LikeLink2-radar/1.0 (+https://likelink2.vercel.app/radar)";

export const FEEDS = [
  // Japan: 100-yen shops, capsule toys, stationery, zakka.
  { id: "enuchi (Japan, zakka and 100-yen shops)", site: "https://enuchi.jp", paths: ["/feed", "/rss", "/index.xml"] },
  { id: "entabe (Japan)", site: "https://entabe.jp", paths: ["/feed", "/rss", "/index.xml"] },
  { id: "rocketnews24 (Japan)", site: "https://rocketnews24.com", paths: ["/feed/"] },
  { id: "iemone (Japan)", site: "https://iemone.jp", paths: ["/feed", "/feed/"] },
  { id: "yomuno (Japan)", site: "https://yomuno.jp", paths: ["/feed", "/rss"] },
  { id: "pouch (Japan)", site: "https://youpouch.com", paths: ["/feed/"] },
  { id: "hobby watch (Japan)", site: "https://hobby.watch.impress.co.jp", paths: ["/data/rss/1.0/hbw/feed.rdf"] },
  { id: "buntobi (Japan, stationery trade)", site: "https://www.buntobi.com", paths: ["/feed", "/feed/", "/rss", "/atom.xml", "/index.xml"] },
  { id: "dtimes (Japan, character goods)", site: "https://dtimes.jp", paths: ["/feed/"] },
  { id: "prtimes (Japan's press wire)", site: "https://prtimes.jp", paths: ["/index.rdf"] },
  { id: "kitan club (capsule toys)", site: "https://kitan.jp", paths: ["/feed/", "/feed"] },
  { id: "qualia (capsule toys)", site: "https://www.qualia-45.jp", paths: ["/feed/", "/feed"] },
  { id: "toys cabin (capsule toys)", site: "https://toyscabin.com", paths: ["/feed/", "/feed"] },
  { id: "yell (capsule toys)", site: "https://www.yell-world.jp", paths: ["/feed/", "/feed"] },
  { id: "so-ta (capsule toys)", site: "https://so-ta.com", paths: ["/feed/", "/feed"] },
  { id: "stasto (capsule toys)", site: "https://www.stasto.jp", paths: ["/feed/", "/feed"] },
  { id: "bushiroad creative (capsule toys)", site: "https://bushiroad-creative.com", paths: ["/feed", "/feed/"] },
  { id: "re-ment (miniatures)", site: "https://www.re-ment.co.jp", paths: ["/feed/", "/feed"] },
  { id: "gashapon (Bandai)", site: "https://gashapon.jp", paths: ["/feed/", "/rss", "/news/rss.xml"] },
  { id: "takara tomy arts", site: "https://www.takaratomy-arts.co.jp", paths: ["/feed/", "/rss.xml", "/rss"] },
  { id: "gacha lab", site: "https://gachagacha-lab.com", paths: ["/feed/"] },
  { id: "japan trend shop", site: "https://www.japantrendshop.com", paths: ["/rss", "/feed"] },
  // Korea.
  { id: "insight (Korea)", site: "https://www.insight.co.kr", paths: ["/rss", "/rss/all.xml", "/feed"] },
  { id: "wikitree (Korea)", site: "https://www.wikitree.co.kr", paths: ["/rss", "/feed", "/rss/all.xml"] },
  { id: "tumblbug (Korea, crowdfunding of small goods)", site: "https://tumblbug.com", paths: ["/feed", "/rss", "/discover.atom"] },
  { id: "design db (Korea)", site: "https://www.designdb.com", paths: ["/rss", "/feed"] },
  // The West: novelty finds, toy inventors, kawaii.
  { id: "the green head", site: "https://www.thegreenhead.com", paths: ["/feed", "/rss", "/feeds/all.rss"] },
  { id: "incredible things", site: "https://incrediblethings.com", paths: ["/feed/"] },
  { id: "awesome inventions", site: "https://www.awesomeinventions.com", paths: ["/feed/"] },
  { id: "the gadget flow", site: "https://thegadgetflow.com", paths: ["/feed/"] },
  { id: "geeky gadgets", site: "https://www.geeky-gadgets.com", paths: ["/feed/"] },
  { id: "geekalerts", site: "https://www.geekalerts.com", paths: ["/feed/"] },
  { id: "technabob", site: "https://technabob.com", paths: ["/feed/"] },
  { id: "dude i want that", site: "https://www.dudeiwantthat.com", paths: ["/rss.xml", "/feed", "/feed.xml", "/rss/"] },
  { id: "neatorama", site: "https://www.neatorama.com", paths: ["/feed", "/feed/"] },
  { id: "cool material", site: "https://coolmaterial.com", paths: ["/feed/"] },
  { id: "mojo nation (toy inventors)", site: "https://mojo-nation.com", paths: ["/feed/"] },
  { id: "the pop insider", site: "https://thepopinsider.com", paths: ["/feed/"] },
  { id: "kidscreen", site: "https://kidscreen.com", paths: ["/feed/"] },
  { id: "toy news international", site: "https://toynewsi.com", paths: ["/rss.php", "/feed"] },
  { id: "modes4u blog (kawaii)", site: "https://www.modes4u.com", paths: ["/en/blog/feed/", "/blog/feed/"] },
  { id: "blippo blog (kawaii)", site: "https://www.blippo.com", paths: ["/blogs/news.atom", "/blogs/blog.atom"] },
  { id: "kawaii kakkoii sugoi", site: "https://www.kawaiikakkoiisugoi.com", paths: ["/feed/"] },
  { id: "tokyo otaku mode news", site: "https://otakumode.com", paths: ["/news/feed", "/feed"] },
  { id: "grape (Japan, English)", site: "https://grapee.jp", paths: ["/en/feed/", "/feed", "/en/feed"] },
];

/** Public documentation whose own words decide what the hunter may do. Sentences with these words are printed. */
export const DOCS = [
  { id: "youtube api: developer policies", url: "https://developers.google.com/youtube/terms/developer-policies", words: /derived|aggregat|independently calculated|metric|30 calendar days|store|refresh|insight/i, max: 40 },
  { id: "youtube api: derived metrics policy", url: "https://developers.google.com/youtube/terms/derived-metrics-policy", words: /./, max: 60 },
  { id: "youtube api: quota costs", url: "https://developers.google.com/youtube/v3/determine_quota_cost", words: /search\.list|10,000|default quota|per day|videos\.list|channels\.list|playlistItems\.list|reset/i, max: 25 },
  { id: "rakuten web service: ichiba ranking", url: "https://webservice.rakuten.co.jp/documentation/ichiba-item-ranking", words: /openapi|applicationId|accessKey|Referer|Origin|genreId|period|realtime|https:\/\//i, max: 30 },
  { id: "naver: shopping search api", url: "https://developers.naver.com/docs/serviceapi/search/shopping/shopping.md", words: /openapi\.naver|X-Naver|sort|date|25,000|하루|lprice|mallName|category1|productType/i, max: 30 },
  { id: "naver: datalab shopping insight", url: "https://developers.naver.com/docs/serviceapi/datalab/shopping/shopping.md", words: /openapi\.naver|X-Naver|1,000|하루|category|keyword|timeUnit/i, max: 25 },
];

async function get(url, accept = "*/*") {
  try {
    const r = await fetch(url, { headers: { "user-agent": UA, accept, "accept-language": "en" }, redirect: "follow", signal: AbortSignal.timeout(15_000) });
    return { status: r.status, type: (r.headers.get("content-type") || "").split(";")[0], text: await r.text() };
  } catch (e) { return { status: 0, type: "", text: "", err: String(e?.cause?.code || e?.name || e).slice(0, 40) }; }
}
const rules = async (site) => {
  const rb = await get(`${site}/robots.txt`, "text/plain");
  const page = rb.status === 200 && /^\s*<(?:!doctype\s+html|html)[\s>]/i.test(rb.text);
  const readable = !page && (rb.status === 200 || rb.status === 404);
  return { label: `${rb.status || rb.err}${page ? " (a web page, not a rules file)" : ""}`, allows: (p) => readable && robotsAllows(rb.status, rb.status === 200 ? rb.text : "", p.split("?")[0]) };
};

/**
 * A page's readable text, cut into sentences, for a log line only (never shown as a page, never trusted
 * as markup). Tags are dropped whole, whatever they are; an entity is decoded in ONE pass, so a text
 * like "&amp;lt;" stays the text "&lt;" and is never read a second time as a tag.
 */
const ENTITIES = { "&nbsp;": " ", "&amp;": "&", "&#39;": "'", "&rsquo;": "'", "&quot;": '"', "&ldquo;": '"', "&rdquo;": '"', "&lt;": "<", "&gt;": ">" };
export function sentencesOf(html = "") {
  // Only what stands outside "<…>" is kept: a script's or a style's own text is cut with its block first.
  const outside = String(html || "").split(/<script\b[\s\S]*?<\/script[^>]*>|<style\b[\s\S]*?<\/style[^>]*>/gi).join("\n").replace(/<\/(?:p|li|h\d|td|tr|div)[^>]*>/gi, "\n").replace(/<[^>]*>/g, " ");
  const text = outside.replace(/&(?:nbsp|amp|#39|rsquo|quot|ldquo|rdquo|lt|gt);/g, (e) => ENTITIES[e]).replace(/[ \t]+/g, " ");
  return text.split(/\n+|(?<=[.!?。])\s+(?=[A-Z0-9"(\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af])/).map((s) => s.trim()).filter((s) => s.length >= 25 && s.length <= 700);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  console.log("=== feeds of cheap fun things, each after its own robots.txt (counts only)");
  for (const f of FEEDS) {
    const rb = await rules(f.site);
    let line = null;
    for (const p of f.paths) {
      if (!rb.allows(p)) { line ??= `robots ${rb.label} · ${p} closed or unreadable`; continue; }
      const r = await get(`${f.site}${p}`, "application/atom+xml, application/rss+xml, application/xml, text/xml");
      const entries = r.status === 200 ? parseLaunches(r.text, new Date().toISOString().slice(0, 10)) : [];
      if (entries.length) {
        const blocks = r.text.match(/<item[\s>][\s\S]*?<\/item>|<entry[\s>][\s\S]*?<\/entry>/g) || [];
        const withImage = blocks.filter((b) => /<media:(?:content|thumbnail)[^>]+url=|<enclosure[^>]+type="image|<img[^>]+src=|&lt;img[^&]+src=/i.test(b)).length;
        const newest = entries.map((e) => e.d).sort().pop();
        line = `robots ${rb.label} · ${p} · ${r.status} · ${entries.length} entries · with a picture in the feed ${withImage} · newest ${newest}`;
        break;
      }
      line = `robots ${rb.label} · ${p} · ${r.status || r.err} · ${r.type || "-"} · no entries`;
    }
    console.log(`${f.id}: ${line}`);
  }

  console.log("\n=== the official doors' own rules, in their owners' words (public documentation)");
  for (const d of DOCS) {
    const site = new URL(d.url).origin;
    const rb = await rules(site);
    if (!rb.allows(new URL(d.url).pathname)) { console.log(`\n--- ${d.id}: robots ${rb.label} · not read`); continue; }
    const r = await get(d.url, "text/html, text/markdown, */*");
    const all = r.status === 200 ? sentencesOf(r.text) : [];
    const hit = all.filter((s) => d.words.test(s)).slice(0, d.max);
    console.log(`\n--- ${d.id}: ${r.status || r.err} · ${all.length} sentences · ${hit.length} quoted`);
    for (const s of hit) console.log(`  · ${s}`);
  }
}
