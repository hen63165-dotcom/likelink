// 🔑 The API's own numbers for the owner's metrics view (16.12): keys issued, keys in use, MCP calls and repeat use,
// read only from the server's own rows. Counts only: no address, no key and no hash leaves here. A day the row
// could not be read is null, never zero; the MCP trial key and test traffic are named apart, never mixed in.

const DAY = 86_400_000;
const israelDay = (t) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(new Date(t));

/** The last `n` Israel days, newest first. */
export function lastDays(now, n = 7) {
  const out = [];
  for (let i = 0; i < n; i++) out.push(israelDay(now - i * DAY));
  return [...new Set(out)].slice(0, n);
}

const obj = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : null);
const allOf = (row) => { const r = obj(row); if (!r) return null; const n = Number(r._all); return Number.isFinite(n) ? n : Object.entries(r).filter(([k]) => !k.startsWith("_")).reduce((s, [, v]) => s + (Number(v) || 0), 0); };
const addressesOf = (row) => { const r = obj(row); return r ? Object.keys(r).filter((k) => !k.startsWith("_")).length : null; };

/**
 * keys: the keys map (hash → record); usage: keys:free:usage; rows: { "keys:instant:<d>", "mcp:trial:<d>", "mcp:usage:<d>" }
 * (a missing row is undefined = never written, a failed read is null); now: ms.
 */
export function apiMetrics({ keys, usage, rows = {}, now = Date.now(), trialKeyId = "fk_mcp_trial", capacityMax = 20000 } = {}) {
  const map = obj(keys);
  const today = israelDay(now);
  const recs = map ? Object.values(map).filter((r) => r && typeof r === "object") : [];
  const real = recs.filter((r) => r.id !== trialKeyId);
  const live = real.filter((r) => !r.revokedAt);
  const u = obj(usage);
  const usedToday = u && u.day === today ? Object.entries(obj(u.keys) || {}).filter(([id, n]) => id !== trialKeyId && Number(n) > 0) : [];
  const createdBefore = new Set(live.filter((r) => String(r.createdAt || "").slice(0, 10) < today).map((r) => r.id));
  const days = lastDays(now, 7).map((d) => {
    const pick = (k) => (Object.prototype.hasOwnProperty.call(rows, k) ? rows[k] : undefined);
    const row = (k) => { const v = pick(k); return v === undefined ? { value: 0 } : v === null ? { value: null } : { value: v }; };
    const inst = row(`keys:instant:${d}`), trial = row(`mcp:trial:${d}`), keyed = row(`mcp:usage:${d}`);
    return {
      day: d,
      instant_keys_issued: inst.value === null ? null : inst.value === 0 ? 0 : allOf(inst.value),
      mcp_trial_calls: trial.value === null ? null : trial.value === 0 ? 0 : allOf(trial.value),
      mcp_trial_addresses: trial.value === null ? null : trial.value === 0 ? 0 : addressesOf(trial.value),
      mcp_keyed_calls: keyed.value === null ? null : keyed.value === 0 ? 0 : allOf(keyed.value),
    };
  });
  return {
    keys: map ? {
      live: live.length,
      live_instant: live.filter((r) => r.anon).length,
      live_account: live.filter((r) => !r.anon).length,
      revoked: real.length - live.length,
      used_today: usedToday.length,
      used_today_created_earlier: usedToday.filter(([id]) => createdBefore.has(id)).length,
      checks_today: usedToday.reduce((s, [, n]) => s + Number(n), 0),
      store_reads_today: u && u.day === today ? Number(u.total) || 0 : 0,
    } : null,
    // The instant-key store's room (keysHandler.mjs INSTANT_STORE_MAX): issued keys are never removed to make room,
    // so this says how long the room lasts at the last 7 days' pace.
    capacity: map ? (() => {
      const stored = real.filter((r) => r.anon).length;
      const issued = days.map((d) => d.instant_keys_issued).filter((n) => Number.isFinite(n));
      const pace = issued.length ? issued.reduce((a, b) => a + b, 0) / issued.length : null;
      const left = Math.max(0, capacityMax - stored);
      return { instant_keys_stored: stored, max: capacityMax, left, per_day_last_7: pace === null ? null : Math.round(pace * 10) / 10, days_left_at_that_pace: pace ? Math.floor(left / pace) : null };
    })() : null,
    days,
    notes: [
      "Counts from the server's own rows; a row that could not be read is null.",
      "The MCP trial key's own use is left out of the key counts.",
      "An address is counted as a SHA-256 bucket; the address itself is never stored.",
      "A call or a key is not a customer and not a sale.",
    ],
  };
}
