// 📄 Radar V2's proof pages as the site's own static files: the function renders them from commitments and results,
// a runner checks each one and saves it, and the site serves it from GitHub Pages as text/html (Supabase answers a
// function's HTML as text/plain, so the function is never the page's host). A failed or doubtful read writes nothing.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.AUTOPILOT_SECRET ||= "test-machine-secret";
process.env.SUPABASE_URL ||= "https://db.test";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "srk";

const geo = await import("../radar-v2/edge/geo.js");
const P = await import("../scripts/radar-v2/pages.mjs");
const sha = (t) => createHash("sha256").update(t).digest("hex");
const day = { d: "2026-11-30", root: sha("root"), prev: "0".repeat(64), chain: sha("chain"), books: { g7: { sha: sha("g7"), lines: 40 }, a7: { sha: sha("a7"), lines: 6 } }, ots: [{ cal: "a", b64: "x" }], sig: { alg: "Ed25519", kid: "0123456789abcdef", b64: "c2ln" } };
const rows = Array.from({ length: 10 }, (_, i) => ({ result: i < 4 ? "HIT" : "MISS", lead_days: i < 4 ? 5 : null, v2_predictions: { d: "2026-11-30", h: 7, contender: "v2" } }));

test("the function's own pages pass; a page with a script, another address or a forbidden word is refused", () => {
  const seal = geo.sealPage(day);
  const grade = geo.gradePage(day, 7, geo.gradeOf(rows, "2026-11-30", 7));
  assert.equal(P.pageProblem("seal-20261130", seal), null);
  assert.equal(P.pageProblem("grade-20261130-h7", grade), null);
  assert.equal(P.pageProblem("grade-20261130-h7", seal), "other_canonical");
  assert.equal(P.pageProblem("seal-20261130", seal.replace("</body>", "<script>alert(1)</script></body>")), "script");
  assert.equal(P.pageProblem("seal-20261130", seal.replace("<main>", "<main><p>the weights</p>")), "forbidden_word");
  assert.equal(P.pageProblem("seal-20261130", seal.replace("<main>", "<main><p>מדהים!</p>")), "exclamation");
  assert.equal(P.pageProblem("seal-20261130", '{"error":"not_sealed"}'), "not_a_page");
});

test("the sitemap is kept only when it is the function's own, and names each proof once", () => {
  const xml = geo.sitemap([day], [{ id: "grade-20261130-h7", created_at: "2026-12-07T10:00:00Z" }, { id: "seal-20261130" }]);
  assert.ok(P.sitemapOk(xml));
  assert.deepEqual(P.proofIds(xml), ["grade-20261130-h7", "seal-20261130"]);
  assert.equal(P.sitemapOk(xml.replace("https://likelink2.vercel.app/v2", "https://evil.example/v2")), false);
  assert.equal(P.sitemapOk('{"error":"unavailable"}'), false);
  assert.deepEqual(P.proofIds(`${xml}<loc>https://likelink2.vercel.app/proof/../../x</loc>`), ["grade-20261130-h7", "seal-20261130"]);
});

test("the build writes every checked page and the sitemap; any failed read writes nothing", async () => {
  const xml = geo.sitemap([day], [{ id: "grade-20261130-h7", created_at: "2026-12-07T10:00:00Z" }]);
  const g7 = geo.gradeOf(rows, "2026-11-30", 7);
  const pages = { "seal-20261130": geo.sealPage(day), "grade-20261130-h7": geo.gradePage(day, 7, g7), "en/seal-20261130": geo.sealPageEn(day), "en/grade-20261130-h7": geo.gradePageEn(day, 7, g7) };
  const asked = [];
  const ok = async (url) => {
    asked.push(url);
    if (url.endsWith("/api/v2/sitemap.xml")) return new Response(xml, { headers: { "content-type": "text/plain" } });
    const m = /\/(en\/)?proof\/([a-z0-9-]+)$/.exec(url);
    const id = m ? `${m[1] ? "en/" : ""}${m[2]}` : null;
    return pages[id] ? new Response(pages[id], { headers: { "content-type": "text/plain" } }) : new Response('{"error":"not_found"}', { status: 404 });
  };
  const out = mkdtempSync(join(tmpdir(), "v2pages-"));
  const s = await P.buildPages(out, ok, { sleep: async () => {}, log: () => {} });
  assert.equal(s.pages, 4, "each proof in Hebrew and in English");
  assert.equal(readFileSync(join(out, "proof", "en", "seal-20261130.html"), "utf8"), pages["en/seal-20261130"]);
  assert.equal(P.pageProblem("seal-20261130", pages["en/seal-20261130"], { en: true }), null);
  assert.ok(asked.every((u) => u.startsWith("https://vjitiuirqfysexsxdxqx.supabase.co/functions/v1/radar-v2/")));
  assert.equal(readFileSync(join(out, "proof", "seal-20261130.html"), "utf8"), pages["seal-20261130"]);
  assert.equal(readFileSync(join(out, "sitemap-v2.xml"), "utf8"), xml);
  const idx = JSON.parse(readFileSync(join(out, "proof", "index.json"), "utf8"));
  assert.deepEqual(idx.pages.map((p) => p.id), ["grade-20261130-h7", "en/grade-20261130-h7", "seal-20261130", "en/seal-20261130"]);
  assert.equal(idx.pages[2].sha256, sha(pages["seal-20261130"]));

  const none = mkdtempSync(join(tmpdir(), "v2pages-"));
  const broken = async (url) => (url.endsWith("sitemap.xml") ? new Response(xml) : new Response('{"error":"unavailable"}', { status: 503 }));
  await assert.rejects(() => P.buildPages(none, broken, { sleep: async () => {}, log: () => {} }), /page_/);
  assert.equal(existsSync(join(none, "sitemap-v2.xml")), false, "a failed read writes nothing, so the last good copy stays");

  // 14.12: the function's own limiter answered 429 and the run failed (twice on 13.12). The reader waits and asks
  // the same page again, three times at most, then gives up as before.
  const waits = [];
  let limited = 2;
  const busy = async (url) => {
    if (/\/proof\//.test(url) && limited > 0) { limited -= 1; return new Response("{}", { status: 429, headers: { "retry-after": limited === 1 ? "7" : "" } }); }
    return ok(url);
  };
  const again = mkdtempSync(join(tmpdir(), "v2pages-"));
  const s2 = await P.buildPages(again, busy, { sleep: async (ms) => { waits.push(ms); }, log: () => {} });
  assert.equal(s2.pages, 4);
  assert.deepEqual(waits.filter((ms) => ms > P.POLITE.pauseMs), [7000, P.POLITE.waitsMs[1]], "the server's Retry-After, then the reader's own wait");
  const always = async (url) => (url.endsWith("sitemap.xml") ? new Response(xml) : new Response("{}", { status: 429 }));
  const gave = [];
  await assert.rejects(() => P.buildPages(mkdtempSync(join(tmpdir(), "v2pages-")), always, { sleep: async (ms) => { gave.push(ms); }, log: () => {} }), /_429$/);
  assert.equal(gave.filter((ms) => ms > P.POLITE.pauseMs).length, P.POLITE.waitsMs.length, "bounded: three waits, then the last good copy stays");
});

test("the site serves the pages from its static mirror, and the mirror copies them from ops/proof", () => {
  const vercel = JSON.parse(readFileSync("vercel.json", "utf8"));
  const rw = (src) => (vercel.rewrites || []).find((r) => r.source === src);
  assert.equal(rw("/proof/:id")?.destination, "https://hen63165-dotcom.github.io/likelink/proof/:id");
  assert.equal(rw("/en/proof/:id")?.destination, "https://hen63165-dotcom.github.io/likelink/proof/en/:id");
  assert.equal(rw("/sitemap-v2.xml")?.destination, "https://hen63165-dotcom.github.io/likelink/sitemap-v2.xml");
  const deploy = readFileSync(".github/workflows/deploy-frontend.yml", "utf8");
  assert.match(deploy, /ops\/proof/);
  assert.match(deploy, /git archive refs\/remotes\/origin\/ops\/proof proof sitemap-v2\.xml \| tar -x -C dist/);
  const wf = readFileSync(".github/workflows/radar-v2-pages.yml", "utf8");
  assert.match(wf, /github\.ref == 'refs\/heads\/main'/);
  assert.match(wf, /node scripts\/radar-v2\/pages\.mjs/);
  assert.match(wf, /ops\/proof/);
  assert.doesNotMatch(wf, /git push[^\n]*(--force|-f )/);
});
