// Sign in like Google's (the owner, 7.12): the header's quiet "כניסה / הרשמה" opens /signin — e-mail for the Studio, a
// passkey for the radar subscription — the big passkey box left the home, an in-app browser is told to open the phone's
// own browser, every site link explains where it leads on hover, and the header search completes words as you type.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PAGE_TIPS, tipForHref } from "../src/lib/pageTips.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const NEGATIVE = /(?:^|[^א-ת])[ושכלבמה]{0,2}(?:לא|אין|ללא)(?=[^א-ת]|$)/;

test("sign in: the header opens /signin, the route, the rewrite and the page's three doors", () => {
  const shell = read("src/components/discover/PublicShell.jsx");
  assert.match(shell, /<Go to="\/signin" className="lx-top-btn lx-top-btn-line lx-top-signin"/);
  assert.match(read("src/utils/routing.js"), /parts\[0\] === "signin"\) return \{ type: "signin" \}/);
  assert.match(read("src/App.jsx"), /"signin"/);
  assert.ok(JSON.parse(read("vercel.json")).rewrites.some((r) => r.source === "/signin"));
  const page = read("src/components/discover/signin.jsx");
  assert.match(page, /href=\{STUDIO_LOGIN\}/);
  assert.match(page, /href=\{STUDIO_SIGNUP\}/);
  assert.match(page, /\$\{SIGNIN_ORIGIN\}\/v2-account/);
  assert.match(page, /export const IN_APP = \/Instagram/);
  assert.doesNotMatch(read("src/components/discover/radarHome.jsx"), /function SignIn\(|<SignIn /, "the home has no big passkey box");
  assert.match(read("public/v2-account.js"), /IN_APP\.test\(navigator\.userAgent/);
});

test("sign in: every place a link leads has a short explanation in both languages, what-IS wording", () => {
  for (const [path, t] of Object.entries(PAGE_TIPS)) {
    assert.ok(t.he && t.en, path);
    assert.doesNotMatch(` ${t.he} `, NEGATIVE, `${path}: says what is`);
    assert.doesNotMatch(`${t.he}${t.en}`, /!/);
  }
  assert.equal(tipForHref("/radar"), PAGE_TIPS["/radar"].he);
  assert.equal(tipForHref("/products?only=deal", "en"), PAGE_TIPS["/products?only=deal"].en);
  assert.equal(tipForHref("/likelink/magic"), PAGE_TIPS["/magic"].he);
  assert.equal(tipForHref("/p/abc"), null);
  assert.match(read("src/components/HoverTips.jsx"), /tipForHref\(el\.getAttribute\("href"\), lang\)/);
});

test("sign in: the header search offers the shop's own words", () => {
  const shell = read("src/components/discover/PublicShell.jsx");
  assert.match(shell, /list="lx-header-q-list"/);
  assert.match(shell, /<datalist id="lx-header-q-list">/);
});
