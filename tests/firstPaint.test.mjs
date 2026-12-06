// The first paint (index.html's .ll-first, shown before the app loads) opens on the same canvas the public site
// opens on (the owner, 6.12: "the first second still shows the old light-blue background"). Before this, it chose
// light or dark by the Studio's own key (likelink.theme, dark by default) and painted light blue / navy, while the
// site follows its own key (ll_theme) or the device and paints the editorial canvas.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("first paint: the editorial canvas, chosen by the public site's own rule", () => {
  const html = read("index.html");
  const shell = read("src/components/discover/PublicShell.jsx");
  const css = read("src/public.css");
  assert.match(shell, /const THEME_KEY = "ll_theme";/);
  assert.match(html, /localStorage\.getItem\('ll_theme'\)/, "the first paint reads the site's own choice");
  assert.match(html, /setAttribute\('data-public-theme', __llPublic\)/);
  assert.match(html, /@media \(prefers-color-scheme: dark\)\{html:not\(\[data-public-theme="light"\]\) \.ll-first/, "else the device");
  assert.match(html, /html\[data-public-theme="dark"\] \.ll-first/);
  assert.doesNotMatch(html, /html\[data-theme="dark"\] \.ll-first/, "never the Studio's key");
  assert.doesNotMatch(html, /#eaf2fb|#0f1924/i, "the old light-blue and navy are gone");
  // One canvas: the first paint, the shell's body and browser bar, and the site's paper token.
  const paper = { light: "#fbfbfd", dark: "#09090b" };
  assert.match(html, new RegExp(`\\.ll-first\\{--p:${paper.light};`));
  assert.ok(html.includes(`--p:${paper.dark};`));
  assert.match(shell, new RegExp(`const PAPER = \\{ light: "${paper.light}", dark: "${paper.dark}" \\}`));
  assert.ok(css.includes(`--lx-paper: ${paper.light};`) && css.includes(`--lx-paper: ${paper.dark};`));
  assert.match(html, new RegExp(`<meta name="theme-color" content="${paper.light}" media="\\(prefers-color-scheme: light\\)" />`));
  assert.match(html, new RegExp(`<meta name="theme-color" content="${paper.dark}" media="\\(prefers-color-scheme: dark\\)" />`));
  assert.match(shell, /querySelectorAll\('meta\[name="theme-color"\]'\)/, "the visitor's choice sets both browser-bar colours");
  // The page behind the first paint (overscroll) is the same canvas, never the Studio's gradient.
  assert.match(html, new RegExp(`html body:has\\(> #root > \\.ll-first\\)\\{background:${paper.light}\\}`));
  const manifest = JSON.parse(read("public/manifest.json"));
  assert.equal(manifest.background_color, paper.light);
  assert.equal(manifest.theme_color, paper.light);
  // The wordmark, as the site's header draws it.
  assert.match(html, /<span class="ll-first-mark" aria-hidden="true">LL<\/span><strong class="ll-first-word" dir="ltr">LIKELINK<\/strong>/);
});

test("first paint: the security policy allows exactly the inline theme script", () => {
  const html = read("index.html");
  // Plain text search (never a tag-matching pattern): the shell's one bare <script> opener, up to its closer.
  const open = "<script>";
  const at = html.indexOf(open);
  assert.ok(at > 0 && html.indexOf(open, at + 1) === -1, "one inline script in the shell");
  const body = html.slice(at + open.length, html.indexOf("</" + "script>", at));
  const hash = `sha256-${createHash("sha256").update(body).digest("base64")}`;
  assert.ok(read("vercel.json").includes(`'${hash}'`), `vercel.json's script-src names ${hash}`);
});
