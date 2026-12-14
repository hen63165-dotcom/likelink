// The hunter's request meter (14.12, register H-06 and H-02: "requests saved, measured" and "the root cause, fact
// apart from guess"). Before a shared measurement layer is built, this MEASURES what one would save and how fast
// the hunter asks each host: per host, how many requests were made, how many were the very same question asked
// again inside the run, and the busiest minute. It is passive: it looks at a request on its way out and hands the
// very same call on, unchanged. It changes no answer, no order, no pause and no decision, and it never throws.
// Pure but for the clock it is given. The log line holds host names and counts only, never a question's words.

const hostOf = (input) => { try { return new URL(typeof input === "string" ? input : input?.url || String(input)).host.toLowerCase(); } catch { return "unknown"; } };
// The parts of a question that change on every send without changing the question (the store's signature and clock).
const VOLATILE = /(^|&)(timestamp|sign)=[^&]*/g;
const fnv = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(36); };

/** The identity of one request (pure): method, address and body, without the store's per-send signature and clock. */
export function requestKey(input, init = {}) {
  const raw = typeof input === "string" ? input : input?.url || String(input);
  const [path, query = ""] = raw.split("?");
  const body = typeof init?.body === "string" ? init.body : init?.body instanceof URLSearchParams ? init.body.toString() : init?.body ? "[bytes]" : "";
  const clean = (q) => q.replace(VOLATILE, "").replace(/^&/, "");
  return fnv(`${String(init?.method || "GET").toUpperCase()} ${path}?${clean(query)} ${clean(body)}`);
}

export function createMeter({ now = () => Date.now() } = {}) {
  const hosts = new Map();
  const note = (input, init) => {
    const t = now();
    const host = hostOf(input);
    const h = hosts.get(host) || { asked: 0, keys: new Map(), minutes: new Map(), first: t, last: t };
    h.asked += 1;
    h.last = t;
    const k = requestKey(input, init);
    h.keys.set(k, (h.keys.get(k) || 0) + 1);
    const m = Math.floor(t / 60_000);
    h.minutes.set(m, (h.minutes.get(m) || 0) + 1);
    hosts.set(host, h);
  };
  /** The same fetch, watched. Whatever the meter does, the call goes out exactly as it came. */
  const wrap = (f) => function metered(input, init) {
    try { note(input, init); } catch { /* the meter never stands in a request's way */ }
    return f.call(this, input, init);
  };
  const summary = () => [...hosts.entries()].map(([host, h]) => ({
    host, asked: h.asked, distinct: h.keys.size, repeated: h.asked - h.keys.size,
    peakPerMinute: Math.max(0, ...h.minutes.values()), activeMinutes: h.minutes.size,
    spanMinutes: Math.round((h.last - h.first) / 6000) / 10,
  })).sort((a, b) => b.asked - a.asked);
  return { note, wrap, summary };
}

/** The log lines (hosts and counts only). */
export function meterLines(summary = []) {
  if (!summary.length) return ["request meter: nothing was asked"];
  const total = summary.reduce((t, h) => t + h.asked, 0), rep = summary.reduce((t, h) => t + h.repeated, 0);
  return [
    `request meter: ${total} request(s) to ${summary.length} host(s) · ${rep} asked again inside the run (${total ? Math.round((rep / total) * 1000) / 10 : 0}%)`,
    ...summary.slice(0, 12).map((h) => `request meter · ${h.host}: asked ${h.asked} · distinct ${h.distinct} · repeated ${h.repeated} · busiest minute ${h.peakPerMinute} · active ${h.activeMinutes} min over ${h.spanMinutes} min`),
  ];
}
