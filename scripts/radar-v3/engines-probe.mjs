// 🌐 A probe of the world's other search boxes and open doors (the owner, 23.12: "not only AliExpress, not only what
// Google opens"). For each door: its own robots.txt is read first (RFC 9309, the radar's own reader); only a door its
// rules leave open is asked, once, for one plain product phrase; the log prints the status and how many completions
// came back — never a completion's text. Nothing kept.   node scripts/radar-v3/engines-probe.mjs
import { robotsAllows } from "../../src/lib/growth/israelGap.js";

const UA = "LikeLink2-radar/1.0 (+https://likelink.ai)";
const Q = "squishy toy";
const q = encodeURIComponent(Q);
const DOORS = [
  { id: "yandex (RU, KZ, BY, TR)", url: `https://suggest.yandex.com/suggest-ya.cgi?v=4&part=${q}&uil=en` },
  { id: "bing (40+ markets)", url: `https://api.bing.com/osjson.aspx?query=${q}&market=en-US` },
  { id: "yahoo", url: `https://ff.search.yahoo.com/gossip?command=${q}&output=json&nresults=10` },
  { id: "yahoo japan", url: `https://ff.search.yahoo.co.jp/gossip?command=${q}&output=json&nresults=10` },
  { id: "seznam (CZ)", url: `https://suggest.seznam.cz/fulltext/cs?phrase=${q}&count=10&format=json-2` },
  { id: "qwant (EU)", url: `https://api.qwant.com/v3/suggest?q=${q}&locale=fr_FR` },
  { id: "brave", url: `https://search.brave.com/api/suggest?q=${q}` },
  { id: "ecosia", url: `https://ac.ecosia.org/autocomplete?q=${q}&type=list` },
  { id: "yahoo japan (assist)", url: `https://assist-search.yahooapis.jp/SuggestSearchService/V5/webassistSearch?query=${q}&output=json` },
  { id: "daum (Korea)", url: `https://suggest.search.daum.net/sushi/opensearch/pc?q=${q}` },
  { id: "coc coc (Vietnam)", url: `https://coccoc.com/composer/autocomplete?q=${q}` },
  { id: "mail.ru (Russia)", url: `https://suggests.go.mail.ru/sg_u?q=${q}` },
  { id: "rambler (Russia)", url: `https://nova.rambler.ru/suggest?v=3&query=${q}` },
  { id: "sogou (China)", url: `https://www.sogou.com/suggnew/ajajjson?key=${q}&type=web` },
  { id: "startpage", url: `https://www.startpage.com/suggestions?q=${q}&format=opensearch` },
  { id: "mojeek", url: `https://api.mojeek.com/suggest?q=${q}` },
  { id: "yep", url: `https://api.yep.com/ac/?query=${q}` },
  { id: "ask", url: `https://amg-ss.ask.com/query?q=${q}&li=ff&sstype=prefix` },
  { id: "aol", url: `https://search.aol.com/sugg/gossip/gossip-us-ura/?command=${q}&output=sd1` },
  { id: "swisscows", url: `https://api.swisscows.com/suggest?query=${q}&locale=en-US` },
  { id: "naver shopping box (Korea)", url: `https://ac.shopping.naver.com/ac?q=${q}&frm=shopping` },
  { id: "wikipedia search box (300 languages)", url: `https://en.wikipedia.org/w/rest.php/v1/search/title?q=${q}&limit=5` },
  { id: "yandex market box", url: `https://suggest.market.yandex.ru/suggest-market?part=${q}` },
  { id: "mercado libre trends (Brazil)", url: "https://api.mercadolibre.com/trends/MLB" },
  { id: "brazil customs (Comex Stat)", url: "https://api-comexstat.mdic.gov.br/general/dates/updated" },
  { id: "japan customs (e-Stat)", url: "https://www.e-stat.go.jp/en/stat-search/files?page=1&toukei=00350300" },
  { id: "canada trade (open data)", url: "https://www150.statcan.gc.ca/t1/wds/rest/getAllCubesListLite" },
];
const get = async (url, ms = 12000) => {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(url, { headers: { "user-agent": UA, accept: "*/*" }, signal: c.signal, redirect: "follow" }); return { status: r.status, text: (await r.text()).slice(0, 200000), type: r.headers.get("content-type") || "" }; }
  catch (e) { return { status: 0, text: "", type: "", err: String(e?.name || e).slice(0, 30) }; }
  finally { clearTimeout(t); }
};
// How many strings an answer holds that contain the question's first word (a completion), whatever its shape.
export function completions(text = "", word = "squishy") {
  let n = 0;
  try { const walk = (x) => { if (typeof x === "string") { if (x.toLowerCase().includes(word)) n++; } else if (Array.isArray(x)) x.forEach(walk); else if (x && typeof x === "object") Object.values(x).forEach(walk); }; walk(JSON.parse(text.replace(/^[^\[{]*/, "").replace(/[^\]}]*$/, ""))); } catch { n = (text.toLowerCase().match(new RegExp(word, "g")) || []).length; }
  return n;
}
async function main() {
  for (const d of DOORS) {
    const u = new URL(d.url);
    const rb = await get(`${u.origin}/robots.txt`);
    const html = /<html|<!doctype/i.test(rb.text.slice(0, 300));
    const open = rb.status === 0 ? null : robotsAllows(rb.status, html ? "" : rb.text, u.pathname + u.search);
    if (open !== true && !(html && rb.status === 200)) { console.log(`door ${d.id}: robots ${rb.status || rb.err}${html ? " (a web page)" : ""} → ${open === false ? "CLOSED by its own rules, never asked" : "unread, never asked"}`); continue; }
    const a = await get(d.url);
    console.log(`door ${d.id}: robots ${rb.status}${html ? " (a web page, no rule read)" : ""} → open · answer ${a.status || a.err} ${a.type.split(";")[0]} · ${a.text.length} bytes · completions holding the word ${completions(a.text)}`);
  }
}
if (import.meta.url === `file://${process.argv[1]}`) main();
