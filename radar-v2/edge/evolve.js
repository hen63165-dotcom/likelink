// 🧬 Radar V2's governed evolution (the owner, 29.11: "Tri-Level Governed Self-Evolution"), run once a day by
// pg_cron `v2-evolve` (the feed's Vault token) and readable in the command room. Three layers, in order:
//   1. Shadow replay: the logged posts are replayed per wording variant (the replay method: a variant is judged
//      only on the posts that really used it), valued by the funnel they brought (a click, a passkey sign-up, a
//      paid plan in shekels; POST_VALUE in feed.js). For the radar's own picks the shadow is the sealed `canary`
//      contender beside V2 in the same books.
//   2. Proof gate: a variant is promoted only when it beats the others with p ≤ 0.05 on at least MIN posts each,
//      and only while the last security checks passed (RLS + triggers, the sentinel's outside probe, both within
//      3 hours). The promotion is a new version in v2_brain_vault (content sealed AES-256-GCM, its SHA-256, an
//      Ed25519 signature over version|sha|status); a live version whose posts since its promotion fall clearly
//      below its parent's is rolled back automatically, and both moves are written to the security log. For the
//      radar's picks the gate reads the graded mornings of canary against V2 (a two-sided sign test, ≥ 10
//      mornings) and records its verdict; replacing the picking rule itself stays a reviewed change.
//   3. Distillation: what the gate decided becomes notes (/api/v2/evolve/notes, cron only) that the weekly
//      workflow writes into the skills' LEARNED.md files. Rules and counts only: never a weight, a threshold,
//      a source or an amount of money.
import { config, db, enc, out, post, setConfig, sealText, openText, sha256hex } from "./io.js";
import { b64u } from "./backup.js";

export const EVOLVE = Object.freeze({ minPosts: 20, minAfter: 10, alpha: 0.05, minMornings: 10, securityHours: 3 });

// The two-sided normal tail (Abramowitz–Stegun 7.1.26), enough for a gate at 0.05.
function erfc(x) {
  const t = 1 / (1 + 0.5 * Math.abs(x));
  const y = t * Math.exp(-x * x - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
  return x >= 0 ? y : 2 - y;
}
export const twoSidedP = (z) => erfc(Math.abs(z) / Math.SQRT2);

/** The exact two-sided sign test for wins vs losses (ties left out). */
export function signTest(wins, losses) {
  const n = wins + losses;
  if (!n) return 1;
  const k = Math.min(wins, losses);
  let c = 1; let tail = 0;
  for (let i = 0; i <= n; i++) { if (i <= k) tail += c; c = (c * (n - i)) / (i + 1); }
  return Math.min(1, (2 * tail) / 2 ** n);
}

/** Layer 1: per angle, each variant's value per post and the replay's verdict. `value(p)`: a post's funnel value. */
export function replay(posts = [], value, { minPosts = EVOLVE.minPosts, alpha = EVOLVE.alpha } = {}) {
  const by = {};
  for (const p of posts) {
    if (!p || !Number.isInteger(p.variant)) continue;
    const a = (by[p.angle] ||= {});
    const v = (a[p.variant] ||= { n: 0, sum: 0, sq: 0 });
    const x = value(p);
    v.n += 1; v.sum += x; v.sq += x * x;
  }
  const out = {};
  for (const [angle, vs] of Object.entries(by)) {
    const arms = Object.entries(vs).map(([k, v]) => ({ variant: Number(k), n: v.n, mean: v.n ? v.sum / v.n : 0, var: v.n > 1 ? Math.max(0, (v.sq - (v.sum * v.sum) / v.n) / (v.n - 1)) : 0 })).sort((x, y) => y.mean - x.mean);
    const [best, next] = arms;
    let verdict = "INSUFFICIENT";
    let p = null;
    if (best && next && best.n >= minPosts && next.n >= minPosts) {
      const se = Math.sqrt(best.var / best.n + next.var / next.n);
      p = se > 0 ? twoSidedP((best.mean - next.mean) / se) : best.mean > next.mean ? 0 : 1;
      verdict = p <= alpha && best.mean > next.mean ? "BETTER" : "NO_DIFFERENCE";
    }
    out[angle] = { arms: arms.map(({ variant, n, mean }) => ({ variant, n, mean: Math.round(mean * 1000) / 1000 })), best: best?.variant ?? null, p: p === null ? null : Math.round(p * 10000) / 10000, verdict };
  }
  return out;
}

/** Layer 2's rollback rule: the live version's posts since promotion against its parent's record before it. */
export function shouldRollBack(after, before, { minAfter = EVOLVE.minAfter, alpha = EVOLVE.alpha } = {}) {
  if (!(after.n >= minAfter) || !(before.n >= minAfter)) return false;
  const se = Math.sqrt(after.var / after.n + before.var / before.n);
  if (!(se > 0)) return after.mean < before.mean;
  const z = (after.mean - before.mean) / se;
  return z < 0 && twoSidedP(z) <= alpha;
}

/** The radar's own shadow (canary) against V2, per graded morning and horizon: wins, losses, p, verdict. */
export function canaryVerdict(rows = [], { minMornings = EVOLVE.minMornings, alpha = EVOLVE.alpha } = {}) {
  const m = new Map();
  for (const r of rows) {
    const p = r?.v2_predictions;
    if (!p || !["v2", "canary"].includes(p.contender) || r.result === "UNREAD") continue;
    const k = `${p.d}|${p.h}`;
    const g = m.get(k) || { v2: { hits: 0, n: 0 }, canary: { hits: 0, n: 0 } };
    g[p.contender].n += 1;
    if (r.result === "HIT") g[p.contender].hits += 1;
    m.set(k, g);
  }
  let ahead = 0; let behind = 0; let ties = 0;
  for (const g of m.values()) {
    if (!g.v2.n || !g.canary.n) continue;
    const d = g.canary.hits / g.canary.n - g.v2.hits / g.v2.n;
    if (d > 0) ahead++; else if (d < 0) behind++; else ties++;
  }
  const mornings = ahead + behind + ties;
  const p = signTest(ahead, behind);
  const verdict = mornings < minMornings ? "INSUFFICIENT" : ahead > behind && p <= alpha ? "PROMOTION_DUE" : behind > ahead && p <= alpha ? "CANARY_WORSE" : "HOLD";
  return { mornings, ahead, behind, ties, p: Math.round(p * 10000) / 10000, verdict };
}

/** Layer 3: the notes the skills learn from (rules and counts only). */
export function notesText(st) {
  const lines = [`# Learned by Radar V2's governed loop`, "", `Updated ${st.at}. Written by the daily evolution run from signed vault versions and graded records only. Never a weight, a threshold, a source or an amount of money.`, ""];
  lines.push("## Wording (the feed's bandit)");
  const r = st.replay || {};
  if (!Object.keys(r).length) lines.push("- No posts yet: nothing to learn.");
  for (const [angle, x] of Object.entries(r)) lines.push(`- ${angle}: ${x.arms.map((a) => `variant ${a.variant} · ${a.n} posts`).join(", ")} → ${x.verdict}${x.p !== null ? ` (p ${x.p})` : ""}${x.verdict === "BETTER" ? `; variant ${x.best} leads on value per post` : ""}.`);
  lines.push("", "## Signed versions");
  if (!(st.versions || []).length) lines.push("- None yet. A version is created only after the proof gate passes.");
  for (const v of st.versions || []) lines.push(`- ${v.version} (${v.kind}) · ${v.status} · sha ${v.sha.slice(0, 16)}… · ${v.at.slice(0, 10)}`);
  lines.push("", "## The radar's own shadow (canary vs V2)");
  const c = st.canary || {};
  lines.push(`- ${c.mornings || 0} graded mornings: canary ahead ${c.ahead || 0}, behind ${c.behind || 0}, ties ${c.ties || 0} → ${c.verdict || "INSUFFICIENT"}${c.mornings ? ` (sign test p ${c.p})` : ""}.`);
  lines.push("", "## Rules that held", "- Nothing is promoted without p ≤ 0.05 out of sample and passing security checks.", "- A promoted version that falls clearly below its parent is rolled back automatically and logged.");
  return `${lines.join("\n")}\n`;
}

/* ------------------------------------------------------------- I/O */

async function vaultKey() {
  const v = await config("vault_sign");
  if (v?.pub && v?.sealed) return { pub: v.pub, priv: await crypto.subtle.importKey("jwk", JSON.parse(await openText(v.sealed)), { name: "Ed25519" }, false, ["sign"]) };
  const k = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  const pub = b64u(new Uint8Array(await crypto.subtle.exportKey("raw", k.publicKey)));
  await setConfig("vault_sign", { pub, sealed: await sealText(JSON.stringify(await crypto.subtle.exportKey("jwk", k.privateKey))), created: new Date().toISOString() });
  return { pub, priv: k.privateKey };
}
const signLine = async (key, line) => ({ alg: "Ed25519", pub: key.pub, b64: b64u(new Uint8Array(await crypto.subtle.sign({ name: "Ed25519" }, key.priv, enc.encode(line)))) });

async function securityOk(now) {
  const rows = (await db(`v2_security_audits?check_name=in.(rls_and_triggers,sentinel_outside)&at=gt.${encodeURIComponent(new Date(now - EVOLVE.securityHours * 3_600_000).toISOString())}&select=check_name,ok&order=id.desc&limit=20`)) || [];
  const last = (name) => rows.find((r) => r.check_name === name);
  return Boolean(last("rls_and_triggers")?.ok && last("sentinel_outside")?.ok);
}

/** One daily beat of the three layers. `value`: a post's funnel value (feed.js postValue). */
export async function evolveRun(value, now = Date.now()) {
  const at = new Date(now).toISOString();
  const posts = (await db("v2_growth_posts?published=is.true&select=id,angle,variant,clicks,signups,upgrades,revenue,created_at&order=created_at.asc&limit=5000")) || [];
  const rep = replay(posts, value);
  const secure = await securityOk(now);
  const versions = (await db("v2_brain_vault?kind=eq.copy&select=version,parent,status,committed_sha,metrics,created_at&order=created_at.asc&limit=500")) || [];
  const actions = [];
  // Layer 2: promotion, only through the gate and the security checks.
  for (const [angle, x] of Object.entries(rep)) {
    if (x.verdict !== "BETTER") continue;
    const live = versions.filter((v) => v.status === "live" && v.metrics?.angle === angle).at(-1);
    if (live && live.metrics?.prefer === x.best) continue;
    if (!secure) { actions.push({ angle, action: "held_security_gate" }); continue; }
    const content = JSON.stringify({ kind: "copy", angle, prefer: x.best, evidence: x, at });
    const sha = await sha256hex(content);
    const version = `copy-${angle}-${at.slice(0, 10).replace(/-/g, "")}-v${x.best}`;
    const key = await vaultKey();
    await post("v2_brain_vault", { version, parent: live?.version || null, kind: "copy", status: "live", committed_sha: sha, ciphertext: await sealText(content), metrics: { angle, prefer: x.best, p: x.p, arms: x.arms }, sig: await signLine(key, `${version}|${sha}|live`) });
    if (live) await db(`v2_brain_vault?version=eq.${encodeURIComponent(live.version)}`, { method: "PATCH", body: JSON.stringify({ status: "retired", updated_at: at }), headers: { prefer: "return=minimal" } });
    await post("v2_security_audits", { check_name: "evolve_promote", ok: true, detail: { version, angle, p: x.p }, action: `promote:${version}` });
    actions.push({ angle, action: "promoted", version });
  }
  // Layer 2: automatic rollback of a live version that fell clearly below what came before it.
  for (const v of versions.filter((x) => x.status === "live")) {
    const angle = v.metrics?.angle;
    const stat = (list) => { const xs = list.map(value); const n = xs.length; const mean = n ? xs.reduce((s, y) => s + y, 0) / n : 0; return { n, mean, var: n > 1 ? xs.reduce((s, y) => s + (y - mean) ** 2, 0) / (n - 1) : 0 }; };
    const mine = posts.filter((p) => p.angle === angle);
    const after = stat(mine.filter((p) => p.created_at > v.created_at));
    const before = stat(mine.filter((p) => p.created_at <= v.created_at));
    if (!shouldRollBack(after, before)) continue;
    await db(`v2_brain_vault?version=eq.${encodeURIComponent(v.version)}`, { method: "PATCH", body: JSON.stringify({ status: "rolled_back", updated_at: at }), headers: { prefer: "return=minimal" } });
    if (v.parent) await db(`v2_brain_vault?version=eq.${encodeURIComponent(v.parent)}`, { method: "PATCH", body: JSON.stringify({ status: "live", updated_at: at }), headers: { prefer: "return=minimal" } });
    await post("v2_security_audits", { check_name: "evolve_rollback", ok: true, detail: { version: v.version, parent: v.parent || null, after: after.n }, action: `rollback:${v.version}` });
    actions.push({ angle, action: "rolled_back", version: v.version });
  }
  // The radar's own shadow: canary against V2 on the graded mornings.
  const graded = (await db("v2_outcomes?select=result,v2_predictions!inner(d,h,contender)&v2_predictions.contender=in.(v2,canary)&limit=20000")) || [];
  const canary = canaryVerdict(graded);
  const after = (await db("v2_brain_vault?kind=eq.copy&select=version,kind,status,committed_sha,updated_at&order=created_at.asc&limit=500")) || [];
  const st = { at, secure, replay: rep, actions, canary, versions: after.map((v) => ({ version: v.version, kind: v.kind, status: v.status, sha: v.committed_sha, at: v.updated_at })) };
  const notes = notesText(st);
  await setConfig("evolve", { ...st, notesSha: await sha256hex(notes) });
  await setConfig("distilled", { text: notes, at });
  return st;
}

/** The live wording preference per angle (decrypted only here), for the feed's bandit. */
export async function livePrefs() {
  const rows = (await db("v2_brain_vault?kind=eq.copy&status=eq.live&select=ciphertext")) || [];
  const prefs = {};
  for (const r of rows) { try { const c = JSON.parse(await openText(r.ciphertext)); if (c?.angle && Number.isInteger(c.prefer)) prefs[c.angle] = c.prefer; } catch { /* a version that does not open is ignored */ } }
  return prefs;
}

export async function evolveRoute(req, path, { cron, feedAuth, fail, value }) {
  if (path === "/api/v2/evolve/run") {
    if (req.method !== "POST" || !(await feedAuth(req))) return fail("evolve", "not_found", 404);
    const st = await evolveRun(value);
    return out({ ok: true, at: st.at, secure: st.secure, actions: st.actions, canary: st.canary.verdict });
  }
  if (path === "/api/v2/evolve/notes") {
    if (!cron(req)) return fail("evolve", "not_found", 404);
    const d = await config("distilled");
    return out({ text: typeof d?.text === "string" ? d.text : "", at: d?.at || null });
  }
  return null;
}
