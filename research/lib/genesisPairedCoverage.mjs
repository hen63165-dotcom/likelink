// Archive-only diagnostics. Never replace the live plan, alter a quota or write picks.
// Compare a bounded change with *the very same change* without learning. Holding
// exploration and shared picks fixed isolates the value of learning when to abstain.
const DAY = 86400000;
const shift = (day, n) => new Date(Date.parse(day) + n * DAY).toISOString().slice(0, 10);
const ids = plan => [...plan.exploration, ...plan.exploitation];
const groups = ["stale", "current"];

function checkPlan(plan) {
  const all = ids(plan);
  if (!Number.isSafeInteger(plan.budget) || plan.budget < 0 || plan.budget > 24 ||
      all.length > plan.budget || new Set(all).size !== all.length ||
      all.some(id => typeof id !== "string" || !id)) throw new Error("invalid coverage allocation");
}

// Only the original two plans may nominate products. Do not look at target-day data.
export function proposePairs(baseline, information, profiles) {
  checkPlan(baseline);
  checkPlan(information);
  if (baseline.cutoff !== information.cutoff || baseline.budget !== information.budget ||
      baseline.exploration.length !== information.exploration.length ||
      baseline.exploration.some((id, i) => id !== information.exploration[i]) ||
      baseline.exploitation.length !== information.exploitation.length) throw new Error("unpaired plans");

  const shared = new Set(information.exploitation);
  const reserved = new Set(ids(baseline));
  const needed = new Set([...reserved, ...shared]);
  const profile = new Map();
  for (const p of profiles) {
    if (!needed.has(p.id)) continue;
    if (profile.has(p.id) || !p.lastObserved || p.lastObserved > baseline.cutoff) throw new Error("invalid pair history");
    profile.set(p.id, p);
  }
  if (profile.size !== needed.size) throw new Error("missing pair profile");

  const incoming = information.exploitation.filter(id => {
    const p = profile.get(id);
    return !reserved.has(id) && p.lastObserved === baseline.cutoff && Number.isSafeInteger(p.orders) && p.orders > 0;
  });
  // Lower baseline priority first within each group. Preserve the order of all other slots.
  const outgoing = baseline.exploitation.map((id, index) => ({
    id, index, group: profile.get(id).lastObserved === baseline.cutoff ? "current" : "stale"
  })).filter(p => !shared.has(p.id)).reverse();
  const ranked = groups.flatMap(group => outgoing.filter(p => p.group === group));
  const cap = Math.min(Math.floor(ids(baseline).length / 4), incoming.length);
  return ranked.slice(0, cap).map((p, i) => ({ ...p, replacement: incoming[i] }));
}

// Two separate seven-day blocks must both improve, on more winning days than
// losing days. Require at least three informative mornings per block and pause
// on a negative balance in the most recent three. Always exclude today's results.
export function pairDecision(history, cutoff, group) {
  if (!groups.includes(group)) throw new Error("unknown coverage group");
  const start = shift(cutoff, -14), middle = shift(cutoff, -7);
  const mature = history.filter(r => r.target >= start && r.target < cutoff && r[group]?.pairs > 0)
    .sort((a, b) => a.target.localeCompare(b.target));
  if (new Set(mature.map(r => r.target)).size !== mature.length) throw new Error("duplicate paired day");
  const net = r => r[group].gained - r[group].lost;
  const sum = block => block.reduce((s, r) => s + net(r), 0);
  const supports = block => block.length >= 3 && sum(block) > 0 &&
    block.reduce((s, r) => s + Math.sign(net(r)), 0) > 0;
  if (!supports(mature.filter(r => r.target < middle)) ||
      !supports(mature.filter(r => r.target >= middle))) return "WAIT";
  return sum(mature.slice(-3)) < 0 ? "PAUSE" : "USE";
}

function substitute(baseline, pairs) {
  const exploitation = [...baseline.exploitation];
  for (const p of pairs) exploitation[p.index] = p.replacement;
  const plan = { ...baseline, exploitation };
  checkPlan(plan);
  return plan;
}

// Read only past paired outcomes here. The caller scores both versions after selection.
export function pairedPlans(baseline, information, profiles, history) {
  const pairs = proposePairs(baseline, information, profiles);
  const decisions = Object.fromEntries(groups.map(g => [g, pairDecision(history, baseline.cutoff, g)]));
  const applied = pairs.filter(p => decisions[p.group] === "USE");
  return { pairs, decisions, applied, fixed: substitute(baseline, pairs), learned: substitute(baseline, applied) };
}

function countPairs(pairs, observed) {
  let gained = 0, lost = 0;
  for (const p of pairs) {
    const before = observed.has(p.id), after = observed.has(p.replacement);
    if (after && !before) gained++;
    if (before && !after) lost++;
  }
  return { pairs: pairs.length, gained, lost };
}

export function pairedFeedback(target, plans, observed) {
  if (target !== shift(plans.fixed.cutoff, 1)) throw new Error("wrong feedback day");
  const full = Object.fromEntries(groups.map(group => [
    group, countPairs(plans.pairs.filter(p => p.group === group), observed)
  ]));
  const score = plan => ids(plan).filter(id => observed.has(id)).length;
  return {
    target, ...full, applied: countPairs(plans.applied, observed), decisions: plans.decisions,
    fixed: score(plans.fixed), learned: score(plans.learned)
  };
}

// Separate audit, never used to choose a plan. Require two exact dates and a
// positive starting value. Retain every slot, even on a missing outcome day.
export function weekAudit() {
  const blank = () => ({
    slots: 0, pending: 0, absentDay: 0, noBase: 0, missing: 0, readable: 0, doubled: 0
  });
  const arms = { baseline: blank(), information: blank(), fixed: blank(), learned: blank() };
  const first = {}, seen = {};
  for (const name of Object.keys(arms)) {
    first[name] = { ...blank(), repeats: 0, nextDayObserved: 0 };
    seen[name] = new Set();
  }
  let lastCutoff = null;
  const valid = x => Number.isSafeInteger(x) && x >= 0;
  function record(stats, reason, doubled) {
    stats.slots++;
    stats[reason]++;
    if (doubled) stats.doubled++;
  }
  return {
    arms, first,
    grade(plans, byDay, latest) {
      const cutoff = plans.baseline.cutoff, due = shift(cutoff, 7);
      if (lastCutoff && cutoff < lastCutoff) throw new Error("audit must run in date order");
      const next = shift(cutoff, 1);
      for (const name of Object.keys(arms)) {
        if (plans[name]?.cutoff !== cutoff) throw new Error("misaligned audit day");
        checkPlan(plans[name]);
      }
      lastCutoff = cutoff;
      for (const [name, stats] of Object.entries(arms)) {
        for (const id of ids(plans[name])) {
          // Remember the first selection, including unreadable ones. A later
          // success cannot displace an earlier miss or a missing observation.
          const repeated = seen[name].has(id);
          seen[name].add(id);
          const base = byDay[cutoff]?.o?.[id], end = due <= latest ? byDay[due]?.o?.[id] : undefined;
          const reason = due > latest ? "pending" : !byDay[due]?.o ? "absentDay" :
            !valid(base) || !base ? "noBase" : !valid(end) ? "missing" : "readable";
          const doubled = reason === "readable" && end >= 2 * base;
          record(stats, reason, doubled);
          if (repeated) { first[name].repeats++; continue; }
          record(first[name], reason, doubled);
          if (next <= latest && valid(byDay[next]?.o?.[id])) first[name].nextDayObserved++;
        }
      }
    }
  };
}

function totals() {
  return { observed: 0, wins: 0, ties: 0, losses: 0, net: 0, maxDrawdown: 0, worstDay: 0 };
}

function performance(rows, score, reference) {
  const out = totals();
  let peak = 0;
  for (const r of rows) {
    const value = score(r), delta = value - reference(r);
    out.observed += value;
    out[delta > 0 ? "wins" : delta < 0 ? "losses" : "ties"]++;
    out.net += delta;
    peak = Math.max(peak, out.net);
    out.worstDay = Math.min(out.worstDay, delta);
    out.maxDrawdown = Math.max(out.maxDrawdown, peak - out.net);
  }
  return out;
}

// Report only counts. A better candidate pool is not proof that the learner helped.
export function pairedSummary(records, history) {
  if (records.length !== history.length) throw new Error("incomplete paired history");
  const rows = records.map((r, i) => {
    const h = history[i];
    if (r.target !== h.target) throw new Error("misaligned paired history");
    const delta = group => group.gained - group.lost;
    const fixed = r.baseline + delta(h.stale) + delta(h.current);
    const learned = r.baseline + delta(h.applied);
    if (fixed !== h.fixed || learned !== h.learned || [fixed, learned].some(n => n < 0 || n > r.slots))
      throw new Error("impossible paired count");
    return { ...r, fixed, learned };
  });
  const sum = f => rows.reduce((s, r, i) => s + f(r, history[i]), 0);
  const baseline = r => r.baseline, fixed = r => r.fixed, learned = r => r.learned;
  return {
    experimental: true, retrospective: true, metric: "ARCHIVED_OBSERVATION_COVERAGE_ONLY",
    windows: rows.length, slots: sum(r => r.slots), baseline: sum(baseline),
    proposed: sum((r, h) => h.stale.pairs + h.current.pairs),
    applied: sum((r, h) => h.applied.pairs),
    gained: sum((r, h) => h.applied.gained), lost: sum((r, h) => h.applied.lost),
    pausedDays: sum((r, h) => Number(groups.some(g => h[g].pairs && h.decisions[g] === "PAUSE"))),
    fixedVsBaseline: performance(rows, fixed, baseline),
    learnedVsBaseline: performance(rows, learned, baseline),
    learnedVsFixed: performance(rows, learned, fixed),
    learnedVsInformation: performance(rows, learned, r => r.information),
    productionDecision: null, callsMade: 0, superiorityProven: false
  };
}
