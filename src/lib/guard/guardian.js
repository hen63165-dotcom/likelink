// 🛡️ The Radar Guardian (שומר הרדאר) — the owner, 1.12: "build a system that checks all the time, by itself, finds
// every loophole and weakness and fixes it at once, instead of me asking you every time; so we can be calm".
//
// What it is, honestly: a fixed list of checks that run every hour on the live records, each with the rule it guards,
// the evidence it read and, where a safe fix exists, the fix it applied. It finds only what its checks look for; a new
// kind of weakness becomes a new check (and a test) the day it is found. Every fix is reversible and recorded; a check
// without a safe automatic fix is reported, never guessed at.
//
// The checks (pure here; the runner in src/lib/cloud/guardRunner.js reads and writes):
//   store     — every product the shop lists passes the store's gate (storeGate.js: no brand, model or copy claim,
//               under 5,000 orders a month, hot by two readings 3+ days apart, beyond the noise, the market read open);
//               a product that fails is hidden (status "archived", archivedBy "guard", reversible) and shown again the
//               day it passes; one the store stopped returning twice in a row is hidden (a dead buy link);
//   channel   — every post the owner's channel sent in the last days passes the same identity check and was open by the
//               radar's own market read; a violator is blocked from every later post (guard:blocklist);
//   imports   — products join only through the gate (the shelf, her own picks): an import from any other door is a
//               loophole reopened (the blind daily import stopped on 1.12);
//   radar     — the radar's board is fresh (≤ 30 h) and carries its call gate;
//   repo      — the frozen engine's hashes, 12 functions, the Edge bundle built from the code it claims, the live site
//               answering and serving main's commit (from the GitHub workflow, scripts/guard/repo-check.mjs).
import { identityRefusal, marketVerdict, riseOf } from "../growth/storeGate.js";
import { addItemReading } from "../growth/radarOpportunity.js";
import { isMass } from "../growth/saturation.js";

export const GUARD = Object.freeze({
  version: "guard-1",
  maxChanges: 80, // per run, like the radar's own archive
  boardMaxHours: 30,
  channelDays: 7,
  missesToHide: 2, // the store must miss an item twice in a row before its link counts as dead
  marketReads: 24, // the radar's own daily limit for the market check
  saturationHides: false, // 23.12, the owner: rising only; `true` restores the rule of 1.12
  identityOnly: true, // 23.12, the owner: "do not hide anything any more, I mean all the products": the guard hides only for a name (brand, copy claim, licensed character, unlisted kind) and shows again what it hid for anything else; `false` restores the rules below
  keepDays: 21,
  readingsKey: "guard:readings",
  reportKey: "guard:report",
  blockKey: "guard:blocklist",
  logKey: "guard:log",
  repoKey: "guard:repo",
});

export const SEVERITY = Object.freeze({ critical: 3, high: 2, medium: 1, info: 0 });
const DAY = 86_400_000;
const arr = (v) => (Array.isArray(v) ? v : []);
const clip = (s, n = 160) => String(s ?? "").replace(/[\u0000-\u001f]/g, " ").slice(0, n);

/** One finding: what rule broke, where, the evidence, and the fix (applied or needed). */
export function finding(area, rule, { severity = "high", id = null, evidence = null, fix = null } = {}) {
  return { area, rule, severity, id: id ? clip(id, 80) : null, evidence, fix };
}

/** Today's store readings added to the guard's history (one per day), items unseen for `keepDays` dropped. */
export function withStoreReadings(history = {}, facts = new Map(), today, { rules = GUARD } = {}) {
  const items = { ...(history?.items || {}) };
  const misses = { ...(history?.misses || {}) };
  for (const [id, f] of facts) {
    if (f && Number.isFinite(f.orders)) { items[id] = addItemReading(items[id] || [], [today, f.orders]); delete misses[id]; }
  }
  const cut = new Date(Date.parse(`${today}T00:00:00Z`) - rules.keepDays * DAY).toISOString().slice(0, 10);
  for (const [id, s] of Object.entries(items)) if (!arr(s).length || s.at(-1)[0] < cut) delete items[id];
  return { at: today, items, misses };
}

/**
 * The guard's own products: every product of the owner's the shop lists, or that the guard itself hid; a creator's
 * product is never touched. The audit of 6.12 found the guard read only the `ae-<item>` imports, while 10 of the 16
 * products the site listed were added in the Studio (and one was a seed): five of them carried a maker's label
 * (HTMCK, HH, Dukeen, Smyoue). Every one now meets the identity check; only those with an item number are also read
 * at the store (hot, saturated, cooling), and the report counts the others as `unmeasured`.
 */
export function guardedProducts(products = [], { ownerId = "" } = {}) {
  return arr(products).filter((p) => p && String(p.id || "") && String(p.marketerId || "") === ownerId
    && (p.status === "approved" || (p.status === "archived" && p.archivedBy === "guard")));
}

/** The store's item number of a guarded product, read from its id (`ae-<item>`), or null. */
export function itemOf(p = {}) {
  return /^ae-(\d+)$/.exec(String(p?.id || ""))?.[1] || null;
}

/** The identity refusal of every title a product carries (empty titles skipped), or null. */
function identityOf(p = {}, facts = null) {
  return [facts?.title, p.storeTitle, p.title].filter((t) => String(t || "").trim()).map((t) => identityRefusal(t)).find(Boolean) || null;
}

/**
 * The verdict that needs no store read, applied on every run: a brand, a maker's label, a model or a copy claim in a
 * stored title hides the product at once; a product with no item number is otherwise kept (and shown again if the guard
 * hid it for its name and the name is clean now). Null when the store's read decides.
 */
export function identityVerdict(p = {}) {
  const who = identityOf(p);
  if (who) return { ok: false, rule: who, name: true };
  return itemOf(p) ? null : { ok: true, rule: null, unmeasured: "no_item_number" };
}

/**
 * The store verdict of one product (pure): `ok` (keep or show), `hold` (missing data: never hidden for it), or a refusal
 * with its rule. `market` is today's market read when one was made; `boardMarket` the radar's own read from its board.
 */
export function productVerdict(p = {}, { facts = null, series = [], missed = 0, market = null, boardMarket = null, boardState = null, rules = GUARD } = {}) {
  // Every title the product carries (the store's English one when read, its stored store title, the shop's Hebrew one);
  // an empty one is skipped, never a refusal of its own. Asked before the store's answer: a name needs no store read.
  const who = identityOf(p, facts);
  if (who) return { ok: false, rule: who, name: true };
  if (!itemOf(p)) return { ok: true, rule: null, unmeasured: "no_item_number" };
  if (!facts) return missed >= rules.missesToHide ? { ok: false, rule: "store_not_returned" } : { hold: true, rule: "store_unread" };
  // 📈 The owner, 23.12: "take the 'not saturated' rule off and keep only what rises strongly". From then the guard
  // hides a product for its name, a dead link, cooling or a rise that stopped — never for how many sellers list it.
  if (!rules.saturationHides) {
    if (boardState === "COOLING") return { ok: false, rule: "cooling", by: "radar" };
    if (boardState === "HOT") return { ok: true, rule: null, by: "radar" };
    const r = riseOf(series);
    if (r.ok) return { ok: true, rule: null, weekPct: r.momentum.weekPct };
    return r.reason === "measured_once" ? { hold: true, rule: "measured_once" } : { ok: false, rule: r.reason, weekPct: r.momentum?.weekPct ?? null };
  }
  if (isMass(facts.orders)) return { ok: false, rule: "saturated_mass", orders: facts.orders };
  // The radar's own reads win when it has them (its board is the whole morning's reading, 15 days of history).
  if (boardMarket && ["SATURATED", "BUZZ"].includes(boardMarket.state)) return { ok: false, rule: boardMarket.state === "BUZZ" ? "already_buzzing" : "saturated_sellers", similar: boardMarket.similar ?? null, by: "radar" };
  if (boardState === "COOLING") return { ok: false, rule: "cooling", by: "radar" };
  if (boardState === "HOT" && boardMarket?.state === "OPEN") return { ok: true, rule: null, by: "radar" };
  const rise = riseOf(series);
  if (!rise.ok) return rise.reason === "measured_once" ? { hold: true, rule: "measured_once" } : { ok: false, rule: rise.reason, weekPct: rise.momentum?.weekPct ?? null };
  const m = boardMarket?.state === "OPEN" ? { state: "OPEN" } : market ? marketVerdict({ orders: facts.orders, ...market }) : null;
  if (!m) return { hold: true, rule: "market_read_due", rising: true };
  if (m.state !== "OPEN") return { ok: false, rule: m.reason || "market_unread" };
  return { ok: true, rule: null, weekPct: rise.momentum.weekPct };
}

/** Decisions from verdicts: hide what fails and is listed, show again what passes and the guard hid. */
export function storeDecisions(products = [], verdicts = new Map(), { rules = GUARD } = {}) {
  const out = [];
  for (const p of arr(products)) {
    const v = verdicts.get(String(p.id));
    if (!v || v.hold) continue;
    const fails = !v.ok && (v.name || !rules.identityOnly);
    if (fails && p.status === "approved") out.push({ id: p.id, action: "archive", reason: v.rule });
    else if (!fails && p.status === "archived" && p.archivedBy === "guard") out.push({ id: p.id, action: "restore", reason: "passes_the_gate" });
    if (out.length >= rules.maxChanges) break;
  }
  return out;
}

/** Apply the guard's decisions to the stored catalog (pure; only its own hides are ever undone). */
export function applyGuard(products = [], decisions = [], { now = Date.now() } = {}) {
  const by = new Map(arr(decisions).map((d) => [String(d.id), d]));
  const at = new Date(now).toISOString();
  const applied = [];
  const next = arr(products).map((p) => {
    const d = by.get(String(p?.id || ""));
    if (!d) return p;
    if (d.action === "archive" && p.status === "approved") {
      applied.push({ id: p.id, action: "archive", reason: d.reason });
      return { ...p, status: "archived", archivedAt: at, archivedBy: "guard", archivedReason: clip(d.reason, 80), archiveHistory: [...arr(p.archiveHistory), { action: "archive", at, by: "guard", reason: clip(d.reason, 80) }].slice(-20), updatedAt: now };
    }
    if (d.action === "restore" && p.status === "archived" && p.archivedBy === "guard") {
      applied.push({ id: p.id, action: "restore", reason: d.reason });
      const { archivedAt: _a, archivedBy: _b, archivedReason: _c, archiveEvidence: _d, ...rest } = p;
      return { ...rest, status: "approved", restoredAt: at, restoredBy: "guard", archiveHistory: [...arr(p.archiveHistory), { action: "restore", at, by: "guard", reason: clip(d.reason, 80) }].slice(-20), updatedAt: now };
    }
    return p;
  });
  return { products: next, applied };
}

/** The channel's recent posts against the gate: each violator is a finding and joins the block list. */
export function channelFindings(history = [], board = null, { now = Date.now(), rules = GUARD } = {}) {
  const market = new Map();
  for (const x of arr(board?.pool?.list)) market.set(String(x.id), x.market?.state || null);
  for (const x of arr(board?.site?.hot)) market.set(String(x.id).replace(/^ae-/, ""), x.market?.state || null);
  const since = now - rules.channelDays * DAY;
  const out = [];
  const block = [];
  for (const h of arr(history)) {
    if (h?.state !== "SENT" || !(Date.parse(h.at) >= since)) continue;
    const id = String(h.itemId || String(h.productId || "").replace(/^ae-/, ""));
    const who = identityRefusal(h.title || "") || (String(h.title || "").trim().split(/\s+/).filter(Boolean).length < 2 ? "name_unclear" : null);
    const m = market.get(id);
    const rule = who || (m === "SATURATED" ? "saturated_market" : m === "BUZZ" ? "already_buzzing" : null);
    if (!rule) continue;
    out.push(finding("channel", rule, { id, severity: "high", evidence: { at: h.at, providerId: h.providerId || null, title: clip(h.title, 60) }, fix: { kind: "block_item", auto: true } }));
    block.push(id);
  }
  return { findings: out, block: [...new Set(block)] };
}

/** Imports through any door but the gate (the shelf, her own picks) since the gate opened. */
export function importFindings(importLog = [], affiliateLast = null, { since = "2026-12-01T00:00:00Z" } = {}) {
  const out = [];
  if (affiliateLast?.at && Date.parse(affiliateLast.at) > Date.parse(since)) {
    out.push(finding("imports", "blind_daily_import_ran", { severity: "critical", evidence: { at: affiliateLast.at, imported: affiliateLast.imported ?? null }, fix: { kind: "code", auto: false, what: "dailyAffiliateImport is called again: remove the call (autonomousJobs.js / marketingEngineHandler.mjs)" } }));
  }
  return out;
}

/** The radar's board: fresh, with its call gate. */
export function boardFindings(board = null, { now = Date.now(), rules = GUARD } = {}) {
  if (!board?.at) return [finding("radar", "board_missing", { severity: "critical", fix: { kind: "watch", auto: false } })];
  const out = [];
  const hours = (now - Date.parse(board.at)) / 3_600_000;
  if (!(hours <= rules.boardMaxHours)) out.push(finding("radar", "board_stale", { severity: "high", evidence: { at: board.at, hours: Math.round(hours) }, fix: { kind: "watch", auto: false, what: "the morning radar run did not store its board" } }));
  if (!board.callGate) out.push(finding("radar", "call_gate_missing", { severity: "high", evidence: { at: board.at } }));
  return out;
}

/** 📈 Read volume (supabase/ops/usage_watch.sql → kv 'ops:usage', 16.12). The database's own count of full kv value
 *  reads per hour: an ESTIMATE of load, never bytes and never the official egress, which only the provider's usage
 *  page states. A spike the watch flagged this hour is a finding; a watch silent for 3 hours is one too. */
export function usageFindings(usage = null, { now = Date.now() } = {}) {
  const official = { official_egress: "not_available_here", where: "Supabase → Organization → Usage" };
  if (!usage || typeof usage !== "object" || !usage.at) return [finding("usage", "usage_watch_missing", { severity: "medium", evidence: official })];
  const out = [];
  const hours = (now - Date.parse(usage.at)) / 3_600_000;
  if (!(hours <= 3)) out.push(finding("usage", "usage_watch_stale", { severity: "medium", evidence: { at: usage.at, ...official } }));
  const last = Array.isArray(usage.hours) ? usage.hours[0] : null;
  if (usage.spike_now === true || last?.spike === true) {
    out.push(finding("usage", "read_spike", { severity: "high", evidence: { kind: "estimate_full_value_reads_per_hour", reads: last?.reads ?? null, at: last?.at ?? usage.at, ...official }, fix: { kind: "watch", auto: false, what: "see which job or page read the big rows this hour" } }));
  }
  return out;
}

/** The report: counts by area and severity, the open findings, what was fixed this run. Never a secret. */
export function report({ at, findings = [], fixed = [], repo = null, checked = {} } = {}) {
  const open = arr(findings).filter((f) => !f.fix?.applied);
  const worst = open.reduce((m, f) => Math.max(m, SEVERITY[f.severity] ?? 0), -1);
  return {
    v: GUARD.version,
    at,
    state: worst >= SEVERITY.critical ? "CRITICAL" : worst >= SEVERITY.high ? "ATTENTION" : "OK",
    checked,
    fixed: arr(fixed).slice(0, 80),
    open: open.slice(0, 80),
    repo: repo && typeof repo === "object" ? { at: repo.at || null, state: repo.state || null, failed: arr(repo.failed).slice(0, 20) } : null,
  };
}

/** The public line (counts only): how fresh the last check is, how many rules it ran, how many it fixed. */
export function publicStatus(r = null, { now = Date.now() } = {}) {
  if (!r?.at) return { state: "UNKNOWN" };
  return { state: r.state, at: r.at, minutesAgo: Math.max(0, Math.round((now - Date.parse(r.at)) / 60_000)), checks: Object.values(r.checked || {}).reduce((a, b) => a + (Number(b) || 0), 0), fixed: arr(r.fixed).length, open: arr(r.open).length };
}
