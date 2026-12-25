// Scheduler fairness: with a small per-run budget (the light cron runs 2 jobs),
// due jobs must run most-overdue-first. Registration order used to decide,
// so every job registered after the first two starved for days (the Luna
// status then correctly showed OVERDUE for 10 of 13 jobs).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerJob, runDueJobs, dueAt, wasKilled } from "../src/lib/cloud/growthScheduler.js";
import { detectOpportunities, runGrowthCycle } from "../src/lib/cloud/lunaGrowth.js";

test("runDueJobs runs the longest-waiting due jobs first", async () => {
  const NOW = 10_000_000_000;
  const ran = [];
  // Registered in this order on purpose: a and b first.
  for (const id of ["fair-a", "fair-b", "fair-c", "fair-d"]) {
    registerJob(id, { intervalMs: 1000, maxDurationMs: 1000, fn: async () => { ran.push(id); return { ok: true }; } });
  }
  const store = new Map([
    ["growth:job:fair-a", { lastRunAt: NOW - 1500 }], // just became due
    ["growth:job:fair-b", { lastRunAt: NOW - 1200 }], // just became due
    // fair-c never ran
    ["growth:job:fair-d", { lastRunAt: NOW - 900_000 }], // waiting the longest
  ]);
  const kvGet = async (k) => store.get(k) ?? null;
  const kvSet = async (k, v) => { store.set(k, v); };

  await runDueJobs({ kvGet, kvSet, now: NOW, maxJobs: 2 });
  assert.deepEqual(ran, ["fair-c", "fair-d"], "never-run and longest-waiting jobs run before recently-run ones");

  // Next run: the two that were skipped get their turn.
  ran.length = 0;
  await runDueJobs({ kvGet, kvSet, now: NOW + 10, maxJobs: 2 });
  assert.deepEqual(ran.sort(), ["fair-a", "fair-b"]);
});

test("the light cron is time-boxed, not count-boxed: due jobs run until the budget is spent", async () => {
  const NOW = 20_000_000_000;
  const ran = [];
  let t = 0;
  const clock = () => t;
  for (const id of ["budget-a", "budget-b", "budget-c", "budget-d", "budget-e"]) {
    registerJob(id, { intervalMs: 1000, maxDurationMs: 1000, fn: async () => { ran.push(id); t += 30_000; return { ok: true }; } });
  }
  const store = new Map();
  const kvGet = async (k) => store.get(k) ?? null;
  const kvSet = async (k, v) => { store.set(k, v); };
  const results = await runDueJobs({ kvGet, kvSet, now: NOW, budgetMs: 90_000, clock });
  const mine = results.filter((r) => String(r.id).startsWith("budget-"));
  assert.equal(ran.length, 3, "30s jobs within a 90s budget → 3 jobs (a fixed limit of 2 used to leave the rest overdue)");
  assert.equal(mine.filter((r) => r.skipped === "time_budget").length, 2, "the rest are deferred, not dropped");
  // Next beat: the deferred ones have waited longest and go first.
  ran.length = 0;
  t = 0;
  await runDueJobs({ kvGet, kvSet, now: NOW + 10, budgetMs: 90_000, clock });
  assert.deepEqual(ran.filter((id) => id.startsWith("budget-")).slice(0, 2).sort(), ["budget-d", "budget-e"]);
});

test("a job whose worker was killed never blocks the others: it waits its turn, longer after every kill", async (t) => {
  const H = 3_600_000;
  const NOW = 30_000_000_000;
  const job = { intervalMs: 6 * H, maxDurationMs: 120_000 };
  assert.equal(wasKilled({ state: "running", startedAt: NOW - 60_000 }, job, NOW), false, "still inside its time");
  assert.equal(wasKilled({ state: "running", startedAt: NOW - H }, job, NOW), true);
  assert.equal(dueAt({ state: "running", startedAt: NOW, kills: 0 }, job, NOW + H), NOW + H);
  assert.equal(dueAt({ state: "running", startedAt: NOW, kills: 1 }, job, NOW + H), NOW + 2 * H);
  assert.equal(dueAt({ state: "running", startedAt: NOW, kills: 9 }, job, NOW + H), NOW + 6 * H, "never longer than its own interval");

  // The night of 25.12: one job is killed on every beat, the hourly job behind it must still run.
  const ran = [];
  const store = new Map();
  const kvGet = async (k) => store.get(k) ?? null;
  let dead = false;
  const kvSet = async (k, v) => { if (!dead) store.set(k, v); };
  registerJob("kill-heavy", { ...job, fn: async () => { ran.push("heavy"); dead = true; throw new Error("killed"); } });
  registerJob("kill-hourly", { intervalMs: H, maxDurationMs: 1000, fn: async () => { if (!dead) ran.push("hourly"); return { ok: true }; } });
  store.set("growth:job:kill-hourly", { state: "success", lastRunAt: NOW - 5 * H });
  for (let beat = 0; beat < 8; beat++) {
    dead = false;
    const at = NOW + beat * (H + 1000);
    t.mock.method(Date, "now", () => at);
    await runDueJobs({ kvGet, kvSet, now: at });
  }
  assert.ok(ran.filter((x) => x === "hourly").length >= 5, `the hourly job kept running: ${ran.join(",")}`);
  assert.ok(ran.filter((x) => x === "heavy").length >= 2, "the killed job is still tried again");
  assert.ok(store.get("growth:job:kill-heavy").kills >= 1);
});

test("the growth cycle scans the catalog once for the whole run, with the same result", async () => {
  const now = 1_798_000_000_000;
  const products = Array.from({ length: 343 }, (_, i) => ({ id: `p${i}`, title: `Ring ${i}`, status: "approved", marketerId: "m", affiliateUrl: `https://s.click.aliexpress.com/e/${i}`, createdAt: now - i * 86_400_000, clicks: 1 }));
  const clicks = Array.from({ length: 226 }, (_, i) => ({ productId: `p${i % 40}`, ts: now - i * 3_600_000 }));
  const base = { products, clicks, sales: [], campaigns: [], marketers: [{ id: "m" }], now };
  const scan = detectOpportunities({ products, sales: [], clicks, now });
  const alone = await runGrowthCycle({ ...base, product: products[3] });
  const shared = await runGrowthCycle({ ...base, product: products[3], scan });
  assert.deepEqual(shared.actions[0], alone.actions[0]);
  assert.equal(shared.ok, alone.ok);
  const src = readFileSync(new URL("../src/lib/cloud/autonomousJobs.js", import.meta.url), "utf8");
  assert.match(src, /const scan = detectOpportunities\([\s\S]{0,400}?for \(const product[\s\S]{0,700}?\n\s+scan,/);
});
