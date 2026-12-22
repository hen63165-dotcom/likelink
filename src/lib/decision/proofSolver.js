// 🧮 The proof solver (the owner, 22.12: "an engine that does not guess the best decision; it tries to prove that
// no better decision exists within the information available… and shows exactly where the proof ends when data
// are missing"). Pure and deterministic: no model, no network, no clock, no randomness. The same input always
// gives the same answer, and every answer carries the reason for every candidate.
//
// A decision is: candidates, each with attributes; constraints every acceptable candidate must meet; one objective
// to minimise or maximise. An attribute is a known number, a known label, a range { lo, hi } it is known to lie
// in, or missing (null). A missing number is the whole of its domain when the caller gives one, else unbounded.
//
// What it proves, and only this:
//   - ELIMINATED: a constraint is violated for every value the attribute can still take. The constraint is named.
//   - PROVEN_OPTIMAL: a candidate meets every constraint for certain, and its worst possible objective value is
//     no worse than the best possible value of every candidate still standing. No completion of the missing data
//     can make another candidate strictly better.
//   - NO_FEASIBLE: every candidate is eliminated. That nothing fits is itself proven.
//   - UNDECIDED: the data do not settle it. It names the contenders (exactly the candidates that are best in at
//     least one completion of the missing data) and the decisive facts: the missing or ranged attributes of the
//     contenders, which are the only facts whose value can change the answer. A fact of an eliminated or beaten
//     candidate is never asked for.
// What it does not do: it does not forecast, it does not weigh objectives against each other, and it treats the
// missing attributes as independent of one another. Its answer is as true as its inputs. The contender set is
// exact for ranges and listed domains under <=, >= and == ; with "!=" or "in" on the objective's own attribute it
// can keep a candidate that is never best, and it never drops one that can be.

const OPS = new Set(["<=", ">=", "==", "!=", "in"]);
const isNum = (v) => typeof v === "number" && Number.isFinite(v);

/** An attribute as the set of values it can still take: { lo, hi } for a number, { is } for a label, or unknown. */
export function span(value, domain) {
  if (isNum(value)) return { lo: value, hi: value };
  if (typeof value === "string" || typeof value === "boolean") return { is: value };
  if (value && typeof value === "object" && isNum(value.lo) && isNum(value.hi) && value.lo <= value.hi) return { lo: value.lo, hi: value.hi };
  if (Array.isArray(domain)) return { any: [...domain] };
  if (domain && isNum(domain.lo) && isNum(domain.hi) && domain.lo <= domain.hi) return { lo: domain.lo, hi: domain.hi };
  return { lo: -Infinity, hi: Infinity, open: true };
}

/** A constraint against a span: SATISFIED for every possible value, VIOLATED for every possible value, or UNKNOWN. */
export function check(s, c) {
  const all = (t) => (t.every(Boolean) ? "SATISFIED" : t.some(Boolean) ? "UNKNOWN" : "VIOLATED");
  if ("is" in s) {
    if (c.op === "==") return s.is === c.value ? "SATISFIED" : "VIOLATED";
    if (c.op === "!=") return s.is !== c.value ? "SATISFIED" : "VIOLATED";
    if (c.op === "in") return c.value.includes(s.is) ? "SATISFIED" : "VIOLATED";
    return "UNKNOWN";
  }
  if ("any" in s) {
    if (!s.any.length) return "UNKNOWN";
    const ok = (v) => (c.op === "==" ? v === c.value : c.op === "!=" ? v !== c.value : c.op === "in" ? c.value.includes(v) : c.op === "<=" ? isNum(v) && v <= c.value : isNum(v) && v >= c.value);
    return all(s.any.map(ok));
  }
  if (c.op === "<=") return s.hi <= c.value ? "SATISFIED" : s.lo > c.value ? "VIOLATED" : "UNKNOWN";
  if (c.op === ">=") return s.lo >= c.value ? "SATISFIED" : s.hi < c.value ? "VIOLATED" : "UNKNOWN";
  if (c.op === "==") return s.lo === s.hi ? (s.lo === c.value ? "SATISFIED" : "VIOLATED") : c.value < s.lo || c.value > s.hi ? "VIOLATED" : "UNKNOWN";
  if (c.op === "!=") return s.lo === s.hi ? (s.lo !== c.value ? "SATISFIED" : "VIOLATED") : c.value < s.lo || c.value > s.hi ? "SATISFIED" : "UNKNOWN";
  if (c.op === "in") return s.lo === s.hi ? (c.value.includes(s.lo) ? "SATISFIED" : "VIOLATED") : "UNKNOWN";
  return "UNKNOWN";
}

/** The objective's span narrowed to the values that can still pass the constraints on that same attribute: a
 *  candidate can only be best at a value at which it is also acceptable. */
function within(s, ks) {
  if ("any" in s) {
    const ok = s.any.filter((v) => isNum(v) && ks.every((k) => check({ lo: v, hi: v }, k) === "SATISFIED"));
    return ok.length ? { lo: Math.min(...ok), hi: Math.max(...ok) } : { is: null };
  }
  if (!("lo" in s)) return s;
  let { lo, hi } = s;
  for (const k of ks) {
    if (k.op === "<=") hi = Math.min(hi, k.value);
    else if (k.op === ">=") lo = Math.max(lo, k.value);
    else if (k.op === "==" && isNum(k.value)) { lo = Math.max(lo, k.value); hi = Math.min(hi, k.value); }
  }
  return lo <= hi ? { lo, hi } : s;
}

function validate({ candidates, constraints = [], objective }) {
  if (!Array.isArray(candidates) || !candidates.length) return "candidates_required";
  const ids = new Set();
  for (const c of candidates) { if (!c || typeof c.id !== "string" || !c.id || ids.has(c.id)) return "candidate_ids_must_be_unique_strings"; ids.add(c.id); }
  for (const c of constraints) {
    if (!c || typeof c.attr !== "string" || !OPS.has(c.op)) return "bad_constraint";
    if (c.op === "in" ? !Array.isArray(c.value) : (c.op === "<=" || c.op === ">=") ? !isNum(c.value) : c.value === undefined || c.value === null) return "bad_constraint_value";
  }
  if (!objective || typeof objective.attr !== "string" || !["min", "max"].includes(objective.dir)) return "objective_required";
  return null;
}

/** Solve one decision. See the header for what each status proves. */
export function solve(problem) {
  const bad = validate(problem || {});
  if (bad) return { status: "INVALID", error: bad };
  const { candidates, constraints = [], objective, domains = {} } = problem;
  const sign = objective.dir === "min" ? 1 : -1;
  const rows = candidates.map((c) => {
    const attrs = c.attrs || {};
    const checks = constraints.map((k) => ({ ...k, result: check(span(attrs[k.attr], domains[k.attr]), k) }));
    const violated = checks.find((k) => k.result === "VIOLATED") || null;
    const o = within(span(attrs[objective.attr], domains[objective.attr]), constraints.filter((k) => k.attr === objective.attr));
    const numeric = "lo" in o;
    // cost: lower is better, whatever the direction.
    const best = numeric ? (sign === 1 ? o.lo : -o.hi) : -Infinity, worst = numeric ? (sign === 1 ? o.hi : -o.lo) : Infinity;
    const missing = [
      ...checks.filter((k) => k.result === "UNKNOWN").map((k) => k.attr),
      ...(best !== worst ? [objective.attr] : []),
    ];
    return { id: c.id, violated, certain: !violated && checks.every((k) => k.result === "SATISFIED"), best, worst, missing: [...new Set(missing)], o };
  });
  const standing = rows.filter((r) => !r.violated);
  const reasonOut = (r) => ({ id: r.id, why: "VIOLATES", constraint: { attr: r.violated.attr, op: r.violated.op, value: r.violated.value } });
  const eliminated = rows.filter((r) => r.violated).map(reasonOut);
  const shown = (r) => (r.best === r.worst ? (sign === 1 ? r.best : -r.best) : { lo: sign === 1 ? r.best : -r.worst, hi: sign === 1 ? r.worst : -r.best });
  if (!standing.length) return { status: "NO_FEASIBLE", winner: null, proof: eliminated, contenders: [], decisive: [], eliminated };

  // A candidate is beaten when some candidate that is feasible for certain is strictly better in every completion.
  const certain = standing.filter((r) => r.certain);
  const beatenBy = (r) => certain.find((d) => d.id !== r.id && d.worst < r.best) || null;
  const contenders = standing.filter((r) => !beatenBy(r));
  const beaten = standing.filter((r) => beatenBy(r)).map((r) => { const d = beatenBy(r); return { id: r.id, why: "WORSE", than: d.id, objective: objective.attr, value: shown(r), winnerValue: shown(d) }; });

  const winner = certain.find((c) => standing.every((d) => d.id === c.id || c.worst <= d.best)) || null;
  if (winner) {
    const proof = [
      ...eliminated,
      ...standing.filter((d) => d.id !== winner.id).map((d) => ({ id: d.id, why: d.best > winner.worst ? "WORSE" : "NO_BETTER", than: winner.id, objective: objective.attr, value: shown(d), winnerValue: shown(winner) })),
    ];
    return { status: "PROVEN_OPTIMAL", winner: { id: winner.id, objective: objective.attr, value: shown(winner) }, proof, contenders: [winner.id], decisive: [], eliminated };
  }
  const decisive = contenders.flatMap((r) => r.missing.map((attr) => ({ id: r.id, attr, why: attr === objective.attr && r.best !== r.worst ? "OBJECTIVE_NOT_EXACT" : "CONSTRAINT_UNREAD" })));
  return {
    status: "UNDECIDED", winner: null, proof: [...eliminated, ...beaten],
    contenders: contenders.map((r) => r.id), decisive, eliminated,
    note: "No candidate is proven best with the data given. The contenders are exactly those that are best in at least one completion of the missing data; the decisive facts are the only ones that can change the answer.",
  };
}
