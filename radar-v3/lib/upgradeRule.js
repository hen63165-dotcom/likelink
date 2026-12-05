// 📜 The upgrade rule, written before the results (the owner, 5.12: "if there is something that makes the radar
// even safer and stronger, upgrade it now"). The freeze keeps every rule of the radars as it is until 29.12, so the
// one upgrade that is safe now is to decide, before any result is known, HOW the radar's picking rule will be
// chosen once the freeze ends. Then nobody, the radar's makers included, can choose the winner after seeing the
// results: the rule below reads the sealed records on 29.12 and names the pick by itself.
//
// What it reads (nothing else, nothing it writes):
//   • the existing radar's sealed daily duel (the public board's `versus.horizons`: every contender's hits and its
//     mornings won / lost / tied against the simple ranking, with the two-sided sign test), at 3 and 7 days;
//   • the hunter's early race (radar-v3/lib/race.js raceTables): whether the radar's way, the ranking gated early or
//     the lens council (every giant's lens, weighted by the record) leads by its own rule, written before its first
//     sheet, at 7 and 14 days.
// What it decides:
//   • the radar's daily pick after the freeze: a contender is PROVEN only when, at BOTH 3 and 7 days, it beat the
//     simple ranking on more mornings than it lost with p ≤ 0.05 AND its hit share is higher. Of the proven, the
//     most net mornings won; an exact tie goes to the simpler rule. When none is proven, the pick is the simple
//     ranking itself, named as such: a rule that did not beat it is never kept as "the radar's pick".
//   • the early pick ("before everyone") after the freeze: the race's side that leads by its own written rule at
//     BOTH 7 and 14 days; when none does, nothing is named early and the race keeps measuring.
// What it never does: change the definition of a hit, a date, a line or a threshold; touch Radar V2 (it has its own
// rule in docs/radar-v2/FREEZE.md and its own governed evolution); apply anything by itself. Its answer is the
// proposal the owner approves or not after 29.12.
// Its bytes are pinned until the reading day (tests/upgradeRule.test.mjs). Pure: no network, no file.

export const UPGRADE_RULE = Object.freeze({
  v: 1,
  writtenOn: "2026-12-05",
  readOn: "2026-12-29",
  horizons: Object.freeze([3, 7]), // the existing radar's duel: both must be proven
  raceHorizons: Object.freeze([7, 14]), // the early race's ruled lines: both must lead
  p: 0.05,
  // Every contender the sealed duel names beside the simple ranking (random is a yardstick, never a candidate).
  contenders: Object.freeze(["noise", "pick", "leader", "lps", "learn", "radar"]),
  // Only for an exact tie: the simpler rule first.
  simpler: Object.freeze(["noise", "pick", "leader", "lps", "learn", "radar"]),
  earlySides: Object.freeze(["radar", "gated", "council"]), // a tie goes to the side written first
});

const num = (x) => (Number.isFinite(Number(x)) && x !== null && x !== "" ? Number(x) : null);

/** Whether a contender is proven against the simple ranking on one horizon's row of the duel. */
export function provenAt(row, id, { rule = UPGRADE_RULE } = {}) {
  const duel = row?.[`${id}Duel`];
  const mine = num(row?.[id]?.rate);
  const rank = num(row?.rank?.rate);
  const p = num(duel?.p);
  if (!duel || mine === null || rank === null || p === null) return false;
  return Number(duel.wins) > Number(duel.losses) && p <= rule.p && mine > rank;
}

/** The decision the rule makes from the records it is given. */
export function upgradeDecision({ versus = null, race = null } = {}, { rule = UPGRADE_RULE } = {}) {
  const rows = new Map((Array.isArray(versus?.horizons) ? versus.horizons : []).map((r) => [Number(r?.h), r]));
  const measured = rule.horizons.every((h) => rows.has(h));
  const net = (id) => rule.horizons.reduce((s, h) => { const d = rows.get(h)?.[`${id}Duel`]; return s + (d ? Number(d.wins) - Number(d.losses) : 0); }, 0);
  const proven = rule.contenders.filter((id) => rule.horizons.every((h) => provenAt(rows.get(h), id, { rule })));
  const order = [...proven].sort((a, b) => net(b) - net(a) || rule.simpler.indexOf(a) - rule.simpler.indexOf(b));
  const pick = order[0] || "rank";
  const leadsAt = (side, h) => (side === "radar" ? race?.[h]?.leads === true : race?.[h]?.[side]?.leads === true);
  const earlyNet = (side) => rule.raceHorizons.reduce((s, h) => { const t = side === "radar" ? race?.[h]?.early : race?.[h]?.[side]; return s + (t ? Number(t.wins) - Number(t.losses) : 0); }, 0);
  const early = rule.earlySides.filter((s) => rule.raceHorizons.every((h) => leadsAt(s, h)))
    .sort((a, b) => earlyNet(b) - earlyNet(a) || rule.earlySides.indexOf(a) - rule.earlySides.indexOf(b))[0] || null;
  return {
    v: rule.v,
    measured,
    pick,
    pickIsRanking: pick === "rank",
    proven,
    net: Object.fromEntries(rule.contenders.map((id) => [id, net(id)])),
    early,
    raceRead: Boolean(race),
  };
}

/** The decision in plain Hebrew lines (for the owner; counts and rule names only). */
export function decisionLines(d) {
  const he = { rank: "הדירוג הפשוט", noise: "הצמיחה שגדולה מהתנודות", pick: "הבחירה של הראדאר", leader: "הכלל המוביל", lps: "המודל הלומד המהיר", learn: "המודל הלומד", radar: "סדר הגבול התחתון", gated: "הדירוג המהיר, רק מה שעוד לא ידוע", council: "מועצת העדשות" };
  const out = [];
  if (!d.measured) out.push("עוד אין מספיק בקרים שנבדקו בשני הטווחים.");
  out.push(d.pickIsRanking ? "הבחירה היומית אחרי ההקפאה: הדירוג הפשוט עצמו, כי אף כלל עוד לא הוכיח שהוא עוקף אותו." : `הבחירה היומית אחרי ההקפאה: ${he[d.pick] || d.pick}.`);
  out.push(d.early ? `הבחירה המוקדמת אחרי ההקפאה: ${he[d.early] || d.early}.` : d.raceRead ? "הבחירה המוקדמת: אף מסלול עוד לא הוביל לפי הכלל שלו, המדידה ממשיכה." : "הבחירה המוקדמת: מירוץ הצייד לא נקרא כאן.");
  return out;
}
