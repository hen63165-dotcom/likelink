// The public pages' own sitemap, dist/sitemap-pages.xml (listed in public/robots.txt): the radar
// home and the blind test, in Hebrew and English, each with the day its content last changed.
//   /blindtest, /en/blindtest  the day the page itself shows (<time datetime data-updated>), the same
//                              day its JSON-LD names as dateModified (tests/geo.test.mjs);
//   /                          the build day: the home's first paint is rebuilt from live data at
//                              every build (withHomeMain in scripts/prerender-products.mjs);
//   /en                        the day public/en.html last changed in git, only from a full history
//                              (a shallow clone cannot know it, so the day is left out, never guessed).
// The blind test's two pages name each other (hreflang) with English as x-default.
// Run by `npm run build` (postbuild): node scripts/seo/sitemap-pages.mjs [dist]
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { PRODUCTION_ORIGIN } from "../../src/constants/domain.js";
import { CANONICAL_ORIGIN } from "../../src/lib/siteHosts.js";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const BLINDTEST = Object.freeze({ he: "/blindtest", en: "/en/blindtest", "x-default": "/en/blindtest" });

export const PAGES = Object.freeze([
  { path: "/", file: "index.html", lastmod: "build" },
  { path: "/en", file: "en.html", lastmod: "git", source: "public/en.html" },
  { path: "/blindtest", file: "blindtest.html", lastmod: "page", alternates: BLINDTEST },
  { path: "/en/blindtest", file: "en/blindtest.html", lastmod: "page", alternates: BLINDTEST },
  { path: "/audit", file: "audit.html", lastmod: "page" },
  { path: "/five", file: "five.html", lastmod: "page" },
  { path: "/edge", file: "edge.html", lastmod: "page" },
]);

/** The day a page says it was last updated: <time datetime="YYYY-MM-DD" data-updated>. */
export function pageUpdated(html = "") {
  const m = /<time\b[^>]*\bdatetime="(\d{4}-\d{2}-\d{2})"[^>]*\bdata-updated\b/.exec(String(html));
  return m && DAY.test(m[1]) ? m[1] : null;
}

/** The day a file last changed in git, from a full history only. */
export function gitDay(file, { run = (args) => execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }) } = {}) {
  try {
    if (run(["rev-parse", "--is-shallow-repository"]).trim() !== "false") return null;
    const d = run(["log", "-1", "--format=%cs", "--", file]).trim();
    return DAY.test(d) ? d : null;
  } catch {
    return null;
  }
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The XML for entries [{ path, lastmod|null, alternates|null }]. */
export function pagesSitemapXml(entries, origin = CANONICAL_ORIGIN) {
  const urls = entries.map((e) => {
    const lines = [`    <loc>${esc(origin + e.path)}</loc>`];
    if (e.lastmod && DAY.test(e.lastmod)) lines.push(`    <lastmod>${e.lastmod}</lastmod>`);
    for (const [lang, path] of Object.entries(e.alternates || {})) lines.push(`    <xhtml:link rel="alternate" hreflang="${esc(lang)}" href="${esc(origin + path)}"/>`);
    return `  <url>\n${lines.join("\n")}\n  </url>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join("\n")}\n</urlset>\n`;
}

/** The entries for the pages a build holds, each with its own day. */
export function pageEntries(dist, { today = new Date().toISOString().slice(0, 10), git = gitDay } = {}) {
  return PAGES.filter((p) => existsSync(join(dist, p.file))).map((p) => {
    let lastmod = null;
    if (p.lastmod === "build") lastmod = today;
    else if (p.lastmod === "page") lastmod = pageUpdated(readFileSync(join(dist, p.file), "utf8"));
    else if (p.lastmod === "git") lastmod = git(p.source);
    return { path: p.path, lastmod, alternates: p.alternates || null };
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dist = process.argv[2] || "dist";
  const entries = pageEntries(dist);
  writeFileSync(join(dist, "sitemap-pages.xml"), pagesSitemapXml(entries));
  console.log(`sitemap-pages: ${entries.map((e) => `${e.path}${e.lastmod ? ` ${e.lastmod}` : ""}`).join(", ")}`);
}
