// 🛟 The hunter's reliability (13.12; scripts/radar-v3/world.mjs, race.mjs, run.mjs, state-guard.mjs): on
// 10–13.12 the morning's run ended green with no race sheet and with world grades unread, and its log blamed
// the store while the store had answered. These tests pin: failures are said by their source and code, what is
// due is read before discovery and never twice, a failing source gets one bounded wait and then stays UNREAD
// (never quiet), an existing history is never replaced by an empty or another copy, and the business result is
// said apart from the technical one. No rule, line, day or pick of the race changes.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BOX_ASKS, BOX_DOWN_AFTER, askBox, boxDown, boxRecover, noteBox } from "../scripts/radar-v3/world.mjs";
import { dueReadings, unreadSource } from "../scripts/radar-v3/race.mjs";
import { businessOf } from "../scripts/radar-v3/run.mjs";
import { assetOf, businessText, copyProblem, fetchState, unchanged } from "../scripts/radar-v3/state-guard.mjs";
import { RACE, dueIds, worldDue } from "../radar-v3/lib/race.js";
import { createHash } from "node:crypto";
import { mkdtempSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const reset = () => { BOX_ASKS.asked = 0; BOX_ASKS.answered = 0; BOX_ASKS.codes = {}; BOX_ASKS.failRun = 0; BOX_ASKS.retryAfterMs = 0; };
const res = (status, body = "", headers = {}) => ({ status, text: async () => body, json: async () => JSON.parse(body), arrayBuffer: async () => Buffer.from(body), headers: { get: (k) => headers[k.toLowerCase()] ?? null } });
const okBox = () => res(200, JSON.stringify(["q", ["q one", "q two"]]));
const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

test("every failure of the suggestion host is counted by its own code, and a usable answer closes the run of failures", async () => {
  reset();
  const seq = [res(429, "", { "retry-after": "30" }), res(403), res(500), res(200, "<html>"), okBox()];
  let i = 0;
  const f = async () => seq[i++];
  for (let k = 0; k < 4; k++) assert.equal(await askBox(f, "x"), null);
  assert.deepEqual(BOX_ASKS.codes, { RATE_LIMITED: 1, SOURCE_NOT_PERMITTED: 1, HTTP_500: 1, INVALID_RESPONSE: 1 });
  assert.equal(BOX_ASKS.retryAfterMs, 30_000);
  assert.equal(BOX_ASKS.failRun, 4);
  assert.ok(Array.isArray(await askBox(f, "x")));
  assert.equal(BOX_ASKS.failRun, 0);
  reset();
  await askBox(async () => { const e = new Error("t"); e.name = "TimeoutError"; throw e; }, "x");
  await askBox(async () => { throw new Error("socket"); }, "x");
  assert.deepEqual(BOX_ASKS.codes, { TIMEOUT: 1, NETWORK_ERROR: 1 });
});

test("the bounded wait: backoff grows, honours Retry-After, stays inside its tries and budget, and never loops", async () => {
  reset();
  const waits = [];
  let n = 0;
  const f = async () => (++n <= 3 ? res(429, "", { "retry-after": "50" }) : okBox());
  const got = await boxRecover(f, { sleep: async (ms) => { waits.push(ms); }, random: () => 0.5 });
  assert.equal(got.ok, true);
  assert.equal(n, 4);
  assert.deepEqual(waits, [50_000, 50_000, 80_000]); // Retry-After 50 s, then the doubling passes it
  reset();
  let asked = 0;
  const dead = await boxRecover(async () => { asked++; return res(429); }, { sleep: async () => {}, random: () => 0.5 });
  assert.equal(dead.ok, false);
  assert.equal(asked, 4, "four tries, then it stops");
});

test("the market's unread reason names its source: the store answered and the suggestions did not is never the store's failure", () => {
  assert.equal(unreadSource({ reason: "NOT_CHECKED", similar: 120 }), "SUGGESTIONS_UNAVAILABLE");
  assert.equal(unreadSource({ reason: "NOT_CHECKED", similar: 0 }), "SUGGESTIONS_UNAVAILABLE");
  assert.equal(unreadSource({ reason: "NOT_CHECKED", similar: null }), "STORE_UNAVAILABLE");
  assert.equal(unreadSource(null), "STORE_UNAVAILABLE");
  assert.equal(unreadSource({ reason: "SATURATED", similar: 9000 }), null);
  assert.equal(unreadSource({ reason: "UNKNOWN", similar: 10 }), null);
});

const bookOf = (today) => ({ v: RACE.v, sheets: [{ d: addDays(today, -RACE.worldHorizons[0]), picks: [
  { side: "radar", id: "4100000001", name: "alpha thing", key: "alpha thing", early: true, base: 20 },
  { side: "radar", id: "4100000002", name: "beta thing", key: "beta thing", early: true, base: 20 },
  { side: "rank", id: "4100000003", name: "gamma thing", key: "gamma thing", early: false, base: 400 },
] }] });

test("what is due is read once: a second call the same morning asks nothing that was already read", async () => {
  reset();
  const today = "2026-12-13";
  let boxCalls = 0;
  const f = async (url) => { if (String(url).includes("robots.txt")) return res(404); boxCalls++; return okBox(); };
  let book = await dueReadings(bookOf(today), { today, env: {}, fetchImpl: f, polite: 0 });
  assert.equal(worldDue(book, today).length, 0, "both early picks got their world grade");
  const first = boxCalls;
  assert.ok(first > 0);
  const before = JSON.stringify(book);
  book = await dueReadings(book, { today, env: {}, fetchImpl: f, polite: 0 });
  assert.equal(boxCalls, first, "no question asked twice");
  assert.equal(JSON.stringify(book), before, "a reading already kept is never rewritten");
});

test("the suggestion host down: one bounded wait, then the rest stay unread (never quiet), and the store's part is untouched", async () => {
  reset();
  const today = "2026-12-13";
  const f = async (url) => (String(url).includes("robots.txt") ? res(404) : res(429));
  let waited = 0;
  const lines = [];
  const book = await dueReadings(bookOf(today), { today, env: {}, fetchImpl: f, polite: 0, log: (l) => lines.push(l), recover: async () => { waited++; return { ok: false }; } });
  assert.equal(waited, 1, "one wait, no loop");
  assert.equal(worldDue(book, today).length, 2, "still due: unread is not a reading");
  for (const s of book.sheets) for (const p of s.picks) assert.equal(p.w, undefined);
  assert.ok(lines.some((l) => l.includes("SUGGESTIONS_UNAVAILABLE")));
  assert.ok(!lines.join("\n").includes("alpha"), "no name in the log");
  assert.ok(boxDown());
  assert.ok(BOX_ASKS.failRun >= BOX_DOWN_AFTER);
});

test("the business result is apart from the technical one: no sheet or a grade still due is INCOMPLETE", () => {
  const today = "2026-12-13";
  const due = { race: bookOf(today) };
  const b = businessOf(due, today);
  assert.equal(b.sheet, false);
  assert.equal(b.worldDue, 2);
  assert.equal(b.complete, false);
  const done = { race: { sheets: [{ d: today, picks: [] }] } };
  assert.equal(businessOf(done, today).complete, true);
  const t = businessText({ day: today, ...b, box: { asked: 27, answered: 0, codes: { RATE_LIMITED: 27 } }, store: { answered: 165, empty: 30, refused: {} } });
  assert.equal(t.ok, false);
  assert.match(t.line, /INCOMPLETE · race sheet NOT written/);
  assert.match(t.line, /RATE_LIMITED 27/);
  assert.equal(businessText(null).ok, false, "no result file is UNKNOWN, never a success");
});

test("an existing history is never replaced by an empty one: a failed or damaged download stops the run", async () => {
  const body = "sealed-history-bytes";
  const digest = `sha256:${createHash("sha256").update(body).digest("hex")}`;
  const rel = (asset) => res(200, JSON.stringify({ assets: asset ? [asset] : [] }));
  const meta = { id: 7, name: "hunter.enc", size: body.length, digest };
  assert.equal(copyProblem(Buffer.from(body), meta), null);
  assert.equal(copyProblem(Buffer.from("short"), meta), "SIZE_MISMATCH");
  assert.equal(copyProblem(Buffer.from("sealed-history-bytez"), meta), "SHA256_MISMATCH");
  assert.equal(copyProblem(Buffer.alloc(0), meta), "EMPTY_FILE");
  const ctx = { repo: "o/r", token: "t", log: () => {} };
  // the release holds no file: the one true "no state yet"
  let out = mkdtempSync(join(tmpdir(), "hg-"));
  assert.deepEqual(await fetchState(out, { ...ctx, fetchImpl: async () => rel(null) }), { none: true });
  assert.equal(existsSync(join(out, "hunter.enc")), false);
  // the release cannot be read: stop
  await assert.rejects(assetOf({ ...ctx, fetchImpl: async () => res(500) }), /unreadable/);
  // the file exists and the download fails or is cut: stop, nothing written
  out = mkdtempSync(join(tmpdir(), "hg-"));
  await assert.rejects(fetchState(out, { ...ctx, fetchImpl: async (u) => (String(u).includes("/assets/") ? res(502) : rel(meta)) }), /could not be read whole \(HTTP_502\)/);
  await assert.rejects(fetchState(out, { ...ctx, fetchImpl: async (u) => (String(u).includes("/assets/") ? res(200, "cut") : rel(meta)) }), /SIZE_MISMATCH/);
  assert.equal(existsSync(join(out, "hunter.enc")), false);
  // read whole: kept, with the copy that is the way back
  const good = async (u) => (String(u).includes("/assets/") ? res(200, body) : rel(meta));
  await fetchState(out, { ...ctx, fetchImpl: good });
  assert.equal(readFileSync(join(out, "hunter.prev.enc"), "utf8"), body);
  // the release changed while the run worked: nothing is uploaded over it
  assert.equal(await unchanged(out, { ...ctx, fetchImpl: good }), true);
  await assert.rejects(unchanged(out, { ...ctx, fetchImpl: async () => rel({ ...meta, id: 8, digest: "sha256:other" }) }), /another file/);
});

test("the workflow: a push keeps nothing, the second pass is one pass and never on a push, the guard runs before the hunt", () => {
  const y = readFileSync(new URL("../.github/workflows/radar-v3.yml", import.meta.url), "utf8");
  assert.ok(y.indexOf("state-guard.mjs fetch") < y.indexOf("node scripts/radar-v3/run.mjs hunter-in hunter-out"));
  assert.ok(!y.includes('|| echo "hunter: no state of its own yet"'), "a failed download is no longer read as no history");
  const keep = y.slice(y.indexOf("- name: Keep (encrypted files only)"), y.indexOf("- name: The morning's business result"));
  assert.match(keep, /github\.event_name != 'push'/);
  assert.ok(keep.indexOf("state-guard.mjs unchanged") < keep.indexOf("gh release upload radar-v3 hunter-out/hunter.enc"));
  const second = y.slice(y.indexOf("- name: A second, quieter pass"), y.indexOf("- name: Keep (encrypted files only)"));
  assert.match(second, /github\.event_name != 'push'/);
  assert.equal(second.split("run.mjs hunter-in hunter-out").length - 1, 1, "one more pass, no loop");
  assert.match(second, /sleep 1500/);
});

test("the frozen radar's unknown check is read, never edited: the hunter only names the source beside it", () => {
  const race = readFileSync(new URL("../scripts/radar-v3/race.mjs", import.meta.url), "utf8");
  assert.ok(!race.includes("the store answered none of the"), "the log no longer blames the store for a suggestion failure");
  assert.ok(race.includes("dueReadings") && race.includes("unreadSource"));
  const run = readFileSync(new URL("../scripts/radar-v3/run.mjs", import.meta.url), "utf8");
  assert.ok(run.indexOf("await raceDuePass(") < run.indexOf("await sparkPass("), "what is due is read before the spark questions");
});
