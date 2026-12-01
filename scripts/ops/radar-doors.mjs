// 🚪 The radar's open doors, checked from a runner (this session's container cannot reach some of
// them). For each official open door the radar reads: its robots.txt status and one small request, and
// what came back (status, content type, the first bytes). Read-only; no key is sent or printed.
//   node scripts/ops/radar-doors.mjs
const UA = "LikeLink2-radar/1.0 (+https://likelink2.vercel.app/radar)";
const month = (back) => { const d = new Date(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - back); return d.toISOString().slice(0, 7); };
// The Census key (a GitHub secret) is added to the request only; it is never printed (GitHub masks it too).
const CENSUS = String(process.env.CENSUS_API_KEY || "").trim();
console.log(`census key: ${CENSUS ? "present" : "absent"}`);
const withKey = (u) => (CENSUS ? `${u}&key=${encodeURIComponent(CENSUS)}` : u);
// 1.12: the short-link hosts the magic button's `link=` door may ask (src/lib/v2/trapCheck.js SHORT_HOSTS): each one's
// robots.txt as the door reads it (RFC 9309: redirects followed, 4xx = no rules), and whether a product path is open.
const { SHORT_HOSTS } = await import("../../src/lib/v2/trapCheck.js");
const { robotsAllows } = await import("../../src/lib/growth/israelGap.js");
for (const h of SHORT_HOSTS) {
  try {
    const r = await fetch(`https://${h}/robots.txt`, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(10_000) });
    const text = await r.text();
    const status = r.status >= 400 && r.status < 500 && r.status !== 429 ? 404 : r.status;
    const html = /html/i.test(r.headers.get("content-type") || "") && /<html|<!doctype/i.test(text);
    const open = html ? true : robotsAllows(status, status === 200 ? text : "", "/abc123");
    console.log(`short ${h}: ${r.status} → ${r.url} ${html ? "html" : ""} · ${open ? "OPEN" : "CLOSED"} · ${JSON.stringify(text.slice(0, 120))}`);
  } catch (err) { console.log(`short ${h}: error ${String(err?.cause?.code || err?.message || err).slice(0, 80)} · CLOSED`); }
}
const DOORS = [
  { id: "census-robots (radar UA)", url: "https://api.census.gov/robots.txt", headers: { "user-agent": UA, accept: "*/*" }, max: 300 },
];
for (const d of DOORS) {
  const t0 = Date.now();
  try {
    const res = await fetch(d.url, { headers: d.headers || { "user-agent": UA, accept: "application/json, text/plain" }, signal: AbortSignal.timeout(60_000) });
    const body = await res.text();
    if (d.grep) { const hits = [...new Set(body.match(new RegExp(`"id":"[A-Z_0-9]*(?:${d.grep.source})[A-Z_0-9]*"[^}]{0,160}`, "gi")) || [])].slice(0, 25); console.log(`${d.id}: ${res.status} ${body.length}B · ${hits.join(" || ").slice(0, 3000)}`); continue; }
    console.log(`${d.id}: ${res.status} ${res.headers.get("content-type") || "-"} ${body.length}B ${Date.now() - t0}ms · ${JSON.stringify(body.slice(0, d.max ?? 160))}${d.tail ? ` … ${JSON.stringify(body.slice(-d.tail))}` : ""}`);
  } catch (err) {
    console.log(`${d.id}: error ${String(err?.cause?.code || err?.message || err).slice(0, 80)} ${Date.now() - t0}ms`);
  }
  await new Promise((ok) => setTimeout(ok, 1500));
}
