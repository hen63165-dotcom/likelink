// 🤝 "Word is word" (the owner, 29.11: "Zero-Broken-Promises Contract Guard"): every promise a V2 page or package
// shows is kept in the code that serves it, and no page shows "verified", a version, a seat count or a number that
// was not read from a record first. Plus the one core registry: every V2 file it lists exists, every V2 file is
// listed, its changelog names the running release, and nothing in it describes how a forecast is made.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

process.env.AUTOPILOT_SECRET ||= "test-machine-secret";
process.env.SUPABASE_URL ||= "https://db.test";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "srk";

const R = await import("../radar-v2/lib/registry.js");
const { FORBIDDEN, pulseView } = await import("../radar-v2/edge/public.js");
const M = await import("../radar-v2/edge/manifest.js");
const read = (f) => readFileSync(f, "utf8");
const sha = (t) => createHash("sha256").update(t).digest("hex");

function walk(dir) {
  const out = [];
  for (const f of readdirSync(dir)) { const p = join(dir, f); if (statSync(p).isDirectory()) out.push(...walk(p)); else out.push(p); }
  return out;
}

test("the core registry: every listed file exists, every V2 file is listed once, and it names no secret of the engine", () => {
  const listed = Object.values(R.MODULES).flat();
  assert.equal(new Set(listed).size, listed.length, "no file listed twice");
  for (const f of listed) assert.ok(existsSync(f), `${f} is listed and exists`);
  const v2Files = [...walk("radar-v2"), ...walk("scripts/radar-v2"), ...readdirSync(".github/workflows").filter((f) => /^radar-v2/.test(f)).map((f) => `.github/workflows/${f}`)]
    .filter((f) => /\.(js|mjs|sql|yml)$/.test(f) && !/radar-v2\/legal\//.test(f));
  const missing = v2Files.filter((f) => !listed.includes(f));
  assert.deepEqual(missing, [], "every V2 code file belongs to one part of the registry");
  assert.equal(R.CHANGELOG[0].version, R.RELEASE.engine, "the changelog's newest entry is the running engine");
  assert.equal(R.CHANGELOG[0].date, R.RELEASE.date);
  // What leaves the function (/api/v2/release, the pulse, the manifest): the release and the changelog, never the file list.
  assert.ok(!FORBIDDEN.test(JSON.stringify({ release: R.RELEASE, changelog: R.CHANGELOG })), "the public release record carries no engine word");
  assert.ok(!read("radar-v2/edge/index.js").includes("MODULES"), "the function never answers with the file list");
  assert.ok(R.CHANGELOG.every((c) => c.he.length && c.he.length === c.en.length), "every entry in Hebrew and English");
  for (const c of R.CHANGELOG) for (const t of [...c.he, ...c.en]) assert.ok(!/!|היחיד|the only|guarantee|מובטח/i.test(t), t);
});

test("the version a page shows is read from the server, never typed into the page", () => {
  for (const f of ["public/v2.html", "public/en.html"]) {
    const html = read(f);
    assert.ok(!html.includes(R.RELEASE.engine), `${f}: no version number in the markup`);
    assert.match(html, /data-release-dl/, `${f}: the release panel is filled from /api/v2/release and the pulse`);
  }
  assert.match(read("public/v2-verify.js"), /fetchImpl\("\/api\/v2\/release"|get\("\/api\/v2\/release"\)/);
});

test("the pulse says 'intact' and '0 records that do not recompute' only from its own recomputation", async () => {
  const shaA = async (t) => sha(t);
  assert.equal((await pulseView([], shaA)).chainOk, null, "no sealed day: nothing to call intact");
  const p = await pulseView([], shaA);
  assert.equal(p.release.engine, R.RELEASE.engine, "the running release is the registry's");
  assert.equal(p.unbrokenDays, 0);
});

test("the manifest: a measure from V2's own closed claims is null below the sample line, with its count beside it", () => {
  const rows = (n, kind, contender, hit) => Array.from({ length: n }, () => ({ result: hit ? "HIT" : "MISS", v2_predictions: { kind, h: 3, contender } }));
  const small = M.manifestOf({ closed: [...rows(10, "g", "v2", true), ...rows(10, "g", "random", false), ...rows(4, "t", "v2", true)] });
  assert.equal(small.verified_alpha_spread, null);
  assert.equal(small.sample_status, "building");
  assert.equal(small.sample_size_closed, 14, "V2's own closed claims (growth and traps), never the yardsticks'");
  assert.equal(small.trap_accuracy, null);
  assert.equal(small.trap_closed, 4);
  const big = M.manifestOf({ closed: [...rows(30, "g", "v2", true), ...rows(30, "g", "v2", false), ...rows(60, "g", "random", false), ...rows(40, "t", "v2", true), ...rows(10, "t", "v2", false)] });
  assert.equal(big.verified_alpha_spread, 50, "50% against 0%: 50 points");
  assert.equal(big.sample_status, "measured");
  assert.equal(big.trap_accuracy, 80);
  assert.equal(big.engine_version, R.RELEASE.engine);
  assert.equal(M.manifestOf({}).latest_merkle_root, null, "no sealed day: no Merkle root");
  // Every field the owner's spec names (29.11), present on the manifest even before the first seal.
  const spec = ["engine_version", "public_key_ed25519", "latest_chain_root", "latest_merkle_root", "unbroken_chain_days", "ots_proof_url", "verified_alpha_spread", "verified_lead_time_days", "rolling_brier_score", "sample_size_closed", "trap_accuracy", "tampered_records_count"];
  const empty = M.manifestOf({});
  assert.deepEqual(spec.filter((k) => !(k in empty)), [], "no field of the spec is missing");
  assert.ok(!FORBIDDEN.test(JSON.stringify(M.openApiOf())), "the API description names no engine word");
});

test("Business promises: the daily CSV route, the seat cap at checkout, the counter from the server, a held pick never in a file", () => {
  const acc = read("radar-v2/edge/account.js");
  assert.match(acc, /format"\) === "csv"/, "the CSV the page offers is served");
  assert.match(acc, /business_seats_full/, "checkout past the cap is refused");
  assert.match(acc, /businessSeats: seats/, "the plans answer carries the seats");
  assert.match(read("public/v2-account.js"), /api\("\/plans"\)/, "the page reads the seat counter from the server");
  assert.match(read("public/v2-account.html"), /data-picks-file/);
});

test("the creative package: the Bitcoin line only from a verified block, the opening day only from the record, 'voice' only with a voice", async () => {
  const C = await import("../radar-v2/lib/creative.js");
  const board = { ledger: { d: "2026-11-28", sha256: "a".repeat(64), count: 13 }, anchors: { days: 9, list: [{ d: "2026-11-27", height: 977779 }] }, record: { pending: 3, nextDue: "2026-12-05" }, fresh: { record: { pending: 6, nextDue: "2026-12-04" } } };
  const noAnchor = C.creativeFacts({ board, today: "2026-11-29", verified: { v1Root: true, v1Sig: true, anchor: false } });
  const pkg = C.buildPackage(noAnchor);
  assert.ok(!JSON.stringify(pkg).includes("ביטקוין"), "an anchor the runner did not check against the block is never said");
  const f = C.creativeFacts({ board, today: "2026-11-29", verified: { v1Root: true, v1Sig: true, anchor: true } });
  assert.equal(f.open.due, "2026-12-04", "the first opening day is the record's own next due day");
  assert.match(read("scripts/radar-v2/creative.mjs"), /withoutVoiceLabel/);
});

test("the strict headers on /v2 and /en, and the security headers everywhere else stay", () => {
  const v = JSON.parse(read("vercel.json"));
  const strict = v.headers.find((h) => h.source === "/(v2|en)");
  const csp = strict.headers.find((h) => h.key === "Content-Security-Policy").value;
  for (const d of ["default-src 'self'", "script-src 'self'", "frame-ancestors 'none'", "object-src 'none'", "base-uri 'self'"]) assert.ok(csp.includes(d), d);
  assert.ok(!/unsafe-eval|script-src[^;]*unsafe-inline/.test(csp));
  const all = v.headers.find((h) => h.source === "/((?!wix/).*)").headers.map((h) => h.key);
  for (const k of ["Strict-Transport-Security", "X-Content-Type-Options", "Referrer-Policy", "Permissions-Policy", "Content-Security-Policy", "X-Frame-Options"]) assert.ok(all.includes(k), k);
  for (const f of ["public/v2.html", "public/en.html"]) assert.ok(!/<script(?![^>]*(type="application\/ld\+json"|src="\/v2-(?:verify|check)\.js"))/.test(read(f)), `${f}: no inline script the CSP would refuse`);
});
