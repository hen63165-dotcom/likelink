// The daily display check (scripts/audit/display-check.mjs): what it reads as a broken page stays in step with the
// site's own error screens, and a raw empty value is caught as a word, never inside one.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BROKEN, RAW } from "../scripts/audit/display-check.mjs";

test("a raw empty value is caught as a word, in any language around it", () => {
  for (const s of ["null%", "צמיחה null%", "NaN ימים", "undefined", "-Infinity%", "(null)", "עלייה של Infinity"]) assert.ok(RAW.test(s), s);
  for (const s of ["nullify", "annulled", "Infinite scroll", "undefinedness", "בבדיקה", "measuring", "0%"]) assert.ok(!RAW.test(s), s);
});

test("the error screens it looks for are the site's own words", () => {
  const section = readFileSync("src/components/SectionBoundary.jsx", "utf8");
  const page = readFileSync("src/components/ErrorBoundary.jsx", "utf8");
  for (const words of ["החלק הזה נמדד מחדש", "This part is being measured again"]) { assert.ok(section.includes(words), words); assert.ok(BROKEN.test(words), words); }
  for (const words of ["משהו השתבש בדף הזה", "Something went wrong on this page"]) { assert.ok(page.includes(words), words); assert.ok(BROKEN.test(words), words); }
});

test("the check runs from main only, reads only and holds no key", () => {
  const wf = readFileSync(".github/workflows/display-check.yml", "utf8");
  assert.match(wf, /github\.ref == 'refs\/heads\/main'/);
  assert.match(wf, /contents: read/);
  assert.doesNotMatch(wf, /secrets\./);
  assert.match(readFileSync("scripts/audit/display-check.mjs", "utf8"), /r\.abort\(\)/);
});
