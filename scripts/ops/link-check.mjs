// 🔗 Every public evidence link, opened and read (15.12, the owner: two links in the day's posts answered 404 —
// /l/cr-20261215-r.ig and /api/v2/f/grade-20261212-h3 → /proof/grade-20261212-h3 — "check the destination and the
// content, not only HTTP 200"). Read only: it opens the links a person would open and prints one line per link.
// Each link must end, after its redirects, at HTTP 200 with the content that names it (a proof page its own id, the
// ledger and the receipts their own markers); the app's fallback shell answers 200 for any path, so 200 alone is
// never a pass. A failure exits 1 (Actions → "Evidence links" turns red and GitHub tells the owner).
// Usage: node scripts/ops/link-check.mjs [site]   (default https://likelink2.vercel.app)

const SITE = (process.argv[2] || process.env.SITE || "https://likelink2.vercel.app").replace(/\/$/, "");
const UA = "likelink-evidence-check";

/** One page against what it must contain (pure on the response). */
export function judge({ status, body = "", finalUrl = "" }, must = []) {
  if (status !== 200) return { ok: false, why: `http_${status}` };
  const miss = must.filter((m) => !body.includes(m));
  return miss.length ? { ok: false, why: `content_missing:${miss.join("|").slice(0, 80)}`, finalUrl } : { ok: true, finalUrl };
}

/** The links to open, from the feed's own posts and the fixed evidence pages (pure). */
export function plan(site, posts = []) {
  const out = [];
  for (const p of posts.slice(0, 12)) {
    if (!/^[a-z0-9-]{6,64}$/.test(String(p.id || ""))) continue;
    out.push({ name: `feed ${p.id}`, url: `${site}/api/v2/f/${p.id}`, must: [p.id] });
    out.push({ name: `proof ${p.id}`, url: `${site}/proof/${p.id}`, must: [p.id] });
  }
  out.push({ name: "ledger", url: `${site}/ledger`, must: ["<html"] });
  out.push({ name: "early receipts", url: `${site}/early`, must: ["<html"] });
  out.push({ name: "audit kit", url: `${site}/audit.json`, must: ['"claims"', '"format"'] });
  out.push({ name: "proof manifest", url: `${site}/.well-known/likelink-proof.json`, must: ['"latest_merkle_root"'] });
  out.push({ name: "V2 sitemap", url: `${site}/sitemap-v2.xml`, must: ["/proof/"] });
  return out;
}

async function open(url) {
  const r = await fetch(url, { headers: { "user-agent": UA }, redirect: "follow", signal: AbortSignal.timeout(30_000) });
  return { status: r.status, body: await r.text(), finalUrl: r.url };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  let posts = [];
  try { posts = JSON.parse((await open(`${SITE}/api/v2/feed`)).body).posts || []; } catch { posts = []; }
  const links = plan(SITE, posts);
  let bad = 0;
  for (const l of links) {
    let res;
    try { res = judge(await open(l.url), l.must); } catch (e) { res = { ok: false, why: `unreachable:${String(e?.message || e).slice(0, 40)}` }; }
    if (!res.ok) bad++;
    console.log(`${res.ok ? "✓" : "✗"} ${l.name} — ${l.url}${res.ok ? "" : ` · ${res.why}`}`);
  }
  console.log(`EVIDENCE_LINKS ${JSON.stringify({ checked: links.length, failed: bad, feedPosts: posts.length })}`);
  if (!posts.length) { console.log("::error::the feed answered no posts (read failed)"); process.exit(1); }
  if (bad) process.exit(1);
}
