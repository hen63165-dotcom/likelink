// EXP-018, "early and right": a forward test, written before any sheet it reads was sealed.
//
// Question: among the names the market does not know yet (market open, world quiet on the
// sheet's morning), does the hunter's lens council name more that grow than the simple
// ranking's own order restricted to the same early names (the "gated" side)?
// Both sides pass the same earliness check, so neither wins by construction.
//
// Data: the hunter's public early receipts (early-public.json), read only. Nothing of the
// hunter, of either radar or of the sealed race changes. Only sheets sealed on or after
// FROM count; the first MORNINGS such sheets with a 3-day grade for both sides are read
// once, then the test is closed. Sheets sealed before FROM are a look back, never counted.
//
// Unit: a pick that was early on its sheet and has an on-time store grade (HIT or MISS).
// Line: the hunter's own 3-day line (+10%), as sealed; a 7-day reading is printed beside it.
//
// PROVEN only when ALL hold at 3 days:
//   1. the council's early hits beat the gated side's on more mornings than they lose,
//      two-sided sign test p <= ALPHA;
//   2. over all picks, the council's hit share is higher, one-sided Fisher exact p <= ALPHA;
//   3. each side has at least MIN_PICKS graded early picks.
// Anything else is NOT_PROVEN; fewer than MORNINGS graded mornings is WAITING.
// A loss is written as a loss. The simple ranking's all-pick hit share is printed beside,
// and is expected to be higher: this test is about early names only, and says so.
import { signTest } from "./winnerStudy.js";
import { fisherGreater } from "./genesisNext.mjs";

export const ER = { FROM: "2026-12-23", MORNINGS: 20, ALPHA: 0.05, MIN_PICKS: 40, A: "council", B: "gated" };

export function sideOf(sheet, side, h) {
  let n = 0, hits = 0;
  for (const r of sheet.rows || []) {
    if (r.side !== side || r.early !== true) continue;
    const g = r.store?.[h]?.grade;
    if (g === "HIT") { n++; hits++; } else if (g === "MISS") n++;
  }
  return { n, hits };
}

export function earlyRight(doc, { from = ER.FROM, h = 3 } = {}) {
  const mornings = [];
  for (const s of [...(doc.sheets || [])].sort((x, y) => x.d < y.d ? -1 : 1)) {
    if (s.d < from || !s.opened || mornings.length >= ER.MORNINGS) continue;
    const a = sideOf(s, ER.A, h), b = sideOf(s, ER.B, h);
    if (a.n + b.n === 0) continue;
    mornings.push({ d: s.d, a, b });
  }
  const sum = k => mornings.reduce((t, m) => ({ n: t.n + m[k].n, hits: t.hits + m[k].hits }), { n: 0, hits: 0 });
  const A = sum("a"), B = sum("b");
  const won = mornings.filter(m => m.a.hits > m.b.hits).length, lost = mornings.filter(m => m.a.hits < m.b.hits).length;
  const pSign = signTest(won, lost) ?? 1, pFisher = fisherGreater(A.hits, A.n, B.hits, B.n) ?? 1;
  const share = x => x.n ? x.hits / x.n : null;
  let verdict = "WAITING";
  if (mornings.length >= ER.MORNINGS)
    verdict = won > lost && pSign <= ER.ALPHA && share(A) > share(B) && pFisher <= ER.ALPHA && A.n >= ER.MIN_PICKS && B.n >= ER.MIN_PICKS ? "PROVEN" : "NOT_PROVEN";
  return { h, from, mornings: mornings.length, A, B, won, lost, tied: mornings.length - won - lost, pSign, pFisher, verdict };
}

export function earlyRightLines(r) {
  const f = x => x.n ? `${x.hits}/${x.n} ${(100 * x.hits / x.n).toFixed(1)}%` : "0/0";
  return [`early and right, ${r.h} days, sheets from ${r.from}: ${r.mornings}/${ER.MORNINGS} mornings`,
    `  ${ER.A} ${f(r.A)} | ${ER.B} ${f(r.B)} | mornings ${r.won}-${r.lost}-${r.tied} sign p ${r.pSign.toFixed(4)} | Fisher p ${r.pFisher.toFixed(4)} | ${r.verdict}`];
}
