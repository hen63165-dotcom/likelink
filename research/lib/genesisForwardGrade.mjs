// EXP-009 forward: grading the sealed eight-strategy commitments once their outcome day is in the memory (research
// only, pure). A commitment counts only when its stored body still hashes to the sha kept beside it AND, when an
// OpenTimestamps proof was kept, the proof's own committed digest is that sha (the calendar is the independent
// witness of the time; the public run log carries the same sha). Outcome: EXP-009's rule, on the outcome day's
// on-time reading: doubled and +1 order = HIT, a value below = MISS, no reading = UNREAD (never a hit or a miss).
// Decision, as EXP-009 registered it: read once on the first 20 counted mornings (genesis and radar each with >= 10
// graded picks), GENESIS leads only with more mornings won, a two-sided sign test p <= 0.05 and a higher pooled
// precision. Before 20 counted mornings the answer is PENDING_PROSPECTIVE_EVIDENCE.
import { verifyForwardEvidence, strategies } from "./genesisForwardEvidence.mjs";
import { signTest } from "./winnerStudy.js";
import { otsDigest, fromBase64 } from "../../src/lib/growth/radarSeal.js";

export const FWD = Object.freeze({ minRead: 10, mornings: 20, alpha: 0.05 });

export function verifyEntry(entry) {
  verifyForwardEvidence(entry?.sheet, entry?.sha);
  const ots = (entry.ots || []).map((b64) => { try { return otsDigest(fromBase64(b64)); } catch { return null; } });
  if (ots.some((d) => d !== null && d !== entry.sha)) throw new Error("timestamp proof commits to another digest");
  return { integrity: true, timestamped: ots.some((d) => d === entry.sha) };
}

export function gradeEntry(entry, byDay) {
  const v = verifyEntry(entry);
  const { date, outcomeDate, selections } = entry.sheet.body;
  const after = byDay[outcomeDate]?.o;
  if (!after) return { date, outcomeDate, status: "PENDING", ...v };
  const sides = {};
  for (const s of selections) {
    if (s.status === "ABSTAIN") { sides[s.strategy] = { status: "ABSTAIN" }; continue; }
    let hits = 0, misses = 0, unread = 0;
    for (const { id, orders } of s.picks) {
      const y = after[id];
      if (!Number.isFinite(y)) unread += 1;
      else if (y + 1e-9 >= orders * 2 && y >= orders + 1) hits += 1;
      else misses += 1;
    }
    sides[s.strategy] = { status: "GRADED", picks: s.picks.length, graded: hits + misses, hits, misses, unread };
  }
  return { date, outcomeDate, status: "GRADED", sides, ...v };
}

export function forwardVerdict(book, byDay) {
  const rows = Object.keys(book || {}).sort().map((d) => gradeEntry(book[d], byDay));
  const graded = rows.filter((r) => r.status === "GRADED");
  const counted = graded.filter((r) => r.sides.genesis?.graded >= FWD.minRead && r.sides.radar?.graded >= FWD.minRead);
  const decision = counted.slice(0, FWD.mornings);
  let won = 0, lost = 0, tied = 0, gh = 0, gg = 0, rh = 0, rg = 0;
  for (const r of decision) {
    const a = r.sides.genesis, b = r.sides.radar;
    gh += a.hits; gg += a.graded; rh += b.hits; rg += b.graded;
    const pa = a.hits / a.graded, pb = b.hits / b.graded;
    if (pa > pb) won += 1; else if (pa < pb) lost += 1; else tied += 1;
  }
  const p = signTest(won, lost);
  const ready = decision.length >= FWD.mornings;
  const verdict = !ready ? "PENDING_PROSPECTIVE_EVIDENCE" : won > lost && p <= FWD.alpha && gh / gg > rh / rg ? "LEADS" : "NOT_PROVEN";
  const totals = Object.fromEntries(strategies.map((s) => {
    const t = { mornings: 0, abstained: 0, picks: 0, graded: 0, hits: 0, unread: 0 };
    for (const r of graded) { const x = r.sides[s]; if (!x) continue; if (x.status === "ABSTAIN") { t.abstained += 1; continue; } t.mornings += 1; t.picks += x.picks; t.graded += x.graded; t.hits += x.hits; t.unread += x.unread; }
    return [s, t];
  }));
  return { sealed: rows.length, pending: rows.length - graded.length, graded: graded.length, counted: counted.length, needed: FWD.mornings, won, lost, tied, p, verdict, totals, timestamped: rows.filter((r) => r.timestamped).length };
}
