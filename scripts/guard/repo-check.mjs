#!/usr/bin/env node
// 🛡️ The Radar Guardian's repository and live checks (the server half is src/lib/cloud/guardRunner.js). Runs every hour
// on GitHub (Actions → "Radar guardian") and after every push to main. Read only, except two things:
//   • it sends its result to the guard (POST op=guard-repo, cron auth), so the one report holds both halves;
//   • when the guard's own report is older than two hours (the scheduler missed it), it runs the guard itself
//     (POST op=guard-run) — the guard is watched too.
// Checks: the frozen V1 engine's hashes, the blind test's locked files, 12 Vercel functions, the Edge bundle built from
// the code it claims, the live site answering and serving main's commit, the radar's public board fresh, and the
// rule tests (the store's gate, the shelf, the isolation of V2).
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const SITE = "https://likelink2.vercel.app";
const API = process.env.GUARD_API || "https://vjitiuirqfysexsxdxqx.supabase.co/functions/v1/api";
const secret = process.env.AUTOPILOT_SECRET || "";
const head = process.env.GITHUB_SHA || execFileSync("git", ["rev-parse", "HEAD"]).toString().trim();
const results = [];
const check = (name, ok, detail = "") => { results.push({ check: name, ok: Boolean(ok), detail: String(detail).slice(0, 160) }); console.log(`${ok ? "✓" : "✗"} ${name}${detail ? ` — ${detail}` : ""}`); };
const sha = (f) => createHash("sha256").update(readFileSync(f)).digest("hex");
const get = async (url, opts = {}) => { try { const r = await fetch(url, { signal: AbortSignal.timeout(20_000), ...opts }); return { status: r.status, text: await r.text() }; } catch (e) { return { status: 0, text: String(e?.message || e) }; } };

// 1. The frozen engine (tests/fixtures/v1-freeze.json) — until its own date.
const freeze = JSON.parse(readFileSync("tests/fixtures/v1-freeze.json", "utf8"));
if (new Date() <= new Date(`${freeze.until}T23:59:59Z`)) {
  const changed = Object.entries(freeze.files).filter(([f, h]) => { try { return sha(f) !== h; } catch { return true; } }).map(([f]) => f);
  check("frozen_engine_intact", changed.length === 0, changed.length ? `${changed.length} changed: ${changed.slice(0, 3).join(", ")}` : `${Object.keys(freeze.files).length} files`);
}

// 2. Exactly 12 Vercel functions (the Hobby limit).
const walk = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
const fns = walk("api").filter((p) => /\.(mjs|js)$/.test(p) && !p.split("/").some((s) => s.startsWith("_")));
check("vercel_functions", fns.length <= 12, `${fns.length}`);

// 3. The Edge bundle is the build of the code it ships (api/ changed without a rebuild = the live API runs old code).
try {
  const before = readFileSync("edge/bundle/api.sha256", "utf8").trim();
  execFileSync("node", ["scripts/edge/build.mjs"], { stdio: "ignore" });
  const after = readFileSync("edge/bundle/api.sha256", "utf8").trim();
  execFileSync("git", ["checkout", "--", "edge/bundle"], { stdio: "ignore" });
  check("edge_bundle_current", before === after, before === after ? before.slice(0, 16) : `committed ${before.slice(0, 12)} · built ${after.slice(0, 12)}`);
} catch (e) { check("edge_bundle_current", false, `build failed: ${String(e?.message || e).slice(0, 80)}`); }

// 4. The rule tests.
try {
  execFileSync("node", ["--test", "tests/storeGate.test.mjs", "tests/trendShelf.test.mjs", "tests/guardian.test.mjs", "tests/v2Isolation.test.mjs", "tests/blindTestFreeze.test.mjs"], { stdio: "ignore", timeout: 300_000 });
  check("rule_tests", true, "store gate, shelf, guardian, isolation, blind test");
} catch { check("rule_tests", false, "a rule test failed"); }

// 5. The live site.
const home = await get(`${SITE}/`);
check("site_home", home.status === 200, `HTTP ${home.status}`);
const radar = await get(`${SITE}/radar`);
check("site_radar", radar.status === 200, `HTTP ${radar.status}`);
// Right after a push the host is still building the new commit (about a minute or two): wait for it, up to 8 minutes,
// before judging (6.12: an outside audit read the push-time lag as a fault, and a real lag is reported as one).
const liveCommit = async () => { const v = await get(`${SITE}/version.json?t=${Date.now()}`); try { return JSON.parse(v.text).commit || ""; } catch { return ""; } };
let live = await liveCommit();
if (process.env.GITHUB_REF === "refs/heads/main") {
  const waitUntil = Date.now() + (process.env.GITHUB_EVENT_NAME === "push" ? 8 * 60_000 : 0);
  while (live !== head && Date.now() < waitUntil) { await new Promise((r) => setTimeout(r, 30_000)); live = await liveCommit(); }
  check("site_serves_main", live === head, `live ${live.slice(0, 7) || "?"} · main ${head.slice(0, 7)}`);
}
// 5b. The server runs main's bundle (14.12): the API is a separate deploy from the site, pinned by hand to a
// merge commit's bundle. On 14.12 the site published /api/v1 for seven hours while the server still ran the
// previous bundle and answered 404. The running bundle says its own id; it must be the id committed on main.
// After a push the re-pin takes a few minutes: wait up to 12, then a server behind main is a failed check.
{
  let want = "";
  try { want = readFileSync("edge/bundle/api.id", "utf8").trim(); } catch { want = ""; }
  const liveBundle = async () => { const v = await get(`${SITE}/api/v1?t=${Date.now()}`); try { return JSON.parse(v.text).server?.bundle || ""; } catch { return ""; } };
  let got = await liveBundle();
  if (process.env.GITHUB_REF === "refs/heads/main" && want) {
    const waitUntil = Date.now() + (process.env.GITHUB_EVENT_NAME === "push" ? 12 * 60_000 : 0);
    while (got !== want && Date.now() < waitUntil) { await new Promise((r) => setTimeout(r, 30_000)); got = await liveBundle(); }
    check("server_serves_main", got === want, `live ${got || "?"} · main ${want}`);
  }
}
const status = await get(`${API}/autopilot?mode=status`);
check("api_answers", status.status === 200, `HTTP ${status.status}`);
const board = await get(`${SITE}/radar/board.json?t=${Date.now()}`);
let boardAt = null;
try { boardAt = JSON.parse(board.text).at || null; } catch { boardAt = null; }
const boardHours = boardAt ? (Date.now() - Date.parse(boardAt)) / 3_600_000 : Infinity;
check("radar_board_fresh", boardHours <= 30, boardAt ? `${Math.round(boardHours)} h old` : "unread");

// 6. The guard itself: its report fresh, else run it now.
const gs = await get(`${API}/store?mode=growth-engine&op=guard-status`);
let guard = null;
try { guard = JSON.parse(gs.text).guard || null; } catch { guard = null; }
const silent = !guard?.at || guard.minutesAgo > 120;
if (silent && secret) {
  const run = await get(`${API}/store?mode=growth-engine&op=guard-run`, { method: "POST", headers: { authorization: `Bearer ${secret}`, "content-type": "application/json" }, body: "{}" });
  check("guard_awake", run.status === 200, `the guard was silent (${guard?.minutesAgo ?? "never"} min); ran it now: HTTP ${run.status}`);
} else {
  check("guard_awake", !silent, guard?.at ? `last check ${guard.minutesAgo} min ago · ${guard.state}` : "unread");
}

// 7. The watcher's watcher (14.12): the second home reports from inside the database, so a database job that stopped
// cannot report its own silence. This run lives on GitHub, outside the database, and reads the owner's control
// view with the machine secret. Once the backups have reported at all, a stale report, a copy job that stopped
// asking, an incomplete set or an empty list fails this run (GitHub then tells the owner). Before the first report
// exists it is said as pending and is not counted as passed.
if (secret) {
  const cv = await get(`${API}/store?mode=keys&op=control`, { headers: { authorization: `Bearer ${secret}` } });
  let b = null;
  try { b = JSON.parse(cv.text).backups || null; } catch { b = null; }
  if (cv.status !== 200 || !b) check("backups_watch", false, `the control view did not answer (HTTP ${cv.status})`);
  else if (b.report?.state === "NOT_REPORTED") console.log("· backups_watch: pending (the second home has not reported yet; not counted as passed)");
  else {
    const bad = [b.report?.state !== "FRESH" && `report ${b.report?.state}`, b.source?.tick !== "RUNNING" && `copy job ${b.source?.tick}`, !["COMPLETE", "CATCHING_UP"].includes(b.completeness?.state) && `completeness ${b.completeness?.state}`, b.copies?.failedLast24h > 0 && `${b.copies.failedLast24h} failed copies`].filter(Boolean);
    check("backups_watch", bad.length === 0, bad.length ? bad.join(" · ") : `report fresh · ${b.completeness.copied}/${b.completeness.expected} files · restore ${b.restore?.full?.state}`);
  }
}

// 8. Availability, measured from outside (14.12): one request to the data API's own description, as any caller
// makes it, and the result recorded by the server. A failed probe is recorded as failed; it fails no check here
// (server_serves_main already judges the server), it only keeps the count honest.
if (secret) {
  const probe = await get(`${API}/store?mode=keys&op=about`);
  let okProbe = false;
  try { okProbe = probe.status === 200 && JSON.parse(probe.text).ok === true; } catch { okProbe = false; }
  const rec = await get(`${API}/store?mode=keys&op=uptime`, { method: "POST", headers: { authorization: `Bearer ${secret}`, "content-type": "application/json" }, body: JSON.stringify({ ok: okProbe }) });
  console.log(`· availability probe: ${okProbe ? "answered" : `failed (HTTP ${probe.status})`} · recorded: HTTP ${rec.status}`);
}

// The result goes to the guard's one report.
const failed = results.filter((r) => !r.ok).map((r) => ({ check: r.check, detail: r.detail }));
if (secret) {
  const sent = await get(`${API}/store?mode=growth-engine&op=guard-repo`, { method: "POST", headers: { authorization: `Bearer ${secret}`, "content-type": "application/json" }, body: JSON.stringify({ passed: results.length - failed.length, failed, sha: head }) });
  console.log(`report sent: HTTP ${sent.status}`);
}
console.log(`GUARD_REPO ${JSON.stringify({ passed: results.length - failed.length, failed })}`);
// Green only when every check passed (6.12, an outside audit: "the guardian can finish green while checks fail"). A
// failed check makes the run red, so a stale Edge bundle or a site behind main is seen, never hidden behind a tick.
process.exit(failed.length ? 1 : 0);
