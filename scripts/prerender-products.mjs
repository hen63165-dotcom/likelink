// After `vite build` (npm "postbuild"): give every catalog product its own
// HTML entry, so a shared /p/<id> link shows THAT product — its title, photo
// and price — in WhatsApp, Facebook, Telegram and search results, on a static
// host with no server (Netlify today). The page is the same app shell people
// always get; only the <head> differs. Vercel keeps rendering /p/:id with
// api/og.mjs; both use the one builder, buildProductSeo (surfaces.js).
//
// The products come from the catalog copy the site ships
// (public/snapshot/kv.json), filtered exactly like the public site
// (buildPublicGraph: approved, attributed, own affiliate link). Media served
// by our own cloud is dropped first (withoutCloudMedia), so no preview points
// at a file that may not answer.
//
// Also writes sitemap-static.xml (served at /sitemap.xml on Netlify by
// public/_redirects; on Vercel /sitemap.xml stays the dynamic feed).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildPublicGraph } from "../src/lib/publicDiscovery.js";
import { buildProductSeo, canonicalProduct } from "../src/lib/discovery/surfaces.js";
import { withoutCloudMedia } from "../src/lib/catalogSnapshot.js";
import { PRODUCTION_ORIGIN } from "../src/constants/domain.js";
import { CANONICAL_ORIGIN } from "../src/lib/siteHosts.js";
import { GUIDE_CHECK_PATHS, SECTION_SEO, guideCheckSeo, saleSeo, sectionSeo } from "../src/lib/publicSeo.js";
import { SALE_PATHS, SALE_SEASONS } from "../src/lib/saleSeason.js";
import { GUIDE } from "../src/lib/guide.js";
import { getCreatorSEO } from "../src/lib/seo.js";
import { INDEX_ROBOTS } from "../src/constants/seo.js";
import { withRadarMain } from "../src/lib/growth/radarStatic.js";
import { withRadarAlternates, withRadarMainEn } from "../src/lib/radar/staticEn.js";
import { withHomeMain } from "../src/lib/v2Home.js";
import { sanitizeBoard } from "../src/lib/growth/radarBoard.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SAFE_ID = /^[A-Za-z0-9_-]{1,80}$/;

const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const jsonLdSafe = (obj) => JSON.stringify(obj).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");

function setMeta(html, attr, key, value) {
  const re = new RegExp(`<meta\\s+${attr}="${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"\\s+content="[^"]*"\\s*/?>`);
  const tag = `<meta ${attr}="${key}" content="${esc(value)}" />`;
  return re.test(html) ? html.replace(re, tag) : html.replace("</head>", `    ${tag}\n  </head>`);
}

/** The app shell's <head>, rewritten for one product. */
export function productHead(shell, seo, alt = "") {
  let html = shell.replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(seo.title)}</title>`);
  html = setMeta(html, "name", "description", seo.description);
  html = setMeta(html, "name", "robots", seo.robots);
  html = html.replace(/<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/, `<link rel="canonical" href="${esc(seo.canonical)}" />`);
  html = setMeta(html, "property", "og:type", "product");
  html = setMeta(html, "property", "og:url", seo.og.url);
  html = setMeta(html, "property", "og:title", seo.og.title);
  html = setMeta(html, "property", "og:description", seo.og.description);
  html = setMeta(html, "property", "og:image", seo.og.image);
  html = setMeta(html, "property", "og:image:alt", alt || seo.og.title);
  html = setMeta(html, "name", "twitter:title", seo.og.title);
  html = setMeta(html, "name", "twitter:description", seo.og.description);
  html = setMeta(html, "name", "twitter:image", seo.og.image);
  if (seo.jsonLd) html = html.replace("</head>", `    ${pageJsonLd(seo.jsonLd)}\n  </head>`);
  return html;
}

// The page's own JSON-LD carries the id the app's updatePageSEO replaces
// (src/lib/seo.js setJsonLd), so after load there is one, not two.
const pageJsonLd = (data) => `<script type="application/ld+json" id="likelink-jsonld">${jsonLdSafe(data)}</script>`;

/** The app shell's <head> for a public section page (title, description, canonical, card). */
export function pageHead(shell, { title, description, canonical, jsonLd = null, image = "", type = "website" }) {
  let html = shell.replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(title)}</title>`);
  html = setMeta(html, "name", "description", description);
  html = setMeta(html, "name", "robots", INDEX_ROBOTS);
  html = html.replace(/<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/, `<link rel="canonical" href="${esc(canonical)}" />`);
  html = setMeta(html, "property", "og:type", type);
  html = setMeta(html, "property", "og:url", canonical);
  html = setMeta(html, "property", "og:title", title);
  html = setMeta(html, "property", "og:description", description);
  if (image) html = setMeta(html, "property", "og:image", image);
  html = setMeta(html, "name", "twitter:title", title);
  html = setMeta(html, "name", "twitter:description", description);
  if (image) html = setMeta(html, "name", "twitter:image", image);
  if (jsonLd) html = html.replace("</head>", `    ${pageJsonLd(jsonLd)}\n  </head>`);
  return html;
}

/** Section pages a search can land on, each with its own head (publicSeo.js — the same head the app sets). */
export function sectionPages(origin = CANONICAL_ORIGIN) {
  // The sections, then one answer page per guide check (/guide/<id>): the
  // question people search, each with its own head.
  return [...Object.keys(SECTION_SEO).map((type) => sectionSeo(type, { origin })),
    ...GUIDE.checks.map((c) => guideCheckSeo(c.id, { origin })),
    // The sale-season pages (/11-11): what people search that week.
    ...Object.keys(SALE_SEASONS).map((id) => saleSeo(id, { origin }))];
}

/** A creator's storefront head (the same getCreatorSEO the app uses). */
export function creatorPage(creator, products, origin = CANONICAL_ORIGIN) {
  const seo = getCreatorSEO(creator, products);
  const canonical = `${origin}/u/${encodeURIComponent(creator.slug)}`;
  return { path: `/u/${creator.slug}`, title: seo.title, description: seo.description, canonical, image: /^https?:\/\//i.test(seo.image || "") ? seo.image : "", type: "profile", jsonLd: seo.jsonLd };
}

export function sitemapXml(origin, paths, today) {
  const urls = paths.map((p) => `  <url><loc>${esc(`${origin}${p}`)}</loc><lastmod>${today}</lastmod></url>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

/** Products and creators the public site lists, from the shipped catalog copy. */
export function listedFromSnapshot(doc) {
  const keys = doc?.keys || {};
  const products = withoutCloudMedia("marketplace:products", Array.isArray(keys["marketplace:products"]) ? keys["marketplace:products"] : []);
  const marketers = Array.isArray(keys["marketplace:marketers"]) ? keys["marketplace:marketers"] : [];
  const graph = buildPublicGraph({ products, marketers, collections: [], clicks: [], videos: [] });
  const raw = new Map(products.map((p) => [p.id, p]));
  const owners = new Map(marketers.map((m) => [m.id, m]));
  return {
    // The public product (the raw record, its description without unverified
    // store claims) — the same object the app hands to buildProductSeo.
    products: graph.products.filter((p) => SAFE_ID.test(String(p.id)) && raw.has(p.id)).map((p) => ({ product: p, owner: owners.get(p.marketerId) })).filter((x) => x.product && x.owner),
    creators: graph.creators.filter((c) => SAFE_ID.test(String(c.slug))),
    graph,
  };
}

// `catalog`: the catalog doc to publish (the build passes the copy merged with
// the live cloud, scripts/catalog/live-catalog.mjs); without it, the copy alone.
export function prerender({ dist = join(ROOT, "dist"), snapshot = join(ROOT, "public/snapshot/kv.json"), origin = CANONICAL_ORIGIN, now = new Date(), catalog = null, radarBoard = null } = {}) {
  // Serve the same matching rules as /magic on the standalone deal check.
  if (existsSync(join(dist, "deal-check.html"))) writeFileSync(join(dist, "receipt-match.js"), readFileSync(join(ROOT,"src/lib/growth/openReceipt.js")));
  const shellPath = join(dist, "index.html");
  if (!existsSync(shellPath) || (!catalog && !existsSync(snapshot))) return { pages: 0, skipped: true };
  const shell = readFileSync(shellPath, "utf8");
  const { products, creators, graph } = listedFromSnapshot(catalog || JSON.parse(readFileSync(snapshot, "utf8")));
  const rules = [];
  for (const { product, owner } of products) {
    const seo = buildProductSeo(canonicalProduct(product, owner, origin));
    mkdirSync(join(dist, "p"), { recursive: true });
    writeFileSync(join(dist, "p", `${product.id}.html`), productHead(shell, seo, String(product.title || "")));
    rules.push(`/p/${product.id}  /p/${product.id}.html  200`);
  }
  for (const page of sectionPages(origin)) {
    const file = `${page.path.slice(1)}.html`;
    mkdirSync(dirname(join(dist, file)), { recursive: true });
    // /radar's first paint carries the radar's own facts (radarStatic.js), not the home page's line:
    // AI engines and readers without JavaScript judged it from that line alone (2026-11-19).
    const head = pageHead(shell, page);
    // /en/radar is an English document with the radar's facts in English (the owner, 2.12); both radar addresses
    // name each other for search engines.
    const body = page.path === "/magic" ? head.replace(/<main>[\s\S]*?<\/main>/, `<main>
          <h1>כפתור הקסם · בדיקת מוצר</h1>
          <p>הכינו שם מוצר או קישור לחנות. כשהבדיקה תיטען תוכלו להדביק את הקישור ולראות אילו נתונים זמינים על המוצר.</p>
          <nav aria-label="בדיקות נוספות"><a href="/early">בחירות קודמות ותוצאות</a> · <a href="/radar">רדאר הטרנדים</a></nav>
        </main>`) : page.path === "/radar" ? withRadarMain(head, radarBoard) : page.path === "/en/radar" ? withRadarMainEn(head, radarBoard) : head;
    writeFileSync(join(dist, file), page.path === "/radar" || page.path === "/en/radar" ? withRadarAlternates(body, origin) : body);
    rules.push(`${page.path}  /${file}  200`);
  }
  // Creator storefronts (/u/<slug>): the link a creator puts in a bio, and a
  // page Google should index as itself, not as a copy of the home page.
  for (const creator of creators) {
    const page = creatorPage(creator, creator.productIds.map((id) => graph.byId.get(id)).filter(Boolean), origin);
    mkdirSync(join(dist, "u"), { recursive: true });
    writeFileSync(join(dist, "u", `${creator.slug}.html`), pageHead(shell, page));
    rules.push(`/u/${creator.slug}  /u/${creator.slug}.html  200`);
  }
  // The home is Radar V2 (the owner, 29.11): its first paint says what a person reads there, not the
  // creators' line every other page keeps (/shop is the creators' home now).
  writeFileSync(shellPath, withHomeMain(shell));
  // The per-product and section rules go before the SPA fallback.
  const redirectsPath = join(dist, "_redirects");
  if (existsSync(redirectsPath) && rules.length) {
    const text = readFileSync(redirectsPath, "utf8");
    const at = text.search(/^\/\*\s+\/index\.html\s+200\s*$/m);
    const block = `# Product, section and creator pages with their own head (scripts/prerender-products.mjs)\n${rules.join("\n")}\n\n`;
    writeFileSync(redirectsPath, at >= 0 ? text.slice(0, at) + block + text.slice(at) : `${text}\n${block}`);
  }
  const today = now.toISOString().slice(0, 10);
  const paths = ["/", "/shop", "/discover", "/products", "/creators", "/reels", "/trends", "/collections", "/deals", "/guide", ...GUIDE_CHECK_PATHS, ...SALE_PATHS, "/size", "/magic", "/early", "/deal-check", "/radar-data", "/radar", "/en/radar", "/ledger", "/radar-pro", "/join", "/keys", "/api-keys", "/pricing", "/legal",
    ...creators.map((c) => `/u/${c.slug}`), ...products.map(({ product }) => `/p/${product.id}`)];
  writeFileSync(join(dist, "sitemap-static.xml"), sitemapXml(origin, paths, today));
  return { pages: products.length, urls: paths.length };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // Every product the live cloud lists gets its own page and sitemap entry,
  // not only the copy's (PRERENDER_LIVE=0 builds from the copy alone).
  const snapshotPath = join(ROOT, "public/snapshot/kv.json");
  let catalog = null, note = "copy only";
  if (process.env.PRERENDER_LIVE !== "0" && existsSync(snapshotPath)) {
    const { buildCatalog } = await import("./catalog/live-catalog.mjs");
    const built = await buildCatalog(JSON.parse(readFileSync(snapshotPath, "utf8")));
    // The CDN copies of the live rows (16.12): the same read, cached for this build; nothing new is asked.
    try {
      const { loadLiveKeys, writeCdnCopies } = await import("./catalog/live-catalog.mjs");
      const live = await loadLiveKeys();
      if (live.ok) console.log(`[prerender] CDN copies of the live rows: ${writeCdnCopies(join(ROOT, "dist"), live.raw).join(", ") || "none"}`);
    } catch (e) { console.warn(`[prerender] CDN copies skipped: ${e?.message || e}`); }
    catalog = built.doc;
    note = built.live === "ok" ? `copy + ${built.added} live products` : `copy only (live catalog: ${built.live})`;
  }
  // The public radar board (the same file /radar falls back to), for today's numbers on its first
  // paint; a failed read writes the fixed facts only.
  let radarBoard = null;
  if (process.env.PRERENDER_LIVE !== "0") {
    try {
      const res = await fetch("https://hen63165-dotcom.github.io/likelink/radar/board.json", { signal: AbortSignal.timeout(8000) });
      if (res.ok) radarBoard = sanitizeBoard(await res.json());
    } catch { /* fixed facts only */ }
  }
  const result = prerender({ catalog, radarBoard });
  // 📣 The radar's public feed on the main host too (radarFeed.js), from the same public board.
  let radarCard = null;
  if (radarBoard && existsSync(join(ROOT, "dist"))) {
    const { radarFeed } = await import("../src/lib/growth/radarFeed.js");
    mkdirSync(join(ROOT, "dist/radar"), { recursive: true });
    writeFileSync(join(ROOT, "dist/radar/feed.xml"), radarFeed(radarBoard));
    // 📦 The radar as data (radarDataset.js): the sealed history and every open file, from the same
    // board and the public price index; an unread index leaves its part null.
    const { datasetCard } = await import("../src/lib/growth/radarDataset.js");
    let priceIndex = null;
    try {
      const res = await fetch("https://hen63165-dotcom.github.io/likelink/radar/prices/index.json", { signal: AbortSignal.timeout(8000) });
      if (res.ok) priceIndex = await res.json();
    } catch { /* the card says null */ }
    const card = datasetCard(radarBoard, priceIndex);
    writeFileSync(join(ROOT, "dist/radar/dataset.json"), `${JSON.stringify(card, null, 1)}\n`);
    radarCard = card;
    // 🔍 The reviewer's kit (src/lib/radar/auditKit.js; the owner, 6.12): every statement of the radar with its
    // numbers, the bar written in advance and its status, the day's signed root, for anyone to recompute with
    // /audit.py. Written only from a readable board.
    // One door for both radars (the owner, 6.12): Radar 2's public proof manifest and that day's offline bundle
    // go into the same kit, so the same script checks Radar 2's chain too; an unread manifest leaves it out.
    const { auditKit, auditHtml } = await import("../src/lib/radar/auditKit.js");
    let v2 = null, v2Bundle = null;
    try {
      const res = await fetch(`${PRODUCTION_ORIGIN}/.well-known/likelink-proof.json`, { signal: AbortSignal.timeout(8000) });
      if (res.ok) v2 = await res.json();
      const url = String(v2?.bundle_url || "");
      if (url.startsWith(`${PRODUCTION_ORIGIN}/api/v2/bundle/`)) {
        const b = await fetch(url, { signal: AbortSignal.timeout(8000) });
        if (b.ok) v2Bundle = await b.json();
      }
    } catch { /* the kit carries the first radar alone */ }
    const kit = auditKit(radarBoard, { v2, v2Bundle });
    writeFileSync(join(ROOT, "dist/audit.json"), `${JSON.stringify(kit, null, 1)}\n`);
    writeFileSync(join(ROOT, "dist/audit.html"), auditHtml(kit));
    // 🏁 The five conditions (src/lib/radar/fiveConditions.js; the owner, 9.12): each condition an outside audit named
    // for leading the market, measured from the same board and Radar 2's public seat counter; an unread counter is
    // "in test", never a pass.
    const { fiveConditions, fiveHtml } = await import("../src/lib/radar/fiveConditions.js");
    let plans = null;
    try {
      const res = await fetch(`${PRODUCTION_ORIGIN}/api/v2/plans`, { signal: AbortSignal.timeout(8000) });
      if (res.ok) plans = await res.json();
    } catch { /* condition 5 stays in test */ }
    // 🔁 The edge loop (src/lib/radar/edgeLoop.js; the owner, 16.12): memory, learning and prediction as one
    // mechanism, read from the public graded cases; an unread file leaves the page out.
    try {
      const res = await fetch("https://hen63165-dotcom.github.io/likelink/radar/backtest.json", { signal: AbortSignal.timeout(15000) });
      if (res.ok) {
        const { edgeReading, edgeHtml } = await import("../src/lib/radar/edgeLoop.js");
        const reading = edgeReading(await res.json());
        writeFileSync(join(ROOT, "dist/edge.json"), `${JSON.stringify(reading, null, 1)}\n`);
        writeFileSync(join(ROOT, "dist/edge.html"), edgeHtml(reading));
      }
    } catch { /* the page waits for a readable file */ }
    const five = fiveConditions(radarBoard, { plans });
    writeFileSync(join(ROOT, "dist/five.json"), `${JSON.stringify(five, null, 1)}\n`);
    writeFileSync(join(ROOT, "dist/five.html"), fiveHtml(five));
  }
  // /llms.txt carries the radar's record as of this build (radarDataset.js auditLines); without a
  // readable board the marker line is simply removed.
  if (existsSync(join(ROOT, "dist/llms.txt"))) {
    const { withAuditLines } = await import("../src/lib/growth/radarDataset.js");
    const llms = join(ROOT, "dist/llms.txt");
    writeFileSync(llms, withAuditLines(readFileSync(llms, "utf8"), radarCard));
  }
  console.log(result.skipped ? "prerender: no dist/ or catalog copy, skipped" : `prerender: ${result.pages} product pages, sitemap with ${result.urls} urls (${note})`);
}
