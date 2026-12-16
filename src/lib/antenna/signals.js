// 📡 The demand signal: every product check by an AI agent (MCP) or a seller is one anonymous line — the item (or the
// name checked), the moment, the source. Never who. Kept per Israel day in server-only kv `antenna:checks:<day>`.
// Pure: no network, no clock, no storage.
export const SIGNALS = Object.freeze({ perKey: 500, maxKeys: 20_000, sources: ["mcp_agent", "web_seller"] });

const KEY = /^(\d{6,20}|name\|.{2,300})$/;

/** The day's ledger after one check. */
export function addCheck(day, { key, at, source = "mcp_agent" } = {}) {
  const base = day && typeof day === "object" && day.items && typeof day.items === "object" ? day : { items: {} };
  const k = String(key || "");
  if (!KEY.test(k) || !Number.isFinite(at) || !SIGNALS.sources.includes(source)) return null;
  const cur = base.items[k] || { t: [], s: {} };
  const items = { ...base.items, [k]: { t: [...cur.t, at].slice(-SIGNALS.perKey), s: { ...cur.s, [source]: (cur.s[source] || 0) + 1 } } };
  const keys = Object.keys(items);
  if (keys.length > SIGNALS.maxKeys) {
    keys.sort((a, b) => (items[a].t.at(-1) || 0) - (items[b].t.at(-1) || 0));
    for (const x of keys.slice(0, keys.length - SIGNALS.maxKeys)) delete items[x];
  }
  return { items };
}

/** How many checks of this item or name in the 24 hours before `now` (from today's and yesterday's ledgers). */
export function checksIn24h(days = [], key, now) {
  let n = 0;
  for (const d of days) for (const t of d?.items?.[key]?.t || []) if (t <= now && now - t < 86_400_000) n++;
  return n;
}
