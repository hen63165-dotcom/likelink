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
