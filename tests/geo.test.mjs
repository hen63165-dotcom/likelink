// Search and answer engines (the owner, 2.12: "prepare the public site and /blindtest for organic
// exposure worldwide in search engines and AI, at ₪0, touching nothing of the radar").
// Pins: robots.txt names every search, retrieval and live-fetch crawler of 2026 and keeps the
// public pages open to each; /blindtest in both languages is indexable plain HTML with five
// question headings, each answered in 40–60 words, a fact table, a visible last-updated day,
// hreflang between the two languages, and JSON-LD (Organization, SoftwareApplication, FAQPage)
// whose questions and answers are exactly the visible ones and whose dateModified is the visible
// day; the pages' sitemap carries that day; IndexNow reads it; llms.txt starts with the key links.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PAGES, gitDay, pageEntries, pageUpdated, pagesSitemapXml } from "../scripts/seo/sitemap-pages.mjs";
import { INDEXNOW_KEY, notify } from "../scripts/indexnow.mjs";

const read = (f) => readFileSync(f, "utf8");
// 16.12, the owner: page heads, robots, sitemaps and llms.txt name likelink.ai (src/lib/siteHosts.js CANONICAL_ORIGIN).
const ORIGIN = "https://likelink.ai";
const PAGE_FILES = { he: "public/blindtest.html", en: "public/en/blindtest.html" };

// ── robots.txt ──
function robotsGroups(text) {
  const groups = [];
  let cur = null;
  let lastWasAgent = false;
  for (const raw of text.split("\n")) {
    const line = raw.replace(/#.*$/, "").trim();
    if (!line) continue;
    const [k, ...rest] = line.split(":");
    const key = k.trim().toLowerCase();
    const val = rest.join(":").trim();
    if (key === "user-agent") {
      if (!lastWasAgent) { cur = { agents: [], rules: [] }; groups.push(cur); }
      cur.agents.push(val.toLowerCase());
      lastWasAgent = true;
    } else {
      lastWasAgent = false;
      if (cur && (key === "allow" || key === "disallow")) cur.rules.push({ allow: key === "allow", path: val });
    }
  }
  return groups;
}
// RFC 9309: the longest matching rule wins, Allow on a tie; no rule = allowed.
function allowed(group, path) {
  let best = null;
  for (const r of group.rules) {
    if (!r.path) continue;
    const re = new RegExp("^" + r.path.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\\\$$/, "$"));
    if (!re.test(path)) continue;
    if (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow)) best = r;
  }
  return !best || best.allow;
}

test("robots.txt names every search, retrieval and live-fetch crawler of 2026 and keeps the public pages open to each", () => {
  const text = read("public/robots.txt");
  const groups = robotsGroups(text);
  const bots = ["Googlebot", "Google-Extended", "Bingbot", "OAI-SearchBot", "ChatGPT-User", "Claude-SearchBot", "Claude-User", "PerplexityBot", "Perplexity-User", "DuckAssistBot", "Applebot"];
  for (const bot of bots) {
    const g = groups.find((x) => x.agents.includes(bot.toLowerCase()));
    assert.ok(g, `${bot} has its own group`);
    for (const p of ["/", "/en", "/v2", "/blindtest", "/en/blindtest", "/radar", "/llms.txt", "/sitemap-pages.xml", "/proof/seal-20261201"]) assert.ok(allowed(g, p), `${bot} may read ${p}`);
    for (const p of ["/admin", "/api/store"]) assert.equal(allowed(g, p), false, `${bot} stays out of ${p}`);
  }
  for (const s of ["sitemap.xml", "sitemap-v2.xml", "sitemap-pages.xml"]) assert.ok(text.includes(`Sitemap: ${ORIGIN}/${s}`), s);
});

// ── /blindtest, both languages ──
const ldOf = (html) => JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)[1]);
const decode = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const visibleQa = (html) => [...html.matchAll(/<article class="qa">\s*<h2[^>]*>([\s\S]*?)<\/h2>\s*<p>([\s\S]*?)<\/p>/g)].map((m) => [decode(m[1]).trim(), decode(m[2]).trim()]);
const words = (s) => s.trim().split(/\s+/).filter(Boolean).length;

test("/blindtest in both languages: indexable plain HTML, five questions answered in 40–60 words, a fact table and a visible date", () => {
  for (const [lang, f] of Object.entries(PAGE_FILES)) {
    const html = read(f);
    assert.match(html, /<meta name="robots" content="index, follow/, `${f}: indexable`);
    assert.ok(!/noindex/i.test(html), `${f}: no noindex anywhere`);
    const qa = visibleQa(html);
    assert.equal(qa.length, 5, `${f}: five question headings`);
    for (const [q, a] of qa) {
      assert.ok(q.endsWith("?"), `${lang} question: ${q}`);
      const n = words(a);
      assert.ok(n >= 40 && n <= 60, `${lang} answer is ${n} words: ${q}`);
    }
    // The table holds the protocol's own facts.
    const table = (/<table class="facts-table">([\s\S]*?)<\/table>/.exec(html)?.[1] || "").replace(/\u00a0/g, " ");
    assert.ok(table.includes("<caption>") && (table.match(/<tr>/g) || []).length >= 7, `${f}: the fact table`);
    for (const s of ["400", "20", "10%", "25%", "SHA-256", "p ≤ 0.05", "2026", "2027"]) assert.ok(table.includes(s), `${f} table: ${s}`);
    // A visible last-updated day, hreflang both ways and English as x-default.
    assert.ok(pageUpdated(html), `${f}: a visible last-updated day`);
    assert.match(html, new RegExp(`<link rel="alternate" hreflang="he" href="${ORIGIN}/blindtest">`));
    assert.match(html, new RegExp(`<link rel="alternate" hreflang="en" href="${ORIGIN}/en/blindtest">`));
    assert.match(html, new RegExp(`<link rel="alternate" hreflang="x-default" href="${ORIGIN}/en/blindtest">`));
    assert.match(html, new RegExp(`<link rel="canonical" href="${ORIGIN}${lang === "he" ? "/blindtest" : "/en/blindtest"}">`));
  }
});

test("JSON-LD: Organization, SoftwareApplication and an FAQPage whose questions, answers and dates are the visible ones", () => {
  for (const [lang, f] of Object.entries(PAGE_FILES)) {
    const html = read(f);
    const ld = ldOf(html);
    assert.equal(ld["@context"], "https://schema.org");
    const byType = Object.fromEntries(ld["@graph"].map((n) => [n["@type"], n]));
    assert.deepEqual(Object.keys(byType).sort(), ["FAQPage", "Organization", "SoftwareApplication"]);
    assert.equal(byType.Organization.url, `${ORIGIN}/`);
    assert.deepEqual(byType.Organization.sameAs, ["https://www.tiktok.com/@likelink", "https://t.me/likelink_deals"]);
    assert.equal(byType.SoftwareApplication.url, `${ORIGIN}/radar`);
    const faq = byType.FAQPage;
    assert.equal(faq.inLanguage, lang);
    assert.equal(faq.url, `${ORIGIN}${lang === "he" ? "/blindtest" : "/en/blindtest"}`);
    assert.match(faq.datePublished, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(faq.dateModified, pageUpdated(html), `${f}: dateModified is the day the page shows`);
    assert.ok(faq.dateModified >= faq.datePublished);
    assert.deepEqual(faq.mainEntity.map((q) => [q.name, q.acceptedAnswer.text]), visibleQa(html), `${f}: the FAQ JSON-LD is exactly the visible questions and answers`);
  }
  // The two languages ask the same five questions, in the same order, about the same dates.
  const he = ldOf(read(PAGE_FILES.he))["@graph"].find((n) => n["@type"] === "FAQPage");
  const en = ldOf(read(PAGE_FILES.en))["@graph"].find((n) => n["@type"] === "FAQPage");
  assert.equal(he.mainEntity.length, en.mainEntity.length);
  assert.equal(he.dateModified, en.dateModified);
});

// ── The pages' sitemap ──
test("the pages' sitemap carries each page's own day, hreflang for the blind test, and leaves a day it cannot know out", () => {
  assert.equal(pageUpdated('<time datetime="2026-12-02" data-updated>2.12</time>'), "2026-12-02");
  assert.equal(pageUpdated('<time datetime="2026-12-02">2.12</time>'), null);
  // A shallow clone cannot know a file's last day; a full history can.
  assert.equal(gitDay("public/en.html", { run: () => "true\n" }), null);
  const full = (args) => (args[0] === "rev-parse" ? "false\n" : "2026-11-30\n");
  assert.equal(gitDay("public/en.html", { run: full }), "2026-11-30");

  const dist = mkdtempSync(join(tmpdir(), "geo-"));
  mkdirSync(join(dist, "en"));
  writeFileSync(join(dist, "index.html"), "<html></html>");
  writeFileSync(join(dist, "en.html"), "<html></html>");
  writeFileSync(join(dist, "blindtest.html"), read(PAGE_FILES.he));
  writeFileSync(join(dist, "en", "blindtest.html"), read(PAGE_FILES.en));
  // The reviewer's kit (6.12) carries its own day, written by the build from the board it read.
  writeFileSync(join(dist, "audit.html"), '<p><time datetime="2026-12-06" data-updated>2026-12-06</time></p>');
  // The five conditions (9.12) carry their own day the same way.
  writeFileSync(join(dist, "five.html"), '<p><time datetime="2026-12-09" data-updated>2026-12-09</time></p>');
  // The edge loop (16.12) carries the day of the public cases it read.
  writeFileSync(join(dist, "edge.html"), '<p><time datetime="2026-12-16" data-updated dir="ltr">2026-12-16</time></p>');
  const entries = pageEntries(dist, { today: "2026-12-05", git: () => null });
  const day = pageUpdated(read(PAGE_FILES.he));
  assert.deepEqual(entries.map((e) => [e.path, e.lastmod]), [["/", "2026-12-05"], ["/en", null], ["/blindtest", day], ["/en/blindtest", day], ["/audit", "2026-12-06"], ["/five", "2026-12-09"], ["/edge", "2026-12-16"]]);
  const xml = pagesSitemapXml(entries);
  assert.match(xml, /^<\?xml version="1.0" encoding="UTF-8"\?>/);
  assert.ok(xml.includes('xmlns:xhtml="http://www.w3.org/1999/xhtml"'));
  assert.ok(xml.includes(`<loc>${ORIGIN}/blindtest</loc>\n    <lastmod>${day}</lastmod>`));
  assert.ok(!/<loc>https:\/\/likelink\.ai\/en<\/loc>\n {4}<lastmod>/.test(xml), "/en without a known day carries no lastmod");  // 16.12: likelink.ai is the canonical host
  for (const l of ["he", "en", "x-default"]) assert.ok(xml.includes(`hreflang="${l}"`), l);
  assert.equal((xml.match(/<url>/g) || []).length, PAGES.length);
  // npm run build writes it.
  assert.match(read("package.json"), /node scripts\/seo\/sitemap-pages\.mjs/);
});

test("IndexNow sends the pages' sitemap with the site's own", async () => {
  const dist = mkdtempSync(join(tmpdir(), "geo-ix-"));
  writeFileSync(join(dist, "sitemap-static.xml"), `<urlset><url><loc>${ORIGIN}/size</loc></url></urlset>`);
  writeFileSync(join(dist, "sitemap-pages.xml"), pagesSitemapXml([{ path: "/blindtest", lastmod: "2026-12-02" }, { path: "/en/blindtest", lastmod: "2026-12-02" }]));
  let body = null;
  const live = async (url, init) => {
    if (init?.method === "POST") { body = JSON.parse(init.body); return new Response("", { status: 200 }); }
    return new Response(INDEXNOW_KEY, { status: 200 });
  };
  const r = await notify({ dist, fetchImpl: live });
  assert.deepEqual(r, { sent: true, status: 200, urls: 3 });
  assert.deepEqual(body.urlList, [`${ORIGIN}/size`, `${ORIGIN}/blindtest`, `${ORIGIN}/en/blindtest`]);
});

// ── llms.txt ──
test("llms.txt opens with the key links and the blind test's facts, in English", () => {
  const text = read("public/llms.txt");
  const start = text.indexOf("## Start here");
  assert.ok(start > 0 && start < text.indexOf("## Radar V2"), "the key links come first");
  for (const u of ["/en/blindtest", "/blindtest", "/radar", "/ledger", "/.well-known/likelink-proof.json", "/sitemap-pages.xml"]) assert.ok(text.includes(`${ORIGIN}${u}`), u);
  const blind = text.slice(text.indexOf("## The blind test"), text.indexOf("## Radar V2"));
  for (const s of ["400", "10%", "25%", "6f6f753964bd6b5a9975bf585ed0ffab2f468ca4855b292efc38b4c2223c2b40", "p ≤ 0.05", "29 December 2026", "27 January 2027"]) assert.ok(blind.includes(s), s);
  assert.ok(read("docs/radar-v2/FREEZE.md").includes("6f6f753964bd6b5a9975bf585ed0ffab2f468ca4855b292efc38b4c2223c2b40"), "the fingerprint is the frozen protocol's");
  assert.ok(!/[֐-׿]/.test(blind), "English only");
});
