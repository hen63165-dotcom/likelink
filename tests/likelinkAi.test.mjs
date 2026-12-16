// likelink.ai as the one address search engines and AI agents are told (the owner, 16.12): canonical tags,
// sitemaps and titles on likelink.ai; the old host forwards permanently (passkey pages and /api excepted); the
// public verifier served from the site; creators and developers find the smart link and the API from every page.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CANONICAL_ORIGIN } from "../src/lib/siteHosts.js";
import { SECTION_SEO, sectionSeo, SEO_SUFFIX } from "../src/lib/publicSeo.js";
import { PUBLIC_ORIGIN } from "../src/lib/seo.js";
import { createMcpHandler } from "../api/_utils/mcpHandler.mjs";
import { SHORT_BASE } from "../api/_utils/antennaHandler.mjs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("one canonical address: likelink.ai, and LikeLink in the titles", () => {
  assert.equal(CANONICAL_ORIGIN, "https://likelink.ai");
  assert.equal(PUBLIC_ORIGIN, CANONICAL_ORIGIN);
  assert.equal(SEO_SUFFIX, " | LikeLink");
  assert.equal(sectionSeo("apiKeys").canonical, "https://likelink.ai/api-keys");
  for (const t of Object.keys(SECTION_SEO)) assert.match(sectionSeo(t).canonical, /^https:\/\/likelink\.ai\//, t);
  for (const f of ["index.html", "public/robots.txt", "public/v2.html", "public/en.html", "public/blindtest.html", "public/llms.txt"]) {
    assert.doesNotMatch(read(f), /likelink2\.vercel\.app/, f);
  }
  assert.doesNotMatch(read("public/v2.html"), /LikeLink2|raw\.githubusercontent/);
  assert.equal(SHORT_BASE, "https://likelink.ai/k/");
});

test("the old host forwards permanently, never the passkey pages or the API", () => {
  const v = JSON.parse(read("vercel.json"));
  const old = v.redirects.find((r) => r.has?.some((h) => h.value === "likelink2.vercel.app"));
  assert.equal(old.permanent, true);
  const re = new RegExp(`^${old.source.replace(/^\//, "\\/")}$`);
  for (const p of ["/keys", "/magic", "/v2", "/k/Zi86ZuVU", "/mcp"]) assert.ok(re.test(p), p);
  for (const p of ["/admin", "/v2-account", "/api/store", "/.well-known/likelink-proof.json"]) assert.ok(!re.test(p), p);
});

test("the verifier anyone downloads is served from the site, byte for byte the repository's", () => {
  assert.equal(read("public/verify-bundle.mjs"), read("scripts/radar-v2/verify-bundle.mjs"));
});

test("GET /mcp tells a browser or crawler what it is; an event-stream client gets 405", async () => {
  const h = createMcpHandler({ fetchImpl: async () => ({ ok: false }) });
  const res = (headers) => ({ statusCode: 200, headers: {}, body: "", setHeader(k, v) { this.headers[k] = v; }, end(s) { this.body = s || ""; } });
  const a = res(); await h({ method: "GET", url: "/mcp", headers: { accept: "text/html" } }, a);
  assert.equal(a.statusCode, 200);
  const info = JSON.parse(a.body);
  assert.equal(info.endpoint, "https://likelink.ai/mcp");
  assert.equal(info.tools.length, 3);
  assert.equal(info.auth.getKey, "https://likelink.ai/api-keys");
  const b = res(); await h({ method: "GET", url: "/mcp", headers: { accept: "text/event-stream" } }, b);
  assert.equal(b.statusCode, 405);
});

test("creators and developers can find it: menu, footer, the magic page and the home's first paint", () => {
  const shell = read("src/components/discover/PublicShell.jsx");
  assert.match(shell, /to: "\/api-keys", type: "keys"/);
  assert.match(shell, /to: "\/magic#smart-link"/);
  assert.match(read("src/components/discover/magic.jsx"), /id="smart-link"[\s\S]*<SmartLink link=\{link\} \/>/);
  const home = read("src/lib/v2Home.js");
  assert.match(home, /href="\/api-keys"/);
  assert.doesNotMatch(home, /הפעילו JavaScript/);
});
