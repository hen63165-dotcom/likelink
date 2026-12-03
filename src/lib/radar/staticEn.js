// What a reader without JavaScript sees on /en/radar (the owner, 2.12: "/en is all English"): the page's own
// facts in English, in an English document (lang="en", dir="ltr"), never the Hebrew home line. The same content
// the page shows after it loads, from the public board when the build could read it; without one, only the
// fixed facts. Both radar addresses name each other for search engines (hreflang he / en / x-default).
import { displayBoard, kpisOf, signalsOf, sourcesOf } from "./signals.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const fmt = (n) => Number(n).toLocaleString("en-US");
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const day = (d) => (typeof d === "string" && /^\d{4}-\d{2}-\d{2}/.test(d) ? `${MONTHS[Number(d.slice(5, 7)) - 1]} ${Number(d.slice(8, 10))}, ${d.slice(0, 4)}` : "");

/** The <main> of /en/radar's HTML. */
export function radarStaticMainEn(board = null) {
  const today = [];
  if (board && Array.isArray(board.concepts)) {
    const shown = displayBoard(board, "en");
    const { list } = signalsOf(shown, "en");
    const k = kpisOf(shown, list);
    const src = sourcesOf(shown);
    if (k.kinds) today.push(`<li>${fmt(k.kinds)} product kinds tracked daily${k.readingDay ? ` (the reading of ${esc(day(k.readingDay))})` : ""}.</li>`);
    if (Number.isFinite(k.ahead)) today.push(`<li>${fmt(k.ahead)} kinds where orders grow faster than new listings: demand ahead of supply.</li>`);
    if (k.sealedCalls) today.push(`<li>${fmt(k.sealedCalls)} calls locked and waiting for their public grade${k.nextCheck ? `, the first on ${esc(day(k.nextCheck))}` : ""}.</li>`);
    if (src.store) today.push(`<li>AliExpress answered ${fmt(src.store.answered)} of the ${fmt(src.store.asked)} requests in the latest reading.</li>`);
    if (src.searchCountries) today.push(`<li>Public Google and YouTube search suggestions read in ${fmt(src.searchCountries)} countries.</li>`);
    if (k.latest && /^\d+$/.test(String(k.latest.height || ""))) today.push(`<li>Verified on Bitcoin: the root of ${esc(day(k.latest.d))} is inside block <a href="${esc(k.latest.url)}">#${fmt(k.latest.height)}</a>.</li>`);
  }
  return `<main>
          <h1>LikeLink Radar: early supply and demand signals for ecommerce</h1>
          <p>For ecommerce sellers, brands and importers worldwide. Every morning the radar measures, for each product kind on AliExpress, how fast orders grow against how fast new listings appear, and reads public search suggestions in dozens of countries and open customs data.</p>
          <h2>How every call is proven</h2>
          <ul>
            <li>Every call is locked in advance: hashed with SHA-256 under one daily root and timestamped in Bitcoin through OpenTimestamps.</li>
            <li>Every call is graded in public on its due day, hits and misses alike.</li>
            <li>Anyone can recompute the seals and the grades from the open files.</li>
          </ul>${today.length ? `
          <h2>Today</h2>
          <ul>
            ${today.join("\n            ")}
          </ul>` : ""}
          <nav aria-label="LikeLink Radar">
            <a href="/en/radar#today">Today's signals</a> · <a href="/en/radar#proof">The proof</a> · <a href="/ledger">The open proof ledger</a> · <a href="/radar" hreflang="he" lang="he">עברית</a>
          </nav>
        </main>`;
}

/** /en/radar's whole first paint: an English document with the English <main>. */
export function withRadarMainEn(html, board = null) {
  return String(html)
    .replace(/<html lang="he" dir="rtl">/, '<html lang="en" dir="ltr">')
    .replace(/<div dir="rtl" lang="he" class="ll-first">/, '<div dir="ltr" lang="en" class="ll-first">')
    .replace(/<meta property="og:locale" content="he_IL" \/>\s*<meta property="og:locale:alternate" content="en_US" \/>/, '<meta property="og:locale" content="en_US" />\n    <meta property="og:locale:alternate" content="he_IL" />')
    .replace(/<main>[\s\S]*?<\/main>/, radarStaticMainEn(board));
}

/** The two radar addresses name each other (he, en, x-default = the Hebrew page). */
export function withRadarAlternates(html, origin) {
  const links = [
    `<link rel="alternate" hreflang="he" href="${esc(origin)}/radar" />`,
    `<link rel="alternate" hreflang="en" href="${esc(origin)}/en/radar" />`,
    `<link rel="alternate" hreflang="x-default" href="${esc(origin)}/radar" />`,
  ].join("\n    ");
  return String(html).replace("</head>", `    ${links}\n  </head>`);
}
