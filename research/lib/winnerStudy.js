// 🔬 The winner study (17.12; the owner: "why only 8,207 of 10,498 were read on the target day… study every
// listing that doubled, above all the ones nobody picked… what could be known at the time"). Pure: no node
// module, no network. Research only: it reads the product memory's daily readings, changes nothing and
// promotes nothing. Two experiments, registered before their first run on real data:
//
// THE PROTOCOL (research/experiments/EXP-004.json and EXP-005.json pin the hash of this block):
//   Morning d       : a memory day whose day + h (h = 7) the memory also holds.
//   Population      : every listing the memory read on d with at least `minOrders` (10) orders in 30 days.
//   Winner          : orders on d + h >= base × 2 and >= base + 1 (the race's 7-day line, RACE.line[7] = 100%).
//   Observation     : ON_TIME (read exactly on d + h) · LATE (first reading 1..3 days after) · MISSING. A missing
//                     listing is split by what the memory shows, never guessed: GONE (never read again after d),
//                     STALE_BEFORE (read again between d+1 and d+h−1 only), LATER (first read again after d+h+3).
//                     A missing or late reading is never a zero, a loss or a win.
//   Features at d   : only readings on or before d. base band; pace7 = orders(d) / orders(d−7) when the memory
//                     read it 7 days earlier (else NO_HISTORY); age = days since the memory first read it (a
//                     floor: the memory starts on its first day, so it is censored there); price band; price change
//                     d−7 → d.
//   EXP-004 (descriptive): the read rate per band and its survivorship check (the last reading of a missing
//                     listing against its base, beside the on-time listings' own change); the winner share per
//                     feature bin with Wilson's interval against the population's base rate; where each winner
//                     stood in the simple ranking at d (its percentile, top 20 or not, or no pace at all).
//   EXP-005 (one new hypothesis, H-AGE14): the 30-day count of a listing the radar met recently carries fewer
//                     old orders that are about to leave the window, so its pace is less diluted. Rule: the simple
//                     ranking (pace7 descending, then orders) restricted to listings the memory first read at most
//                     14 days before d, top 20 a morning, against the simple ranking over the whole population, top
//                     20, and a hash-ordered random 20 — the same population, the same morning, the same count.
//                     Only mornings whose d is at least 14 days after the memory's first day count (the age is
//                     censored before). Graded on-time picks only. Mornings in date order are split in halves: the
//                     earlier half is development and is reported only; the decision reads the later half alone:
//                     H-AGE14 leads only with more mornings won than lost against the simple ranking, two-sided sign
//                     test p <= 0.05, and a higher pooled precision. Sealed mornings after this registration are the
//                     untouched future test and are read apart by the same rule.

export const WS = Object.freeze({ version: "winner-study-1", h: 7, line: 100, minOrders: 10, slack: 3, top: 20, ageMax: 14, minDev: 4 });
const DAY = 86_400_000;
const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY);

export function wilson(k, n, z = 1.96) {
  if (!n) return null;
  const p = k / n, d = 1 + (z * z) / n, c = p + (z * z) / (2 * n), m = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [Math.max(0, (c - m) / d), Math.min(1, (c + m) / d)];
}
/** Two-sided sign test (exact binomial, ties dropped). */
export function signTest(won, lost) {
  const n = won + lost;
  if (!n) return null;
  const k = Math.min(won, lost);
  let c = 1, s = 0;
  for (let i = 0; i <= k; i++) { s += c; c = (c * (n - i)) / (i + 1); }
  return Math.min(1, (2 * s) / 2 ** n);
}
const isWin = (base, y, line) => y + 1e-9 >= base * (1 + line / 100) && y >= base + 1;
const fnv = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h; };

export const bandOf = (o) => (o < 30 ? "10-29" : o < 100 ? "30-99" : o < 300 ? "100-299" : o < 1000 ? "300-999" : "1000+");
export const paceBand = (p) => (p == null ? "NO_HISTORY" : p < 0.95 ? "falling" : p < 1.1 ? "flat" : p < 1.5 ? "+10..50%" : p < 2 ? "+50..100%" : "x2+");
export const ageBand = (a, censored) => (censored ? "censored" : a <= 7 ? "0-7" : a <= 14 ? "8-14" : a <= 30 ? "15-30" : "31+");
export const priceBand = (p) => (p == null ? "NO_PRICE" : p < 20 ? "<20" : p < 50 ? "20-49" : p < 100 ? "50-99" : "100+");
export const priceMove = (a, b) => (a == null || b == null ? "NO_PRICE" : b < a * 0.95 ? "cut" : b > a * 1.05 ? "raised" : "same");

/** First memory day per listing (pure). */
export function firstSeen(byDay) {
  const out = new Map();
  for (const d of Object.keys(byDay).sort()) for (const id of Object.keys(byDay[d]?.o || {})) if (!out.has(id)) out.set(id, d);
  return out;
}

/** One morning (pure): population, observation classes, winners, features and the three top-20 lists. */
export function morning(byDay, d, { first = firstSeen(byDay), memStart = Object.keys(byDay).sort()[0], ws = WS } = {}) {
  const T = addDays(d, ws.h);
  const base = byDay[d]?.o, tgt = byDay[T]?.o;
  if (!base || !tgt) return null;
  const before = byDay[addDays(d, -7)] || {};
  const after = Object.keys(byDay).filter((x) => x > d).sort();
  const lastSeen = (id, upto) => { let v = null; for (const x of after) { if (x > upto) break; if (Number.isFinite(byDay[x].o?.[id])) v = byDay[x].o[id]; } return v; };
  const seenAfter = (id, from) => after.some((x) => x >= from && Number.isFinite(byDay[x].o?.[id]));
  const ageOk = daysBetween(memStart, d) >= ws.ageMax;
  const rows = [];
  for (const [id, b] of Object.entries(base)) {
    if (!Number.isFinite(b) || b < ws.minOrders) continue;
    const prev = before.o?.[id];
    const pace = Number.isFinite(prev) && prev > 0 ? b / prev : null;
    const age = daysBetween(first.get(id) || d, d);
    const p0 = before.p?.[id] ?? null, p1 = byDay[d].p?.[id] ?? null;
    let obs, y = null;
    if (Number.isFinite(tgt[id])) { obs = "ON_TIME"; y = tgt[id]; }
    else {
      const late = [1, 2, 3].map((i) => byDay[addDays(T, i)]?.o?.[id]).find((v) => Number.isFinite(v));
      if (late !== undefined) obs = "LATE";
      else if (!seenAfter(id, addDays(d, 1))) obs = "GONE";
      else if (seenAfter(id, addDays(T, ws.slack + 1))) obs = "LATER";
      else obs = "STALE_BEFORE";
    }
    rows.push({ id, base: b, pace, age, censored: first.get(id) === memStart, price: p1, move: priceMove(p0, p1), obs, y, win: obs === "ON_TIME" ? isWin(b, y, ws.line) : null, last: obs === "STALE_BEFORE" ? lastSeen(id, addDays(T, -1)) : null });
  }
  const byPace = rows.filter((r) => r.pace != null).sort((a, b) => b.pace - a.pace || b.base - a.base || (a.id < b.id ? -1 : 1));
  const rankOf = new Map(byPace.map((r, i) => [r.id, i]));
  const young = byPace.filter((r) => ageOk && !r.censored && r.age <= ws.ageMax);
  const random = [...rows].sort((a, b) => fnv(`${d}|${a.id}`) - fnv(`${d}|${b.id}`));
  const lists = { rank: byPace.slice(0, ws.top), age14: ageOk ? young.slice(0, ws.top) : null, random: random.slice(0, ws.top) };
  return { d, T, rows, rankOf, paced: byPace.length, ageOk, lists };
}

const grade = (list) => { if (!list) return null; const g = list.filter((r) => r.obs === "ON_TIME"); return { picks: list.length, graded: g.length, hits: g.filter((r) => r.win).length }; };

/** The whole study over every morning the memory allows (pure). */
export function winnerStudy(byDay, { ws = WS, registeredOn = null } = {}) {
  const days = Object.keys(byDay).sort();
  const first = firstSeen(byDay), memStart = days[0];
  const mornings = days.map((d) => morning(byDay, d, { first, memStart, ws })).filter(Boolean);
  const obs = {}, bands = {}, feat = { base: {}, pace: {}, age: {}, price: {}, move: {} };
  let pop = 0, onTime = 0, wins = 0;
  const drift = { onTime: [], stale: [] };
  const winners = [];
  const add = (tab, k, w) => { const t = (tab[k] ||= { n: 0, wins: 0 }); t.n += 1; if (w) t.wins += 1; };
  for (const m of mornings) {
    for (const r of m.rows) {
      pop += 1;
      obs[r.obs] = (obs[r.obs] || 0) + 1;
      const b = (bands[bandOf(r.base)] ||= { n: 0, onTime: 0 }); b.n += 1; if (r.obs === "ON_TIME") b.onTime += 1;
      if (r.obs === "STALE_BEFORE" && r.last != null) drift.stale.push(r.last / r.base);
      if (r.obs !== "ON_TIME") continue;
      onTime += 1; if (r.win) wins += 1;
      drift.onTime.push(r.y / r.base);
      add(feat.base, bandOf(r.base), r.win); add(feat.pace, paceBand(r.pace), r.win); add(feat.age, ageBand(r.age, r.censored), r.win);
      add(feat.price, priceBand(r.price), r.win); add(feat.move, r.move, r.win);
      if (r.win) { const k = m.rankOf.get(r.id); winners.push({ d: m.d, base: r.base, pace: r.pace, inPool: k != null, top20: k != null && k < ws.top, pct: k != null ? k / m.paced : null }); }
    }
  }
  const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
  const tables = Object.fromEntries(Object.entries(feat).map(([k, t]) => [k, Object.fromEntries(Object.entries(t).map(([bin, v]) => [bin, { ...v, share: v.wins / v.n, ci: wilson(v.wins, v.n) }]))]));
  // EXP-005: H-AGE14 against the simple ranking and random, by morning.
  const eligible = mornings.filter((m) => m.lists.age14);
  const per = eligible.map((m) => ({ d: m.d, rank: grade(m.lists.rank), age14: grade(m.lists.age14), random: grade(m.lists.random) }));
  const half = (list) => {
    const sum = (side) => list.reduce((a, x) => ({ graded: a.graded + x[side].graded, hits: a.hits + x[side].hits }), { graded: 0, hits: 0 });
    let won = 0, lost = 0, tied = 0;
    for (const x of list) { const a = x.age14.graded ? x.age14.hits / x.age14.graded : 0, r = x.rank.graded ? x.rank.hits / x.rank.graded : 0; if (a > r) won += 1; else if (a < r) lost += 1; else tied += 1; }
    const s = { rank: sum("rank"), age14: sum("age14"), random: sum("random") };
    const prec = (v) => (v.graded ? v.hits / v.graded : null);
    const p = signTest(won, lost);
    return { mornings: list.length, won, lost, tied, p, rank: { ...s.rank, precision: prec(s.rank) }, age14: { ...s.age14, precision: prec(s.age14) }, random: { ...s.random, precision: prec(s.random) },
      verdict: list.length < 1 ? "NO_MORNINGS" : p != null && p <= 0.05 && won > lost && prec(s.age14) > prec(s.rank) ? "LEADS" : won < lost && p != null && p <= 0.05 ? "BEHIND" : "NOT_PROVEN" };
  };
  const past = registeredOn ? per.filter((x) => addDays(x.d, ws.h) < registeredOn) : per;
  const future = registeredOn ? per.filter((x) => addDays(x.d, ws.h) >= registeredOn) : [];
  const cut = Math.floor(past.length / 2);
  return {
    version: ws.version, mornings: mornings.length, firstDay: memStart, lastDay: days[days.length - 1],
    population: pop, onTime, winners: wins, baseRate: onTime ? wins / onTime : null, baseCi: wilson(wins, onTime), obs, bands,
    survivorship: { onTimeMedianRatio: median(drift.onTime), staleMedianRatio: median(drift.stale), staleN: drift.stale.length },
    tables, winnersSeen: { n: winners.length, noPace: winners.filter((w) => !w.inPool).length, top20: winners.filter((w) => w.top20).length, medianPct: median(winners.filter((w) => w.pct != null).map((w) => w.pct)) },
    exp005: { eligible: per.length, development: half(past.slice(0, cut)), decision: half(past.slice(cut)), future: half(future), developmentDays: past.slice(0, cut).map((x) => x.d), decisionDays: past.slice(cut).map((x) => x.d) },
  };
}

const pct = (x, digits = 1) => (x == null ? "n/a" : `${(x * 100).toFixed(digits)}%`);
const ci = (c) => (c ? `[${pct(c[0])}–${pct(c[1])}]` : "");

/** The log lines (pure): counts and shares only, never an item number. */
export function studyLines(r) {
  const L = [];
  L.push(`winner study (${r.version}): ${r.mornings} mornings ${r.firstDay}…${r.lastDay} · population ${r.population} · read on the target day ${r.onTime} · winners ${r.winners} · base rate ${pct(r.baseRate, 2)} ${ci(r.baseCi)}`);
  L.push(`not read on the target day: ${Object.entries(r.obs).filter(([k]) => k !== "ON_TIME").map(([k, v]) => `${k} ${v}`).join(" · ")}`);
  L.push(`read rate by base orders: ${Object.entries(r.bands).map(([k, v]) => `${k} ${v.onTime}/${v.n} (${pct(v.onTime / v.n)})`).join(" · ")}`);
  L.push(`survivorship check: on-time median change ×${r.survivorship.onTimeMedianRatio?.toFixed(3)} · read-in-between-then-missing median change ×${r.survivorship.staleMedianRatio?.toFixed(3) ?? "n/a"} (n ${r.survivorship.staleN})`);
  for (const [k, t] of Object.entries(r.tables)) L.push(`winner share by ${k}: ${Object.entries(t).sort().map(([b, v]) => `${b} ${v.wins}/${v.n} ${pct(v.share, 2)} ${ci(v.ci)}`).join(" · ")}`);
  const w = r.winnersSeen;
  L.push(`where the winners stood at d: ${w.n} winners · no 7-day pace (outside any pace ranking) ${w.noPace} · in the simple ranking's top 20 ${w.top20} · median percentile in the ranking ${w.medianPct == null ? "n/a" : pct(w.medianPct)}`);
  const e = r.exp005;
  const side = (h) => `rank ${h.rank.hits}/${h.rank.graded} ${pct(h.rank.precision)} · age14 ${h.age14.hits}/${h.age14.graded} ${pct(h.age14.precision)} · random ${h.random.hits}/${h.random.graded} ${pct(h.random.precision)} · mornings won ${h.won} lost ${h.lost} tied ${h.tied} · sign p ${h.p == null ? "n/a" : h.p.toFixed(3)} · ${h.verdict}`;
  L.push(`EXP-005 H-AGE14: eligible mornings ${e.eligible}`);
  L.push(`  development (reported only, ${e.developmentDays[0] || "-"}…${e.developmentDays.at(-1) || "-"}): ${side(e.development)}`);
  L.push(`  decision (${e.decisionDays[0] || "-"}…${e.decisionDays.at(-1) || "-"}): ${side(e.decision)}`);
  L.push(`  untouched future (after registration): ${e.future.mornings ? side(e.future) : "no morning due yet"}`);
  return L;
}
