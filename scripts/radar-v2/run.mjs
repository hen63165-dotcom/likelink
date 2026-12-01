#!/usr/bin/env node
// 📡 Radar V2's daily run, in the shadow (docs/radar-v2/ARCHITECTURE.md). After Radar V1's morning run
// succeeded, it reads V1's state READ ONLY (a copy unpacked by the workflow; nothing is ever written
// into it), and:
//   1. resolves entities (one product, one id: entities.js) from V1's new-listings pool and vectors;
//   2. scores every entity early and across markets (score.js) per horizon, with the weights in use;
//   3. reads Google's public suggestions for its own open arrival claims and its best candidates whose
//      world is unread (robots.txt first; the only network V2 asks, never AliExpress, never YouTube);
//   4. checks its input first (gate.js: V1's reading of the day, complete and sealed; else the day is sealed
//      as NO_LOCK, with no sheet, no new forecast and no grade that morning), then grades every pick that is
//      due (predict.js) and, from V2.startDay, seals the day's sheets —
//      V2, the simple ranking and chance side by side — in its own hash chain (ledger.js), sent to the
//      OpenTimestamps calendars and signed with V2's own key (main only);
//   5. on Mondays (or with no weights yet) runs the walk-forward calibration (calibrate.js) and adopts
//      new weights only when they beat the ones in use on the later days;
//   6. runs the walk-forward backtest (backtest.js) and keeps its totals.
// Prints totals only: never a title, a phrase, an item id or a link of anything open (the log is public).
//   node scripts/radar-v2/run.mjs <v1-state dir> <v2-state dir>
import { createHash, createPrivateKey, createPublicKey, randomBytes, sign } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { V2, addDays, daysBetween, fnv32, isDay } from "../../radar-v2/lib/config.js";
import { BOOKS, appendDay, bookText, keyLine, publicLedger, sealDay, signMessage, verifyLedger, withMerkle } from "../../radar-v2/lib/ledger.js";
import { leavesOf, proofOf, treeOf } from "../../radar-v2/lib/merkle.js";
import { releaseLine } from "../../radar-v2/lib/registry.js";
import { entityPhrases, registryStats, resolveEntities, vectorsOf } from "../../radar-v2/lib/entities.js";
import { PRIOR, marketGap, scoreEntities } from "../../radar-v2/lib/score.js";
import { gradeAll, pickDay, recordOf, sheetLines, worldQueue } from "../../radar-v2/lib/predict.js";
import { canaryDecision, weightsCommitLines } from "../../radar-v2/lib/calibrate.js";
import { signalReport } from "../../radar-v2/lib/signals.js";
import { addLags, lagMatrix } from "../../radar-v2/lib/leadlag.js";
import { liveCalibration, walkForward } from "../../radar-v2/lib/backtest.js";
import { phraseCounts } from "../../src/lib/growth/freshRisers.js";
import { GAP_COUNTRIES, suggestFacts, worldGapOf } from "../../src/lib/growth/worldGap.js";
import { SUGGEST_HOST, SUGGEST_PATH, parseSuggest, robotsAllows, suggestUrl } from "../../src/lib/growth/israelGap.js";
import { OTS_CALENDARS, hexBytes, otsProof, toBase64 } from "../../src/lib/growth/radarSeal.js";
import { signTest } from "../../src/lib/growth/radarBacktest.js";
import { gateLine, inputGate } from "../../radar-v2/lib/gate.js";

// 🧊 The last day of the owner's freeze (1.12): docs/radar-v2/FREEZE.md, pinned by tests/v2Freeze.test.mjs.
export const FREEZE_UNTIL = "2026-12-29";

const UA = "LikeLink2-radar-v2/1.0 (+https://likelink2.vercel.app/radar)";
const sha256 = (t) => createHash("sha256").update(t).digest("hex");
const readJson = (p, d) => { try { return existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : d; } catch { return d; } };
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const r3 = (x) => (Number.isFinite(x) ? Math.round(x * 1000) / 1000 : x);

export const WORLD_READ = Object.freeze({ maxPhrases: 20, concurrency: 4, politeMs: 150, budgetMs: 360_000, maxFailures: 25, keepDays: 60 });

// V2's own signing key: a random Ed25519 seed made once by the first main run, kept only in V2's
// encrypted state (never V1's key, never derived from a secret, never printed).
const PKCS8_ED25519 = Buffer.from("302e020100300506032b657004220420", "hex");
function keyFromSeed(seed) {
  const priv = createPrivateKey({ key: Buffer.concat([PKCS8_ED25519, seed]), format: "der", type: "pkcs8" });
  const raw = createPublicKey(priv).export({ format: "der", type: "spki" }).subarray(-32);
  return { priv, pub: raw.toString("base64"), kid: createHash("sha256").update(raw).digest("hex").slice(0, 16) };
}
export function v2Signer(doc, day, { random = randomBytes } = {}) {
  let d = doc;
  if (!d || typeof d.seed !== "string" || Buffer.from(d.seed, "base64").length !== 32) {
    const seed = random(32);
    const k = keyFromSeed(seed);
    d = { v: 1, alg: "Ed25519", kid: k.kid, pub: k.pub, seed: seed.toString("base64"), since: day };
  }
  const k = keyFromSeed(Buffer.from(d.seed, "base64"));
  if (k.kid !== d.kid || k.pub !== d.pub) throw new Error("V2 signing key does not match its document");
  return { doc: d, kid: k.kid, pub: k.pub, sign: (msg) => sign(null, Buffer.from(msg), k.priv).toString("base64") };
}

/** Google's public suggestions for one phrase from every country of the world gap but Israel (no Hebrew words). */
async function readWorld(phrases, fetchImpl, day, log, { rules = WORLD_READ } = {}) {
  const out = {};
  if (!phrases.length) return { out, asked: 0, answered: 0, door: "NOTHING_TO_READ" };
  let door;
  try {
    const res = await fetchImpl(`${SUGGEST_HOST}/robots.txt`, { headers: { "user-agent": UA }, redirect: "manual", signal: AbortSignal.timeout(12_000) });
    door = robotsAllows(res.status, await res.text(), SUGGEST_PATH) ? "OPEN" : "ROBOTS_DISALLOW";
  } catch { door = "ROBOTS_UNREADABLE"; }
  if (door !== "OPEN") return { out, asked: 0, answered: 0, door };
  const started = Date.now();
  let asked = 0; let answered = 0; let failRun = 0; let stopped = false;
  const ids = GAP_COUNTRIES.filter((c) => c.id !== "il").map((c) => c.id);
  for (const phrase of phrases.slice(0, rules.maxPhrases)) {
    if (stopped || Date.now() - started > rules.budgetMs) break;
    const counts = {}; const echo = [];
    const queue = [...ids];
    await Promise.all(Array.from({ length: rules.concurrency }, async () => {
      while (queue.length && !stopped && Date.now() - started <= rules.budgetMs) {
        const id = queue.shift();
        asked++;
        let facts = null;
        try {
          const res = await fetchImpl(suggestUrl(phrase, { hl: "en", gl: id }), { headers: { "user-agent": UA, accept: "*/*" }, redirect: "manual", signal: AbortSignal.timeout(12_000) });
          const list = res.status === 200 ? parseSuggest(await res.text()) : null;
          facts = list ? suggestFacts(phrase, list) : null;
        } catch { facts = null; }
        if (facts) { answered++; failRun = 0; counts[id] = facts.n; if (facts.echo && !echo.includes(id)) echo.push(id); }
        else if (++failRun >= rules.maxFailures) stopped = true;
        await pause(rules.politeMs);
      }
    }));
    const g = worldGapOf({ counts, echo, d: day });
    if (g.state !== "UNMEASURED") out[phrase] = { d: day, s: g.state, k: g.searched, m: g.measured, w: g.where, via: "v2" };
  }
  if (stopped) log.push(`world: stopped after ${rules.maxFailures} unusable answers in a row`);
  return { out, asked, answered, door };
}

function addWorld(world, phrase, r, today, { rules = WORLD_READ } = {}) {
  const k = String(phrase || "").toLowerCase().trim();
  if (!k || !r || !isDay(r.d)) return;
  const cut = addDays(today, -rules.keepDays);
  const prev = (Array.isArray(world[k]) ? world[k] : []).filter((x) => x && isDay(x.d) && x.d !== r.d && x.d >= cut);
  world[k] = [...prev, r].sort((a, b) => (a.d < b.d ? -1 : 1));
}

async function sealOts(chain, fetchImpl, log) {
  const ots = [];
  for (const cal of OTS_CALENDARS) {
    try {
      const res = await fetchImpl(`${cal}/digest`, { method: "POST", headers: { Accept: "application/vnd.opentimestamps.v1", "Content-Type": "application/x-www-form-urlencoded" }, body: hexBytes(chain), signal: AbortSignal.timeout(20_000) });
      const proof = res.ok ? otsProof(chain, new Uint8Array(await res.arrayBuffer())) : null;
      if (proof) ots.push({ cal: new URL(cal).host, b64: toBase64(proof) });
      else log.push(`ots: ${new URL(cal).host} answered ${res.status}`);
    } catch (e) { log.push(`ots: ${new URL(cal).host} ${e?.name || "error"}`); }
  }
  return ots;
}

export async function runV2(v1Dir, v2Dir, { env = process.env, fetchImpl = globalThis.fetch, today: forced = null, main = false, now = null } = {}) {
  mkdirSync(v2Dir, { recursive: true });
  const log = [];
  const t0 = Date.now();
  const timing = [];
  const lap = (name) => timing.push(`${name} ${Math.round((Date.now() - t0) / 100) / 10}s`);
  const v1 = (f, d) => readJson(join(v1Dir, f), d);
  const v2 = (f, d) => readJson(join(v2Dir, f), d);
  const board = v1("board.json", {});
  const today = forced || (isDay(String(board.at || "").slice(0, 10)) ? String(board.at).slice(0, 10) : new Date().toISOString().slice(0, 10));
  const items = v1("items.json", {});
  const pool = v1("fresh.json", {});
  const v1Gap = v1("world-gap.json", {});
  const windowHist = v1("window.json", {})?.hist || {};
  const saturation = v1("saturation.json", {});
  const v1FreshCalls = v1("fresh-calls.json", []);
  const prices = v1("prices.json", {}); // V1's daily store prices (the audit's promo check)
  log.push(`v1 (read only): board ${today} · ${Object.keys(items).length} measured items · ${Object.keys(pool).length} new listings · v1 root ${board.ledger?.sha256 ? board.ledger.sha256.slice(0, 12) : "none"}`);
  // 0. The input gate: a partial or stale morning reading never locks a forecast and never moves a grade.
  const gate = inputGate({ board, items, pool, today, now: Number.isFinite(now) ? now : null });
  log.push(`input gate: ${gate.lock ? "LOCK" : `NO_LOCK (${gate.code}: ${gate.why.join(", ")})`} · readings today ${gate.counts.today}${gate.counts.usual !== null ? `, usual ${gate.counts.usual} over ${gate.counts.days} days` : ""}`);

  // 1. Entities.
  const resolved = resolveEntities(v2("v2-entities.json", {}), pool, { titleVecs: vectorsOf(v1("embeds.json", {})), photoVecs: vectorsOf(v1("look-embeds.json", {})), today });
  const registry = resolved.registry;
  lap("entities");
  const st = registryStats(registry);
  log.push(`entities: ${st.entities} (${st.listings} listings; ${st.multi} gather ${st.inMulti} listings, the biggest ${st.biggest}) · today founded ${resolved.today.founded}, joined ${Object.entries(resolved.today.joined).map(([k, v]) => `${k} ${v}`).join(", ")}, refused by the photos ${resolved.today.vetoed}, split by the photos ${resolved.today.split}`);
  const qc = resolved.today.check;
  log.push(`entities check (counts only): title joins with both photos read ${qc.titleJoinsPhoto.n}${qc.titleJoinsPhoto.n ? ` · photo likeness median ${qc.titleJoinsPhoto.median}, 10th pct ${qc.titleJoinsPhoto.p10}, under 0.85: ${qc.titleJoinsPhoto.under85}` : ""} · photo joins with both titles read ${qc.photoJoinsTitle.n}${qc.photoJoinsTitle.n ? ` · title likeness median ${qc.photoJoinsTitle.median}` : ""} · the whole registry's title joins against their founder's photo: ${qc.registryTitlePhoto.n}${qc.registryTitlePhoto.n ? ` (median ${qc.registryTitlePhoto.median}, 10th pct ${qc.registryTitlePhoto.p10}, under 0.85: ${qc.registryTitlePhoto.under85})` : ""}`);

  // QA from a branch only (V2_SAMPLE=1, never main): a few merged entities and the title joins
  // closest to the line, so a person can check the merge rules by eye. Never a listing any V1 book
  // ever named (its new-product calls, today's risers), so no call reaches the public log this way.
  if (env.V2_SAMPLE === "1" && !main) {
    const named = new Set([...(Array.isArray(v1FreshCalls) ? v1FreshCalls : []).map((c) => String(c.id)), ...((board.fresh?.risers || []).map((r) => String(r.id)))]);
    const clean = (ent) => (ent.members || []).every((m) => !named.has(String(m)));
    const t = (m) => String(pool[m]?.title || "").slice(0, 70);
    const multi = Object.values(registry.entities).filter((e) => (e.members || []).length > 1 && clean(e)).sort((a, b) => fnv32(`qa|${a.id}`) - fnv32(`qa|${b.id}`)).slice(0, 8);
    for (const e of multi) log.push(`qa entity (${e.members.length}): ${e.members.slice(0, 4).map((m) => `[${registry.of[m]?.how} ${registry.of[m]?.conf}] ${t(m)}`).join(" | ")}`);
    const near = Object.entries(registry.of).filter(([, o]) => o.how === "title" && o.conf < 0.94).map(([m, o]) => [m, o]).filter(([m, o]) => clean(registry.entities[o.e])).sort((a, b) => a[1].conf - b[1].conf).slice(0, 8);
    for (const [m, o] of near) log.push(`qa near the line ${o.conf}: ${t(registry.entities[o.e].founder)} | ${t(m)}`);
    const confs = Object.values(registry.of).filter((o) => o.how === "title").map((o) => o.conf).sort((a, b) => a - b);
    log.push(`qa title joins by likeness: ${[0.92, 0.93, 0.94, 0.95, 0.96, 0.97].map((x) => `≥${x} ${confs.filter((c) => c >= x).length}`).join(" · ")}`);
  }

  // 2. The world: V1's readings of the day copied into V2's history, then V2's own reads.
  const worldDoc = v2("v2-world.json", { phrases: {} });
  const world = worldDoc.phrases && typeof worldDoc.phrases === "object" ? worldDoc.phrases : {};
  for (const [k, g] of Object.entries(v1Gap?.phrases || {})) if (g?.d && g.state && g.state !== "UNMEASURED") addWorld(world, k, { d: g.d, s: g.state, k: g.searched, m: g.measured, w: g.where || [], via: "v1" }, today);
  const df = phraseCounts(Object.values(pool).map((e) => e?.title));
  // An entity's names do not change within a run: computed once (the backtest scores every past day).
  const phraseMemo = new Map();
  const phrasesOf = (ent) => { if (!phraseMemo.has(ent.id)) phraseMemo.set(ent.id, entityPhrases(ent, pool, df)); return phraseMemo.get(ent.id); };
  const weightsDoc = v2("v2-weights.json", { current: {}, history: [] });
  const wFor = (h) => weightsDoc.current?.[h] || PRIOR;
  const canaryFor = (h) => weightsDoc.canary?.[h]?.weights || null;
  const ctxOf = (h) => ({ items, pool, phrasesOf, windowHist, saturation, v1Gap, v2World: world, weights: wFor(h) });
  const preds = v2("v2-predictions.json", { open: [], graded: [], totals: {} });
  const firstScore = scoreEntities(registry, today, ctxOf(V2.horizons[0]));
  const unreadWorld = firstScore.filter((f) => !f.why && !f.world && f.phrase).sort((a, b) => b.score - a.score).map((f) => f.phrase.toLowerCase());
  const queue = [...new Set([...worldQueue(preds.open, world, today), ...unreadWorld])].slice(0, WORLD_READ.maxPhrases);
  let worldRun = { asked: 0, answered: 0, door: "OFF" };
  if (env.V2_WORLD !== "0") {
    worldRun = await readWorld(queue, fetchImpl, today, log);
    for (const [k, r] of Object.entries(worldRun.out)) addWorld(world, k, r, today);
  }
  lap("world");
  log.push(`world: door ${worldRun.door} · ${Object.keys(worldRun.out || {}).length} of ${queue.length} phrases read · ${worldRun.answered}/${worldRun.asked} answers`);

  // 3. Grade what is due.
  const before = (preds.graded || []).length;
  // On a NO_LOCK morning nothing is graded: the due claims wait for a complete reading (their grace still runs).
  const graded = gate.lock ? gradeAll(preds, { items, world }, today) : { graded: preds.graded || [], open: preds.open || [], totals: preds.totals || {} };
  const newly = graded.graded.filter((p) => !(preds.graded || []).some((q) => q.id === p.id));
  // Each newly graded claim gets its inclusion proof (its line, its salt, the path to its day's Merkle root): one
  // claim provable alone, before its sheet's text is revealed, without opening any other claim of that day.
  const ledger0 = v2("v2-ledger.json", { days: [], texts: {} });
  const proved = attachProofs(newly, ledger0, sha256);
  log.push(`graded today: ${newly.length} (${newly.filter((p) => p.g.r === "HIT").length} hits, ${newly.filter((p) => p.g.r === "UNREAD").length} unread, ${proved} with an inclusion proof) · open ${graded.open.length} · kept graded ${before}`);

  // 4. Today's sheets, per horizon with its own weights.
  const picks = [];
  const counts = {};
  let gold = null;
  for (const h of V2.horizons) {
    const scored = h === V2.horizons[0] && !Object.keys(worldRun.out || {}).length ? firstScore : scoreEntities(registry, today, ctxOf(h));
    const cw = canaryFor(h);
    const canaryScored = cw ? scoreEntities(registry, today, { ...ctxOf(h), weights: cw }) : null;
    const day = pickDay(scored, today, { rules: { ...V2, horizons: [h] }, weights: wFor(h).version, items, ctx: { pool, prices }, canaryScored });
    picks.push(...day.picks);
    if ((V2.gold?.horizons || []).includes(h)) gold = day.gold;
    if (h === V2.horizons[0]) log.push(`audit (the case against): ${day.passed} of ${day.early} early passed · ${["regulated", "spike", "promo", "one_listing", "one_seller"].map((k) => `${k} ${day.audit[k] || 0}`).join(", ")}${cw ? " · a canary is tested beside V2" : ""}`);
    counts[h] = { pool: day.pool, early: day.early, arrivable: day.arrivable };
    if (h === V2.horizons[0]) {
      const why = {};
      for (const f of scored) why[f.why || "early"] = (why[f.why || "early"] || 0) + 1;
      const windows = {};
      for (const f of scored.filter((x) => !x.why)) windows[f.window] = (windows[f.window] || 0) + 1;
      const gaps = scored.filter((f) => !f.why).map(marketGap).filter(Boolean);
      log.push(`scored ${scored.length} entities: ${Object.entries(why).map(([k, v]) => `${k} ${v}`).join(", ")} · windows of the early: ${Object.entries(windows).map(([k, v]) => `${k} ${v}`).join(", ") || "none"} · market gaps measured ${gaps.length}`);
    }
  }
  log.push(`picks: ${V2.horizons.map((h) => `${h}d pool ${counts[h].pool} early ${counts[h].early} growth ${picks.filter((p) => p.kind === "g" && p.h === h).length} arrival ${picks.filter((p) => p.kind === "a" && p.h === h).length} traps ${picks.filter((p) => p.kind === "t" && p.h === h).length}`).join(" · ")}`);

  // The gold envelope: one of V2's picks, sealed on its line in advance, only when every signal agrees (the names of
  // the signals stay in the state and the command room; the log says only whether there is one and its shop area).
  log.push(gold ? `gold envelope: sealed on the ${V2.gold.horizons.join("/")}-day sheet · area ${gold.area || "unknown"}` : "gold envelope: a quiet day (no pick passed every signal)");

  lap("picks");
  // 5. The ledger: from startDay, one sealed day (the first seal of a day stands).
  let ledger = ledger0;
  let open = graded.open;
  const sealing = today >= V2.startDay;
  const already = (ledger.days || []).some((e) => e.d === today);
  let signer = null;
  if (main) { signer = v2Signer(v2("v2-sign-key.json", null), today); writeFileSync(join(v2Dir, "v2-sign-key.json"), JSON.stringify(signer.doc)); log.push(`v2 key ${signer.kid}: ${signer.pub}`); }
  if (sealing && !already) {
    const texts = {};
    for (const b of BOOKS) {
      if (b === "w") texts.w = bookText(today, "w", weightsCommitLines(Object.fromEntries(V2.horizons.map((h) => [h, { current: wFor(h), canary: canaryFor(h) }])), sha256));
      else if (b === "k") {
        // The genesis of V2's key: its public half sealed into the chain the first time it signs (and
        // again only if it ever changes), so every signature is checked against a key the chain fixed.
        const sealedKey = Object.values(ledger.texts || {}).some((t) => typeof t?.k === "string" && signer && t.k.includes(`|${signer.kid}|`));
        if (signer && !sealedKey) texts.k = bookText(today, "k", [keyLine({ alg: "Ed25519", kid: signer.kid, pub: signer.pub, since: signer.doc.since })]);
      }
      else if (b === "v1") texts.v1 = bookText(today, "v1", [`v1|${board.ledger?.d || today}|${board.ledger?.sha256 || "none"}`]);
      else if (b === "i") texts.i = bookText(today, "i", [gateLine(gate)]);
      else if (gate.lock) texts[b] = bookText(today, b, sheetLines(picks, b));
    }
    // The day's Merkle book (every claim a salted leaf; the salts stay in V2's encrypted state) and the release book.
    const salts = leavesOf(texts).map(() => randomBytes(16).toString("hex"));
    const merkle = withMerkle(today, texts, salts, sha256);
    Object.assign(texts, merkle.texts);
    texts.r = bookText(today, "r", [releaseLine(sha256)]);
    if (gate.lock) markLeaves(picks, merkle.tree);
    const prev = ledger.days?.at(-1)?.chain;
    const sealed = sealDay(today, texts, prev || undefined, sha256);
    if (main && env.V2_OTS !== "0") sealed.entry.ots = await sealOts(sealed.entry.chain, fetchImpl, log);
    if (signer) sealed.entry.sig = { alg: "Ed25519", kid: signer.kid, b64: signer.sign(signMessage(today, sealed.entry.chain)) };
    const app = appendDay(ledger, sealed);
    if (app.appended) {
      ledger = { ...app.ledger, salts: { ...(app.ledger.salts || {}), [today]: salts } };
      if (gate.lock) open = [...open, ...picks];
      log.push(`sealed ${today}${gate.lock ? "" : " as NO_LOCK (no sheet, no new forecast)"}: chain ${sealed.entry.chain.slice(0, 12)} · root ${sealed.entry.root.slice(0, 12)} · merkle ${merkle.tree.root.slice(0, 12)} over ${merkle.tree.n} salted leaves · ${Object.entries(sealed.entry.books).map(([b, x]) => `${b} ${x.lines}`).join(", ")} · ${sealed.entry.ots.length}/${OTS_CALENDARS.length} proofs · ${sealed.entry.sig ? "signed" : "unsigned (not main)"}`);
    } else log.push(`not sealed: ${app.why}`);
  } else log.push(sealing ? `${today} already sealed: the first seal of the day stands` : `rehearsal: V2 seals from ${V2.startDay} (${daysBetween(today, V2.startDay)} days)`);
  const check = verifyLedger(publicLedger(ledger, today), sha256);
  log.push(`ledger: ${check.checked} days · chain ${check.ok ? "intact" : `BROKEN ${JSON.stringify(check.broken)}`}`);

  // 🧊 The freeze (the owner, 1.12: "no parameter of the algorithm, the scoring or the proofs changes until 29.12";
  // docs/radar-v2/FREEZE.md): through FREEZE_UNTIL the weights in use never change by themselves — no canary is
  // promoted or rolled back and no calibration makes a new one. The sheets, the seals and the grades run as they are.
  const frozen = today <= FREEZE_UNTIL;
  if (frozen) log.push(`freeze: the weights in use stay as they are through ${FREEZE_UNTIL} (no promotion, no new calibration)`);
  // 6. The canary's sealed record decides it (daily): promoted only when it beat V2 and the ranking.
  const recNow = recordOf({ graded: graded.graded, totals: graded.totals }, { signTest });
  for (const h of V2.horizons) {
    const c = weightsDoc.canary?.[h];
    if (!c || frozen) continue;
    const row = recNow.find((r) => r.kind === "g" && r.h === h);
    const verdict = canaryDecision(row, c.since, today, { daysBetween });
    if (verdict === "promote") { weightsDoc.current = { ...(weightsDoc.current || {}), [h]: c.weights }; weightsDoc.history = [...(weightsDoc.history || []), { d: today, h, version: c.weights.version, event: "promoted", duel: row?.canaryDuel }].slice(-60); delete weightsDoc.canary[h]; }
    if (verdict === "rollback") { weightsDoc.history = [...(weightsDoc.history || []), { d: today, h, version: c.weights.version, event: "rolled_back", duel: row?.canaryDuel }].slice(-60); delete weightsDoc.canary[h]; }
    log.push(`canary ${h}d: ${verdict}${row?.canaryDuel?.days ? ` · ${row.canaryDuel.wins}-${row.canaryDuel.losses}-${row.canaryDuel.ties} over ${row.canaryDuel.days} graded days (p ${row.canaryDuel.p})` : " · no graded day yet"}`);
  }
  // 7. Calibration (Mondays, or when no weights were ever chosen) and the backtest.
  const monday = new Date(`${today}T00:00:00Z`).getUTCDay() === 1;
  const ctx0 = ctxOf(V2.horizons[0]);
  if (!frozen && env.V2_CALIBRATE !== "0" && (monday || !weightsDoc.checked)) {
    const cal = liveCalibration(registry, { ...ctx0, weights: undefined }, today, weightsDoc.current || {});
    for (const [h, c] of Object.entries(cal)) {
      log.push(`calibration ${h}d: ${c.why}${c.check?.later ? ` · later days ${c.check.later.from}→${c.check.later.to}: loss ${c.check.later.lossNow} → ${c.check.later.lossFit}, top-${V2.k} ${c.check.later.topNow}% → ${c.check.later.topFit}% (the simple ranking ${c.check.later.topRank}%)` : ` · ${JSON.stringify(c.check)}`}`);
      // A candidate that passed the out-of-sample check becomes the canary, never the weights in use.
      if (c.adopt && !weightsDoc.canary?.[h]) { weightsDoc.canary = { ...(weightsDoc.canary || {}), [h]: { weights: c.weights, since: today } }; weightsDoc.history = [...(weightsDoc.history || []), { d: today, h: Number(h), version: c.weights.version, event: "canary", check: c.check }].slice(-60); }
    }
    weightsDoc.checked = today;
  }
  lap("calibration");
  const backtest = {};
  if (env.V2_BACKTEST !== "0") {
    for (const h of V2.horizons) {
      const bt = walkForward(registry, ctx0, h, { v1Calls: v1FreshCalls });
      const { daily, ...summary } = bt;
      backtest[h] = summary;
      if (!bt.days) { log.push(`backtest ${h}d: ${bt.why || "no tested day"} (history ${bt.historyDays ?? bt.history?.days ?? 0} days)`); continue; }
      const f = (x) => `${x.rate ?? "–"}% (${x.hits}/${x.of})`;
      log.push(`backtest ${h}d, growth ≥ ${bt.line}% · ${bt.days} days ${bt.from}→${bt.to}: V2 prior ${f(bt.prior)} auc ${r3(bt.prior.auc)} · V2 walk-forward ${f(bt.walk)} auc ${r3(bt.walk.auc)} · simple ranking ${f(bt.rank)} auc ${r3(bt.rank.auc)} · chance ${f(bt.random)} · base rate ${f(bt.base)} · V1's calls under V2's rule ${f(bt.v1)} · days vs the ranking: prior ${bt.prior.duel.wins}-${bt.prior.duel.losses}-${bt.prior.duel.ties} (p ${bt.prior.duel.p}), walk ${bt.walk.duel.wins}-${bt.walk.duel.losses}-${bt.walk.duel.ties} (p ${bt.walk.duel.p})${bt.trap?.of ? ` · traps held ${f(bt.trap)} vs the ranking's own picks under the line ${f(bt.rankMiss)}` : ""}`);
    }
  }

  lap("backtest");
  log.push(`timing: ${timing.join(" · ")}`);
  // The lead–lag matrix: learned from the arrivals V2 observed (empty until there are some).
  const lagsDoc = v2("v2-leadlag.json", { lags: {} });
  const lags = addLags(lagsDoc.lags, newly, (e) => registry.entities?.[e]?.category || "");
  const matrix = lagMatrix(lags);
  log.push(`lead–lag: ${Object.values(matrix).reduce((s, m) => s + Object.keys(m).length, 0)} area×country cells with ≥ 3 observed arrivals`);
  writeFileSync(join(v2Dir, "v2-leadlag.json"), JSON.stringify({ lags, matrix }));
  // 8. Write V2's state and its public files (hashes, proofs and totals only; texts after their reveal day).
  const nextPreds = { open, graded: graded.graded, totals: graded.totals };
  writeFileSync(join(v2Dir, "v2-entities.json"), JSON.stringify(registry));
  writeFileSync(join(v2Dir, "v2-world.json"), JSON.stringify({ phrases: world }));
  writeFileSync(join(v2Dir, "v2-predictions.json"), JSON.stringify(nextPreds));
  writeFileSync(join(v2Dir, "v2-ledger.json"), JSON.stringify(ledger));
  writeFileSync(join(v2Dir, "v2-weights.json"), JSON.stringify(weightsDoc));
  writeFileSync(join(v2Dir, "v2-backtest.json"), JSON.stringify({ d: today, backtest }));
  // The calibration loop's evidence: per horizon and signal, the graded picks' hits with and without it (private; sealed
  // in the vault by the mirror, read only in the command room). Proposals only; the weights follow the governed path.
  const signals = signalReport(nextPreds.graded, today);
  writeFileSync(join(v2Dir, "v2-signals.json"), JSON.stringify(signals));
  log.push(`calibration loop: ${Object.values(signals.ledger).reduce((s, x) => s + x.graded, 0)} graded V2 picks with their signals · ${signals.proposals.length} significant proposal${signals.proposals.length === 1 ? "" : "s"} (they feed the fit; nothing changes a weight here)`);
  const record = recordOf(nextPreds, { signTest });
  writeFileSync(join(v2Dir, "v2-ledger-public.json"), JSON.stringify(publicLedger(ledger, today, { key: signer ? { alg: "Ed25519", kid: signer.kid, pub: signer.pub, since: signer.doc.since } : null })));
  writeFileSync(join(v2Dir, "v2-record-public.json"), JSON.stringify({
    v: V2.version, d: today, startDay: V2.startDay, shadow: true,
    entities: { entities: st.entities, listings: st.listings, multi: st.multi },
    record,
    backtest: Object.fromEntries(Object.entries(backtest).map(([h, b]) => [h, b.days ? { days: b.days, from: b.from, to: b.to, line: b.line, k: b.k, prior: pick(b.prior), walk: pick(b.walk), rank: pick(b.rank), random: pick(b.random), base: pick(b.base), v1: pick(b.v1), trap: pick(b.trap), rankMiss: pick(b.rankMiss) } : { days: 0, why: b.why || null }])),
    weights: Object.fromEntries(V2.horizons.map((h) => [h, wFor(h).version])),
    note: "Shadow mode: V2 runs beside Radar V1 and changes nothing in it. The backtest measures the order part of the score only (the world part has no history before V2 reads it every day) on today's pool (survivorship).",
  }));
  for (const row of record) {
    if (!row?.v2?.graded) continue;
    const name = row.kind === "g" ? "growth" : row.kind === "a" ? "arrival" : "traps held";
    log.push(`record ${name} ${row.h}d: V2 ${row.v2.hits}/${row.v2.graded}${row.kind === "g" ? ` · ranking ${row.rank.hits}/${row.rank.graded} · chance ${row.random.hits}/${row.random.graded} · spread vs chance ${row.spread?.random ?? "–"} pts` : row.kind === "a" ? ` · median lead ${row.v2.lead ?? "–"} days` : ""}`);
  }
  return { today, log, sealed: (ledger.days || []).some((e) => e.d === today), lock: gate.lock, gate: gate.code, picks: gate.lock ? picks.length : 0, entities: st.entities };
}

/** Gives every pick its leaf in the day's Merkle tree ({ book, i }), by its sealed line. */
export function markLeaves(picks = [], tree) {
  const at = new Map(tree.leaves.map((l, i) => [`${l.book}\n${l.line}`, i]));
  for (const p of picks) {
    const book = `${p.kind}${p.h}`;
    const line = sheetLines([p], book)[0];
    const i = at.get(`${book}\n${line}`);
    if (Number.isInteger(i)) p.leaf = { book, i };
  }
}

/** Puts each graded claim's inclusion proof on it, from its sealed day's texts and salts (counted). */
export function attachProofs(graded = [], ledger = {}, sha) {
  const trees = new Map();
  let n = 0;
  for (const p of graded) {
    if (!p.leaf || !Number.isInteger(p.leaf.i)) continue;
    if (!trees.has(p.d)) {
      const t = ledger.texts?.[p.d]; const salts = ledger.salts?.[p.d];
      let tree = null;
      try { tree = t && Array.isArray(salts) ? treeOf(p.d, t, salts, sha) : null; } catch { tree = null; }
      trees.set(p.d, tree);
    }
    const tree = trees.get(p.d);
    const proof = tree ? proofOf(p.d, tree, p.leaf.i) : null;
    if (proof && proof.book === p.leaf.book) { p.proof = proof; n++; }
  }
  return n;
}

const pick = (x) => (x ? { hits: x.hits, of: x.of, rate: x.rate, ...(x.auc !== undefined ? { auc: r3(x.auc) } : {}), ...(x.duel ? { duel: x.duel } : {}) } : null);

if (import.meta.url === `file://${process.argv[1]}`) {
  const [v1Dir = "v1-state", v2Dir = "v2-state"] = process.argv.slice(2);
  const t0 = Date.now();
  process.on("exit", () => console.log(`radar v2: exited after ${Math.round((Date.now() - t0) / 1000)} s`));
  // The clock check of the input gate applies to the real morning run only (never to a replay of a set day).
  const out = await runV2(v1Dir, v2Dir, { main: process.env.V2_MAIN === "1", today: process.env.V2_TODAY || null, now: process.env.V2_TODAY ? null : Date.now() });
  for (const line of out.log) console.log(`radar v2: ${line}`);
  console.log(`radar v2: done in ${Math.round((Date.now() - t0) / 1000)} s`);
}
