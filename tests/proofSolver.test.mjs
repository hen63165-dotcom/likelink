// The proof solver (the owner, 22.12): it never guesses. These tests check its proofs against brute force: every
// completion of the missing data is enumerated, and what the solver calls proven must hold in all of them.
import test from "node:test";
import assert from "node:assert/strict";
import { check, solve, span } from "../src/lib/decision/proofSolver.js";

const shop = {
  candidates: [
    { id: "a", attrs: { price: 30, rating: 96, shipsToIL: true } },
    { id: "b", attrs: { price: 22, rating: 91, shipsToIL: true } },
    { id: "c", attrs: { price: 25, rating: 97, shipsToIL: true } },
    { id: "d", attrs: { price: 19, rating: 98, shipsToIL: false } },
  ],
  constraints: [{ attr: "rating", op: ">=", value: 95 }, { attr: "shipsToIL", op: "==", value: true }],
  objective: { attr: "price", dir: "min" },
};

test("full data: the cheapest acceptable candidate is proven, with a reason for every other", () => {
  const r = solve(shop);
  assert.equal(r.status, "PROVEN_OPTIMAL");
  assert.equal(r.winner.id, "c");
  assert.deepEqual(r.proof.map((p) => [p.id, p.why]).sort(), [["a", "WORSE"], ["b", "VIOLATES"], ["d", "VIOLATES"]]);
  assert.equal(r.proof.find((p) => p.id === "b").constraint.attr, "rating");
  assert.deepEqual(r.decisive, []);
});

test("missing data: it does not guess; it names the contenders and only the facts that can change the answer", () => {
  const p = structuredClone(shop);
  p.candidates[1].attrs.rating = null;          // b: rating unread; cheaper than c if it passes
  p.candidates[0].attrs.rating = null;          // a: rating unread too, but a is dearer than c whatever it is
  p.candidates[3].attrs.price = null;           // d: price unread, but d is eliminated (does not ship)
  const r = solve(p);
  assert.equal(r.status, "UNDECIDED");
  assert.deepEqual(r.contenders.sort(), ["b", "c"]);
  assert.deepEqual(r.decisive, [{ id: "b", attr: "rating", why: "CONSTRAINT_UNREAD" }]);
  // Answering the one decisive fact settles it, either way.
  p.candidates[1].attrs.rating = 99; assert.equal(solve(p).winner.id, "b");
  p.candidates[1].attrs.rating = 90; assert.equal(solve(p).winner.id, "c");
});

test("a range can be enough to prove, and a tie is a proof that nothing is better", () => {
  const r = solve({ candidates: [{ id: "x", attrs: { price: { lo: 10, hi: 12 } } }, { id: "y", attrs: { price: { lo: 12, hi: 20 } } }], objective: { attr: "price", dir: "min" } });
  assert.equal(r.status, "PROVEN_OPTIMAL");
  assert.equal(r.winner.id, "x");
  assert.equal(r.proof[0].why, "NO_BETTER");
  const max = solve({ candidates: [{ id: "x", attrs: { m: 5 } }, { id: "y", attrs: { m: { lo: 1, hi: 4 } } }], objective: { attr: "m", dir: "max" } });
  assert.equal(max.winner.id, "x");
});

test("nothing fits is proven too; a bad problem is refused, never answered", () => {
  const r = solve({ ...shop, constraints: [{ attr: "rating", op: ">=", value: 99 }] });
  assert.equal(r.status, "NO_FEASIBLE");
  assert.equal(r.proof.length, 4);
  assert.equal(solve({ candidates: [], objective: shop.objective }).status, "INVALID");
  assert.equal(solve({ candidates: [{ id: "a" }, { id: "a" }], objective: shop.objective }).status, "INVALID");
  assert.equal(solve({ candidates: shop.candidates }).status, "INVALID");
  assert.equal(solve({ ...shop, constraints: [{ attr: "x", op: "~", value: 1 }] }).status, "INVALID");
});

test("a candidate is best only where it is also acceptable (a constraint on the objective's own attribute)", () => {
  // maximise margin, margin must be <= 40: m's range reaches 60 but it can only win at 40 or less.
  const r = solve({ candidates: [{ id: "m", attrs: { margin: { lo: 20, hi: 60 } } }, { id: "n", attrs: { margin: 45 } }, { id: "k", attrs: { margin: 40 } }],
    constraints: [{ attr: "margin", op: "<=", value: 40 }], objective: { attr: "margin", dir: "max" } });
  assert.equal(r.status, "PROVEN_OPTIMAL");
  assert.equal(r.winner.id, "k");
  assert.equal(r.proof.find((p) => p.id === "n").why, "VIOLATES");
});

test("check and span: unread is never satisfied and never violated", () => {
  assert.equal(check(span(null), { attr: "p", op: "<=", value: 5 }), "UNKNOWN");
  assert.equal(check(span(null, [1, 2, 9]), { attr: "p", op: "<=", value: 5 }), "UNKNOWN");
  assert.equal(check(span(null, [1, 2]), { attr: "p", op: "<=", value: 5 }), "SATISFIED");
  assert.equal(check(span({ lo: 6, hi: 9 }), { attr: "p", op: "<=", value: 5 }), "VIOLATED");
  assert.equal(check(span("red"), { attr: "c", op: "in", value: ["red", "blue"] }), "SATISFIED");
});

// Brute force: enumerate every completion; compare with what the solver claims.
function rng(seed) { let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32); }
function bestIn(cands, constraints, objective) {
  const ok = cands.filter((c) => constraints.every((k) => check(span(c.attrs[k.attr]), k) === "SATISFIED"));
  if (!ok.length) return new Set();
  const v = (c) => (objective.dir === "min" ? c.attrs[objective.attr] : -c.attrs[objective.attr]);
  const m = Math.min(...ok.map(v));
  return new Set(ok.filter((c) => v(c) === m).map((c) => c.id));
}
function completions(cands, domains) {
  const holes = [];
  cands.forEach((c, i) => { for (const [a, val] of Object.entries(c.attrs)) if (val === null) holes.push([i, a]); });
  const out = [];
  const walk = (j, cur) => {
    if (j === holes.length) { out.push(structuredClone(cur)); return; }
    const [i, a] = holes[j];
    for (const v of domains[a]) { cur[i].attrs[a] = v; walk(j + 1, cur); }
    cur[i].attrs[a] = null;
  };
  walk(0, structuredClone(cands));
  return out;
}

test("brute force, 400 random problems: a proven winner is best in every completion; the contenders are exactly the candidates best in some completion; a non-decisive fact never changes who is best", () => {
  const r = rng(20261222);
  const domains = { price: [1, 2, 3, 4, 5], rating: [1, 2, 3, 4, 5], stock: [0, 1, 2, 3] };
  let proven = 0, undecided = 0, none = 0;
  for (let t = 0; t < 400; t++) {
    const n = 2 + Math.floor(r() * 3);
    const cands = Array.from({ length: n }, (_, i) => ({ id: `c${i}`, attrs: Object.fromEntries(Object.keys(domains).map((a) => [a, r() < 0.3 ? null : domains[a][Math.floor(r() * domains[a].length)]])) }));
    const constraints = [{ attr: "rating", op: ">=", value: 1 + Math.floor(r() * 4) }, ...(r() < 0.5 ? [{ attr: "stock", op: ">=", value: 1 }] : []), ...(r() < 0.3 ? [{ attr: "price", op: "<=", value: 2 + Math.floor(r() * 3) }] : [])];
    const objective = { attr: "price", dir: r() < 0.7 ? "min" : "max" };
    const res = solve({ candidates: cands, constraints, objective, domains });
    const all = completions(cands, domains).map((c) => bestIn(c, constraints, objective));
    const ever = new Set(all.flatMap((s) => [...s]));
    if (res.status === "PROVEN_OPTIMAL") {
      proven++;
      assert.ok(all.every((s) => s.has(res.winner.id)), `t${t}: the proven winner lost in a completion`);
    } else if (res.status === "NO_FEASIBLE") {
      none++;
      assert.equal(ever.size, 0, `t${t}: said nothing fits, something did`);
    } else {
      undecided++;
      assert.deepEqual([...res.contenders].sort(), [...ever].sort(), `t${t}: the contenders are not exactly the candidates that can be best`);
      // Every missing fact that is not named decisive: all its values give the same sets of best candidates.
      const named = new Set(res.decisive.map((d) => `${d.id}|${d.attr}`));
      cands.forEach((c, i) => {
        for (const [a, val] of Object.entries(c.attrs)) {
          if (val !== null || named.has(`${c.id}|${a}`)) continue;
          const sig = domains[a].map((v) => { const cc = structuredClone(cands); cc[i].attrs[a] = v; return completions(cc, domains).map((x) => [...bestIn(x, constraints, objective)].sort().join(",")).sort().join("|"); });
          assert.ok(sig.every((x) => x === sig[0]), `t${t}: ${c.id}.${a} was not named decisive and changed the answer`);
        }
      });
    }
  }
  assert.ok(proven > 20 && undecided > 20 && none > 0, `${proven}/${undecided}/${none}`);
});

test("the same input always gives the same answer, and the input is never changed", () => {
  const before = JSON.stringify(shop);
  assert.deepEqual(solve(shop), solve(structuredClone(shop)));
  assert.equal(JSON.stringify(shop), before);
});
