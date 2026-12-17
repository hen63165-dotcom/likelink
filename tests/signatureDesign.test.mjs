import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const home = read("src/components/discover/radarHome.jsx");
const intro = home.slice(home.indexOf("function RadarDoors()"), home.indexOf("export function RadarHome()"));
const css = read("src/signature.css");

test("signature home keeps the real scan and existing three journeys", () => {
  assert.match(intro, /<RadarDemo \/>/);
  assert.match(intro, /DOORS\.map/);
  assert.match(intro, /href=\{d\.to\}/);
  for (const url of ["/magic", "/magic#smart-link", "/api-keys"]) assert.ok(home.includes(`to: "${url}"`));
  assert.ok(intro.includes('href="/magic"') && intro.includes('href="/ledger"'));
  assert.match(intro, /className="ll-sig-visual" aria-hidden="true"/);
});

test("signature does not create data requests, tracking, storage or external assets", () => {
  assert.doesNotMatch(intro, /\b(?:fetch|setInterval|setTimeout|useEffect|localStorage|sessionStorage|XMLHttpRequest)\b/);
  assert.doesNotMatch(css, /@import|url\s*\(/i);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(css, /:focus-visible/);
  assert.match(css, /max-width: 767px/);
  const main = read("src/main.jsx");
  assert.ok(main.indexOf("import './signature.css'") > main.indexOf("import './studioEditorial.css'"));
});

test("the signature is applied through the existing public shell, shared headings and empty states", () => {
  const shell = read("src/components/discover/PublicShell.jsx");
  const pages = read("src/components/discover/pages.jsx");
  const kit = read("src/components/discover/kit.jsx");
  assert.match(shell, /data-ll-page=\{routeType\}/);
  assert.match(pages, /lx-wrap ll-page-hero/);
  assert.match(kit, /ll-sig-section-head/);
  assert.match(kit, /ll-sig-empty/);
  for (const route of ["products","discover","creator","creators","product","reels","trends","collections","deals","shop","guide","sale","size","status","join","keys","watch","signin","search","saved","wish","magic","radar","radarPro","ledger","merchants"]) {
    assert.ok(css.includes(`[data-ll-page="${route}"]`), `No page-specific rule: ${route}`);
  }
  assert.doesNotMatch(css, /\.lx(?:\s|[^\n{])*\.is-(?:green|amber|red|grey)\s*\{/);
});
test("static public documents use the same local visual layer and keep hidden states", () => {
  const staticCss = read("public/signature-static.css");
  assert.doesNotMatch(staticCss, /@import|url\s*\(/i);
  assert.match(staticCss, /prefers-color-scheme: dark/);
  assert.match(staticCss, /\[hidden\] \{ display: none !important; \}/);
  assert.match(read("src/lib/staticPages/layout.js"), /href="\/signature-static.css"/);
  for (const rel of ["en.html","v2-account.html","blindtest.html","en/blindtest.html","pricing.html","legal.html","legal/privacy.html","legal/terms.html"]) {
    const html = read(`public/${rel}`);
    assert.match(html, /data-ll-doc="/, rel);
    assert.equal((html.match(/href="\/signature-static.css"/g) || []).length, 1, rel);
  }
});

test("proof and V2 legal source copies retain their original protected HTML", () => {
  for (const rel of ["v2.html","v1-benchmark.html","v2-privacy.html","v2-terms.html"]) {
    const html = read(`public/${rel}`);
    assert.match(html, /<html lang="he" dir="rtl">/, rel);
    assert.doesNotMatch(html, /signature-static\.css|data-ll-doc=/, rel);
  }
});
