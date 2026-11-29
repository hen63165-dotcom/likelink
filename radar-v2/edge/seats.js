// 🪑 Capacity-constrained alpha (the owner, 29.11: "Anti-Saturation Hedge-Fund Moat"). Three guards for the paid lists:
//   seats     the Business plan has a seat cap (default 50, set by her in /admin, v2_config `business_seats`); a checkout
//             past it is refused with a fixed code, and the plans' page shows the seats left (counts only);
//   crowding  every open pick a paying account opens is counted once per account (v2_pick_views); once a pick was opened
//             by the cap's number of accounts (v2_config `crowding`), an account that has not opened it yet sees it as
//             "locked to protect existing subscribers" — the accounts that already hold it keep it;
//   canary    every Pro/Business list and CSV is watermarked per account without changing any value: the rows' order
//             and each basket's item order follow an HMAC of (account, day), and each CSV row carries a short reference
//             (HMAC of account and pick). The leak finder in /admin reads a leaked list back to the account it came from.
// The cap numbers are hers (config), never in a public answer; the public side sees only "seats left" and "capped".
import { db, config, setConfig, watermarkMac } from "./io.js";

export const SEATS = Object.freeze({ defaultCap: 50, maxCap: 5000, crowdDefault: 25, refLen: 8, pendingMs: 30 * 60_000 });

const hex = (u8) => [...u8].map((b) => b.toString(16).padStart(2, "0")).join("");

/** The Business seat cap in force (her number, else the default). */
export function capOf(v) {
  const n = Number(v?.cap);
  return Number.isInteger(n) && n >= 1 && n <= SEATS.maxCap ? n : SEATS.defaultCap;
}
/** The crowding cap in force: how many accounts may open one pick before it is held for those who have it. */
export function crowdOf(v) {
  const n = Number(v?.cap);
  return Number.isInteger(n) && n >= 1 && n <= SEATS.maxCap ? n : SEATS.crowdDefault;
}
/** Seats taken and left (an active Business subscription, or one opened in the last half hour and still pending). */
export const seatsView = (cap, taken) => ({ cap, taken, left: Math.max(0, cap - taken) });

/** A deterministic, per-account order of a list: each key's HMAC(account, day, key), ascending. Values never change. */
export async function permute(list, keyOf, mac, account, day) {
  const tagged = await Promise.all(list.map(async (x) => [hex(await mac(`wm|order|${account}|${day}|${keyOf(x)}`)), x]));
  return tagged.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).map(([, x]) => x);
}
/** A CSV row's reference: the first refLen hex of HMAC(account, pick). */
export const refOf = async (mac, account, pickId) => `r${hex(await mac(`wm|ref|${account}|${pickId}`)).slice(0, SEATS.refLen)}`;

/** Item numbers and row references in a pasted leaked list, in their order. Pure. */
export function readLeak(text) {
  const t = String(text || "").slice(0, 400_000);
  const ids = [...t.matchAll(/(?<![0-9])(\d{12,19})(?![0-9])/g)].map((m) => m[1]);
  const refs = [...new Set([...t.matchAll(/\br([0-9a-f]{8})\b/g)].map((m) => `r${m[1]}`))];
  return { ids, refs };
}

/** How much of sequence `a` appears in `b`, in order (longest common subsequence / a's length). Pure. */
export function orderLikeness(a = [], b = []) {
  if (!a.length || !b.length) return 0;
  const pos = new Map(b.map((x, i) => [x, i]));
  const seq = a.map((x) => pos.get(x)).filter((i) => i !== undefined);
  // The longest increasing subsequence of positions = the longest common subsequence (b's items are unique).
  const tails = [];
  for (const v of seq) { let lo = 0; let hi = tails.length; while (lo < hi) { const m = (lo + hi) >> 1; if (tails[m] < v) lo = m + 1; else hi = m; } tails[lo] = v; }
  return Math.round((tails.length / a.length) * 1000) / 1000;
}

/**
 * The leak finder. `candidates`: [{ account, tier, order: [item ids in that account's order], refs: Set }]. A reference
 * found in the leak names its account exactly; otherwise the order decides (only items present in both count).
 * Returns the accounts, the most likely first: { account, tier, refs, likeness, items }.
 */
export function findLeak(leak, candidates = []) {
  const rows = [];
  for (const c of candidates) {
    const refs = leak.refs.filter((r) => c.refs.has(r)).length;
    const shared = leak.ids.filter((x) => c.order.includes(x));
    if (!refs && shared.length < 3) continue;
    rows.push({ account: c.account, tier: c.tier, refs, items: shared.length, likeness: orderLikeness(shared, c.order) });
  }
  return rows.sort((a, b) => b.refs - a.refs || b.likeness - a.likeness || b.items - a.items).slice(0, 10);
}

/* ------------------------------------------------------------------------------------------------ I/O */

export async function businessSeats(billing) {
  const cap = capOf(await config("business_seats"));
  const since = new Date(Date.now() - SEATS.pendingMs).toISOString();
  const rows = (await db(`v2_subscriptions?env=eq.${billing.env}&tier=eq.business&or=(status.eq.ACTIVE,and(status.eq.PENDING,created_at.gt.${encodeURIComponent(since)}))&select=id&limit=${SEATS.maxCap + 1}`)) || [];
  return seatsView(cap, rows.length);
}
export const setSeatCap = (cap) => setConfig("business_seats", { cap: capOf({ cap }) });
export const setCrowdCap = (cap) => setConfig("crowding", { cap: crowdOf({ cap }) });

/** Records that this account opened these picks (once each) and returns the ids held for others: opened by the cap's
 *  number of accounts, none of them this one. */
export async function crowdingFor(account, ids = []) {
  if (!ids.length) return new Set();
  const cap = crowdOf(await config("crowding"));
  const mine = new Set(((await db(`v2_pick_views?account_id=eq.${account}&select=prediction_id&limit=5000`)) || []).map((r) => r.prediction_id));
  const list = ids.slice(0, 2000);
  const counts = new Map();
  for (let i = 0; i < list.length; i += 200) {
    const chunk = list.slice(i, i + 200).map((x) => `"${String(x).replace(/"/g, "")}"`).join(",");
    for (const r of (await db(`v2_pick_views?prediction_id=in.(${encodeURIComponent(chunk)})&select=prediction_id&limit=100000`)) || []) counts.set(r.prediction_id, (counts.get(r.prediction_id) || 0) + 1);
  }
  const held = new Set(list.filter((id) => !mine.has(id) && (counts.get(id) || 0) >= cap));
  const fresh = list.filter((id) => !mine.has(id) && !held.has(id)).map((id) => ({ account_id: account, prediction_id: id }));
  for (let i = 0; i < fresh.length; i += 500) await db("v2_pick_views?on_conflict=account_id,prediction_id", { method: "POST", body: JSON.stringify(fresh.slice(i, i + 500)), headers: { prefer: "resolution=ignore-duplicates,return=minimal" } });
  return held;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const addDay = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** The command room's door: the seats and the crowding cap, the leak finder and the block (owner only, behind owner.js). */
export async function seatsRoom(req, path, { ok, renew, fail, bodyJson, billingNow }) {
  if (path === "/api/v2/admin/seats" && req.method === "GET") {
    const billing = await billingNow();
    return ok({ ...(await businessSeats(billing)), crowding: crowdOf(await config("crowding")), env: billing.env });
  }
  if (path === "/api/v2/admin/seats" && req.method === "POST") {
    const b = await bodyJson(req, 256);
    if (b?.cap !== undefined) { if (!Number.isInteger(b.cap) || b.cap < 1 || b.cap > SEATS.maxCap) return fail("admin", "bad_request", 400, renew); await setSeatCap(b.cap); }
    if (b?.crowding !== undefined) { if (!Number.isInteger(b.crowding) || b.crowding < 1 || b.crowding > SEATS.maxCap) return fail("admin", "bad_request", 400, renew); await setCrowdCap(b.crowding); }
    await db("v2_security_audits", { method: "POST", body: JSON.stringify({ check_name: "seats", ok: true, detail: { cap: b?.cap ?? null, crowding: b?.crowding ?? null }, action: "seats_set" }), headers: { prefer: "return=minimal" } });
    return ok({ ok: true });
  }
  if (path === "/api/v2/admin/leak" && req.method === "POST") {
    const b = await bodyJson(req, 420_000);
    const leak = readLeak(b?.text);
    if (!leak.ids.length && !leak.refs.length) return ok({ ids: 0, refs: 0, matches: [] });
    const day = DAY.test(String(b?.day || "")) ? b.day : new Date().toISOString().slice(0, 10);
    const days = Array.from({ length: 7 }, (_, k) => addDay(day, -k));
    const preds = (await db(`v2_predictions?due=gte.${addDay(day, -6)}&d=lte.${day}&select=id,claim&limit=20000`)) || [];
    const pickOf = new Map();
    for (const p of preds) for (const id of p.claim?.basket || []) if (leak.ids.includes(String(id)) && !pickOf.has(String(id))) pickOf.set(String(id), p.id);
    const subs = (await db("v2_subscriptions?status=eq.ACTIVE&tier=in.(pro,business)&select=account_id,tier&limit=5000")) || [];
    const accounts = [...new Map(subs.filter((x) => x.account_id).map((x) => [x.account_id, x.tier])).entries()];
    const items = leak.ids.filter((id) => pickOf.has(id));
    const candidates = [];
    for (const [account, tier] of accounts) {
      const refs = new Set(await Promise.all([...new Set(pickOf.values())].map((pid) => refOf(watermarkMac, account, pid))));
      for (const d of days) {
        // The order this account saw on day d: rows by their tag, each basket by its own tag (permute's rule).
        const tagRow = new Map(await Promise.all([...new Set(items.map((i) => pickOf.get(i)))].map(async (pid) => [pid, [...(await watermarkMac(`wm|order|${account}|${d}|${pid}`))].map((x) => x.toString(16).padStart(2, "0")).join("")])));
        const tagItem = new Map(await Promise.all(items.map(async (i) => [i, [...(await watermarkMac(`wm|order|${account}|${d}|${pickOf.get(i)}|${i}`))].map((x) => x.toString(16).padStart(2, "0")).join("")])));
        const order = [...items].sort((x, y) => { const a = tagRow.get(pickOf.get(x)); const c = tagRow.get(pickOf.get(y)); return a < c ? -1 : a > c ? 1 : (tagItem.get(x) < tagItem.get(y) ? -1 : 1); });
        candidates.push({ account, tier, day: d, order, refs });
      }
    }
    const best = findLeak({ ids: leak.ids.filter((id) => pickOf.has(id)), refs: leak.refs }, candidates)
      .map((m) => ({ ...m, day: candidates.find((c) => c.account === m.account && c.order.length && orderLikeness(leak.ids.filter((id) => pickOf.has(id)), c.order) === m.likeness)?.day || null, account: m.account }));
    return ok({ ids: leak.ids.length, matched: items.length, refs: leak.refs.length, accounts: accounts.length, matches: best });
  }
  if (path === "/api/v2/admin/block" && req.method === "POST") {
    const b = await bodyJson(req, 256);
    if (!/^[0-9a-f-]{36}$/.test(String(b?.account || ""))) return fail("admin", "bad_request", 400, renew);
    const [a] = (await db(`v2_accounts?id=eq.${b.account}&select=id,session_epoch`)) || [];
    if (!a) return fail("admin", "not_found", 404, renew);
    await db(`v2_accounts?id=eq.${a.id}`, { method: "PATCH", body: JSON.stringify({ blocked_at: b.unblock === true ? null : new Date().toISOString(), session_epoch: a.session_epoch + 1 }), headers: { prefer: "return=minimal" } });
    await db("v2_security_audits", { method: "POST", body: JSON.stringify({ check_name: "leak_block", ok: true, detail: { unblock: b.unblock === true }, action: b.unblock === true ? "account_unblocked" : "account_blocked" }), headers: { prefer: "return=minimal" } });
    return ok({ ok: true, blocked: b.unblock !== true });
  }
  return null;
}