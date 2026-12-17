// 🧪 The pilot (17.12; the owner, over an outside review: "start bringing real users now, in parallel with the
// proof"). Pure. Twenty participants (creators and merchants) each get their own link, `?cid=pl_<code>`; the code
// stays on their device (src/lib/attribution.js PILOT_KEY), so every later visit, check, exit to the store, share or
// save carries it through the existing write policy — no new field, no new server door. The code names a link,
// never a person: who holds which code is kept by the owner, outside this repository.
//
// WRITTEN BEFORE THE FIRST PARTICIPANT (the measures and the bar, so the result cannot be chosen after it is seen):
//   active        : a code with at least one recorded visit
//   returned      : a code active on 2+ different Israel days (repeat use, the pilot's first question)
//   decisions     : product checks (magic_check) and exits to the store (outbound clicks) per code
//   purchases     : AliExpress reports the owner's orders, never which link or person led to them, so purchases and
//                   commission are shown only as the account's total over the pilot's days, NOT_PER_PARTICIPANT
//   pilot window  : 28 days from the first participant's first visit
//   bar (reported, never moved): returned >= 8 of 20 codes (40%) and >= 1 check per active code on average.
//                   Below it the pilot is said to have missed it, with its numbers.

export const PILOT = Object.freeze({ size: 20, days: 28, returnedBar: 8, checksPerActiveBar: 1, prefix: "pl_" });
const CODE = /^pl_[a-z0-9]{6,12}$/;
const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit" });
const dayOf = (ts) => (Number.isFinite(Number(ts)) ? fmt.format(Number(ts)) : null);
const isOutbound = (c) => !c?.type || c.type === "click" || c.type === "outbound_click";

/** A participant's link (pure). */
export const pilotLink = (code, { origin = "https://likelink.ai", path = "/" } = {}) =>
  CODE.test(code) ? `${origin}${path}${path.includes("?") ? "&" : "?"}cid=${code}&utm_source=pilot` : null;

/** Fresh codes from random bytes (pure given the bytes). */
export function pilotCodes(bytes, n = PILOT.size) {
  const abc = "abcdefghjkmnpqrstuvwxyz23456789";
  const out = new Set();
  for (let i = 0; out.size < n && i + 8 <= bytes.length; i += 8) out.add(`pl_${[...bytes.slice(i, i + 8)].map((b) => abc[b % abc.length]).join("")}`);
  return [...out];
}

/** The pilot's report (pure): per code and in all, from the stored events only. */
export function pilotReport({ funnel = [], clicks = [], engagement = [], earnings = null, codes = null, now = Date.now() } = {}) {
  const per = new Map();
  const get = (c) => { if (!per.has(c)) per.set(c, { code: c, days: new Set(), visits: 0, checks: 0, pages: 0, exits: 0, shares: 0, saves: 0, first: null }); return per.get(c); };
  const seen = (e) => { const c = String(e?.cid || ""); return CODE.test(c) && (!codes || codes.includes(c)) ? c : null; };
  for (const e of funnel) {
    const c = seen(e); if (!c) continue;
    const r = get(c); const d = dayOf(e.ts); if (d) r.days.add(d);
    r.first = r.first == null ? Number(e.ts) : Math.min(r.first, Number(e.ts));
    if (e.type === "landing") r.visits += 1; else if (e.type === "magic_check") r.checks += 1; else if (e.type === "page") r.pages += 1;
  }
  for (const e of clicks) { const c = seen(e); if (c && isOutbound(e)) { const r = get(c); r.exits += 1; const d = dayOf(e.ts); if (d) r.days.add(d); } }
  for (const e of engagement) { const c = seen(e); if (!c) continue; const r = get(c); if (e.type === "share") r.shares += 1; if (e.type === "save") r.saves += 1; }
  const rows = [...per.values()].map((r) => ({ ...r, days: r.days.size, returned: r.days.size >= 2 })).sort((a, b) => b.days - a.days || (a.code < b.code ? -1 : 1));
  const active = rows.filter((r) => r.visits || r.checks || r.exits);
  const start = active.length ? Math.min(...active.map((r) => r.first).filter(Number.isFinite)) : null;
  const total = (k) => rows.reduce((t, r) => t + r[k], 0);
  const returned = rows.filter((r) => r.returned).length;
  const checksPerActive = active.length ? total("checks") / active.length : null;
  const ended = start != null && now - start >= PILOT.days * 86_400_000;
  return {
    started: start == null ? null : dayOf(start), ended, invited: codes ? codes.length : null, active: active.length, returned,
    checks: total("checks"), exits: total("exits"), shares: total("shares"), saves: total("saves"), checksPerActive,
    purchases: { state: "NOT_PER_PARTICIPANT", accountTotal: earnings ? { paid: earnings.paid ?? null, confirmed: earnings.confirmed ?? null } : null },
    bar: start == null ? "NOT_STARTED" : !ended ? "RUNNING" : returned >= PILOT.returnedBar && (checksPerActive ?? 0) >= PILOT.checksPerActiveBar ? "MET" : "MISSED",
    rows,
  };
}
