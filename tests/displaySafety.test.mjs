// The display never prints an empty value or fails whole (the owner, 3.12: "an error boundary per section, and
// 'בבדיקה' instead of null"). src/lib/radar/measuring.js turns null/undefined/NaN into the page's word; every part
// of /radar, the V2 home and the Wix page sits in its own SectionBoundary; the site's top boundary clears on back.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { measuringWords, shownNumber } from "../src/lib/radar/measuring.js";

test("an empty value reads 'בבדיקה' / 'measuring'; real numbers and words stay", () => {
  assert.equal(measuringWords("הפכו לפריצה: 9 (null%)"), "הפכו לפריצה: 9 (בבדיקה)");
  assert.equal(measuringWords("Their orders: undefined → 300"), "Their orders: measuring → 300");
  assert.equal(measuringWords("rate NaN% · -Infinity"), "rate measuring · measuring");
  assert.equal(measuringWords("annulled nullable 12.5%"), "annulled nullable 12.5%");
  assert.equal(measuringWords("מומנטום מאושר 18.3%"), "מומנטום מאושר 18.3%");
  assert.equal(measuringWords(null), null);
  assert.equal(shownNumber(NaN), "בבדיקה");
  assert.equal(shownNumber(undefined, { lang: "en" }), "measuring");
  assert.equal(shownNumber(12, { format: (x) => `${x}%` }), "12%");
});

test("every part of the radar page, the V2 home and the Wix page fails alone", () => {
  const radar = readFileSync("src/components/discover/radar.jsx", "utf8");
  const page = radar.slice(radar.indexOf("export function RadarPage("));
  assert.ok((page.match(/<SB name="/g) || []).length >= 40, "the radar page's sections are wrapped");
  for (const part of ["SignalsHero", "SignalsExplorer", "Envelopes", "Verdict", "HeadToHead", "TenYears", "Ledger", "plans"]) assert.match(page, new RegExp(`<SB name="${part}"`), part);
  assert.match(readFileSync("src/components/discover/radarDisplay.jsx", "utf8"), /measuringWords\(plainWords\(/);
  const home = readFileSync("src/components/discover/radarHome.jsx", "utf8");
  for (const part of ["EnvelopeCard", "SealCard"]) // 16.12: the plans left the home assert.match(home, new RegExp(`<SB name="${part}"`), part);
  assert.match(readFileSync("src/wix/main.jsx", "utf8"), /<SectionBoundary name="wix"/);
  const sb = readFileSync("src/components/SectionBoundary.jsx", "utf8");
  assert.doesNotMatch(sb.slice(sb.indexOf("render()")), /error\.(message|stack)|componentStack/, "no error text reaches the screen");
  assert.match(readFileSync("src/components/ErrorBoundary.jsx", "utf8"), /addEventListener\("popstate"/);
});
