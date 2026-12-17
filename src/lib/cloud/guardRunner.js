// 🛡️ The Radar Guardian's runner (src/lib/guard/guardian.js holds the checks). Runs every hour inside the scheduler's
// light cron (job "radar-guard") and on demand (POST mode=growth-engine&op=guard-run, cron auth). Reads the live records,
// runs every check, applies the safe fixes, and stores the report (guard:report, server-only).
//
// Writes, and only these:
//   • the catalog — hide a listed product that fails the store's gate (status "archived", archivedBy "guard"), show again
//     one it hid that passes; compare-and-swap on the row's version, read back, at most GUARD.maxChanges a run;
//   • guard:blocklist — items the owner's channel must never post again (a post that broke a rule);
//   • guard:readings, guard:report, guard:log — its own state.
// The store is read at most once a day (productdetail.get, 20 a request; the market read ≤ 24 a day, the radar's own
// limit). `GUARD_FIX=0` in the function's environment makes every run a dry run (findings only).
import { GUARD, applyGuard, boardFindings, usageFindings, channelFindings, finding, guardedProducts, identityVerdict, importFindings, itemOf, productVerdict, report, storeDecisions, withStoreReadings } from "../guard/guardian.js";
import { marketPhrase, marketPool } from "../growth/storeGate.js";
import { SUGGEST_HOST, SUGGEST_PATH, parseSuggest, robotsAllows, suggestUrl } from "../growth/israelGap.js";
import { client as catalogKv } from "./catalogArchive.js";

const arr = (v) => (Array.isArray(v) ? v : []);
const israelDay = (now) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(new Date(now));
const UA = "LikeLink2-radar/1.0 (+https://likelink2.vercel.app/radar)";

async function storeFacts(ids, { env, fetchImpl, now }) {
  const { aeCall, aeEnv, aeStatus } = await import("../../../api/_utils/aliexpressAffiliate.mjs");
  const facts = new Map();
  if (!aeStatus(env).configured) return { facts, read: false };
  const e = aeEnv(env);
  let answered = 0;
  for (let i = 0; i < ids.length; i += 20) {
    try {
      const res = await aeCall("aliexpress.affiliate.productdetail.get", { product_ids: ids.slice(i, i + 20).join(","), target_currency: "ILS", target_language: "EN", country: "IL", tracking_id: e.ALIEXPRESS_TRACKING_ID }, { env: e, fetchImpl, now });
      const rr = res?.aliexpress_affiliate_productdetail_get_response?.resp_result;
      if (Number(rr?.resp_code) !== 200 && Number(rr?.resp_code) !== 405) continue;
      answered++;
      for (const x of arr(rr?.result?.products?.product)) {
        const raw = x?.lastest_volume;
        const orders = raw === null || raw === undefined || raw === "" ? null : Number(raw);
        facts.set(String(x.product_id), { title: String(x.product_title || ""), orders: Number.isFinite(orders) ? orders : null });
      }
    } catch { /* unread stays unread: never a miss counted from a failed call */ }
  }
  return { facts, read: answered === Math.ceil(ids.length / 20) };
}

async function marketRead(phrase, { env, fetchImpl, now, canSuggest }) {
  const { aeCall, aeEnv } = await import("../../../api/_utils/aliexpressAffiliate.mjs");
  const e = aeEnv(env);
  let similar = null;
  let suggestions = null;
  try {
    const res = await aeCall("aliexpress.affiliate.product.query", { keywords: phrase, tracking_id: e.ALIEXPRESS_TRACKING_ID, target_currency: "ILS", target_language: "EN", ship_to_country: "IL", page_size: "1" }, { env: e, fetchImpl, now });
    const rr = res?.aliexpress_affiliate_product_query_response?.resp_result;
    if (Number(rr?.resp_code) === 200 && Number.isFinite(Number(rr.result?.total_record_count))) similar = Number(rr.result.total_record_count);
  } catch { similar = null; }
  if (canSuggest) {
    try {
      const r = await fetchImpl(suggestUrl(phrase, { hl: "en", gl: "us" }), { headers: { "user-agent": UA }, signal: AbortSignal.timeout(10_000) });
      suggestions = r.status === 200 ? parseSuggest(await r.text()) : null;
    } catch { suggestions = null; }
  }
  return { phrase, similar, suggestions };
}

async function suggestAllowed(fetchImpl) {
  try {
    const r = await fetchImpl(`${SUGGEST_HOST}/robots.txt`, { headers: { "user-agent": UA }, redirect: "manual", signal: AbortSignal.timeout(10_000) });
    const text = await r.text();
    if (r.status === 200 && /^\s*<(?:!doctype\s+html|html)[\s>]/i.test(text)) return false;
    return robotsAllows(r.status, text, SUGGEST_PATH);
  } catch { return false; }
}

/** One run of the guardian. Never throws: a failure is a finding. */
export async function runGuard({ kvGet, kvSet, env = process.env, fetchImpl = globalThis.fetch, now = Date.now() } = {}) {
  const ownerId = String(env.MARKETPLACE_SINGLE_OWNER_ID || "msd6go4kff49s5");
  const fix = env.GUARD_FIX !== "0";
  const today = israelDay(now);
  const findings = [];
  const fixed = [];
  const checked = {};
  try {
    const board = await kvGet("radar:board", null);
    findings.push(...boardFindings(board, { now }));
    checked.radar = 2;
    // 📈 The database's read-volume watch (an estimate, never the official egress).
    findings.push(...usageFindings(await kvGet("ops:usage", null), { now }));
    checked.usage = 1;

    // 🛍️ The store.
    const kv = catalogKv({ env, fetchImpl });
    const cat = await kv.kvRead("marketplace:products");
    if (!cat.ok || !cat.version) {
      findings.push(finding("store", "catalog_unread", { severity: "medium" }));
    } else {
      const guarded = guardedProducts(arr(cat.value), { ownerId });
      // Only a product with an item number is read at the store; every one meets the identity check (below).
      const measured = guarded.filter((p) => itemOf(p));
      checked.store = guarded.length;
      checked.storeUnmeasured = guarded.length - measured.length;
      let readings = (await kvGet(GUARD.readingsKey, null)) || { items: {}, misses: {} };
      // The store is read once a day, and again when the radar's board changed (its own reads come in with it).
      if ((readings.at !== today || readings.boardAt !== (board?.at || null)) && measured.length) {
        const ids = measured.map((p) => itemOf(p));
        const got = await storeFacts(ids, { env, fetchImpl, now });
        if (!got.read) {
          findings.push(finding("store", "store_unread_today", { severity: "medium", fix: { kind: "retry", auto: true } }));
        } else {
          const facts = got.facts;
          const firstToday = readings.at !== today;
          readings = withStoreReadings(readings, facts, today);
          if (firstToday) for (const id of ids) if (!facts.has(id)) readings.misses[id] = (readings.misses[id] || 0) + 1;
          const hot = new Map(arr(board?.site?.hot).map((x) => [String(x.id), x]));
          const cooling = new Set(arr(board?.site?.cooling).map((x) => String(x.id)));
          const pool = marketPool([...facts.values()].map((f) => f.title));
          const verdicts = {};
          const due = [];
          for (const p of measured) {
            const id = itemOf(p);
            const h = hot.get(p.id);
            const v = productVerdict(p, { facts: facts.get(id) || null, series: readings.items?.[id] || [], missed: readings.misses?.[id] || 0, boardMarket: h?.market || null, boardState: h ? "HOT" : cooling.has(p.id) ? "COOLING" : null });
            verdicts[p.id] = v;
            if (v.hold && v.rule === "market_read_due") due.push(p);
          }
          if (due.length) {
            const canSuggest = await suggestAllowed(fetchImpl);
            for (const p of due.slice(0, GUARD.marketReads)) {
              const f = facts.get(itemOf(p));
              const phrase = marketPhrase(f.title, pool);
              const m = phrase ? await marketRead(phrase, { env, fetchImpl, now, canSuggest }) : { phrase: null, similar: null, suggestions: null };
              verdicts[p.id] = productVerdict(p, { facts: f, series: readings.items?.[itemOf(p)] || [], market: m });
            }
          }
          readings = { ...readings, boardAt: board?.at || null, verdicts };
          await kvSet(GUARD.readingsKey, readings);
        }
      }
      // Every run applies the day's verdicts (idempotent: only a status that differs from its verdict changes).
      const verdicts = new Map(Object.entries(readings.at === today ? readings.verdicts || {} : {}));
      // A name needs no store read: the identity verdict is applied on every run, whether or not the store answered.
      for (const p of guarded) {
        const v = identityVerdict(p);
        if (v) verdicts.set(String(p.id), v);
      }
      checked.storeVerdicts = verdicts.size;
      const decisions = storeDecisions(guarded, verdicts);
      for (const d of decisions) findings.push(finding("store", d.action === "archive" ? d.reason : "back_on_the_gate", { id: d.id, severity: d.action === "archive" ? "high" : "info", fix: { kind: d.action, auto: true } }));
      if (fix && decisions.length) {
        let swapped = false;
        let applied = [];
        for (let i = 0; i < 3 && !swapped; i++) {
          const fresh = i === 0 ? cat : await kv.kvRead("marketplace:products");
          if (!fresh.ok || !fresh.version) break;
          const r = applyGuard(arr(fresh.value), decisions, { now });
          applied = r.applied;
          if (!applied.length) { swapped = true; break; }
          swapped = await kv.kvSwap("marketplace:products", r.products, fresh.version);
        }
        const back = swapped && applied.length ? await kv.kvRead("marketplace:products") : { ok: false };
        const stored = new Map(arr(back.ok ? back.value : []).map((x) => [String(x?.id || ""), x]));
        for (const a of applied) {
          if (stored.get(String(a.id))?.status === (a.action === "archive" ? "archived" : "approved")) fixed.push({ area: "store", id: a.id, action: a.action, rule: a.reason });
        }
        const done = new Set(fixed.map((x) => x.id));
        for (const f of findings) if (f.area === "store" && done.has(f.id)) f.fix = { ...f.fix, applied: true };
        if (!swapped) findings.push(finding("store", "catalog_changed_during_write", { severity: "medium", fix: { kind: "retry", auto: true } }));
      }
    }

    // 📣 The owner's channel.
    const hist = await kvGet(`channel:history:${ownerId}`, []);
    const ch = channelFindings(arr(hist), board, { now });
    checked.channel = arr(hist).length;
    if (ch.block.length) {
      const block = arr(await kvGet(GUARD.blockKey, []));
      const added = ch.block.filter((id) => !block.includes(id));
      if (fix && added.length) {
        await kvSet(GUARD.blockKey, [...block, ...added].slice(-500));
        for (const id of added) fixed.push({ area: "channel", id, action: "block", rule: "never_post_again" });
      }
      const blocked = new Set(fix ? [...block, ...added] : block);
      for (const f of ch.findings) if (blocked.has(f.id)) f.fix = { ...f.fix, applied: true };
    }
    findings.push(...ch.findings);

    // 🚪 The doors products come in by.
    findings.push(...importFindings(await kvGet("catalog:import:log", []), await kvGet("affiliate:aliexpress:last", null)));
    checked.imports = 2;
  } catch (e) {
    findings.push(finding("guard", "run_failed", { severity: "high", evidence: { error: String(e?.message || e).slice(0, 120) } }));
  }
  const repo = await kvGet(GUARD.repoKey, null).catch(() => null);
  const r = report({ at: new Date(now).toISOString(), findings, fixed, repo, checked });
  try {
    await kvSet(GUARD.reportKey, r);
    const log = arr(await kvGet(GUARD.logKey, []));
    if (fixed.length || r.state !== "OK") await kvSet(GUARD.logKey, [{ at: r.at, state: r.state, fixed, open: r.open.length }, ...log].slice(0, 200));
  } catch { /* the report never fails the run */ }
  return { ok: r.state !== "CRITICAL", ...r, dryRun: !fix };
}
