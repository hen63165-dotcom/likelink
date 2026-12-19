// 🛟 The hunter's state guard on the runner (13.12): the encrypted history is never replaced by an empty one,
// never by a run that read another copy, and a run's business result is said apart from its technical one.
//   fetch <out>      download hunter.enc from the radar-v3 release, checked against GitHub's size and SHA-256
//   unchanged <out>  the release still holds the file this run read (else exit 1: nothing is uploaded)
//   complete <out>   exit 0 when business.json says the morning is complete
//   report <out>     the business result as a log line, a warning annotation and the run's summary
import { createHash } from "node:crypto";
import { appendFileSync, copyFileSync, existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const STATE = "hunter.enc";
const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");

/** GitHub's record of the release's hunter.enc: { id, size, digest } | null when the release holds none. Throws when unreadable. */
export async function assetOf({ repo, token, fetchImpl = globalThis.fetch, tag = "radar-v3", name = STATE }) {
  const r = await fetchImpl(`https://api.github.com/repos/${repo}/releases/tags/${tag}`, { headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json" } });
  if (r.status === 404) return null;
  if (r.status !== 200) throw new Error(`release unreadable: HTTP_${r.status}`);
  const a = ((await r.json()).assets || []).find((x) => x.name === name);
  return a ? { id: a.id, size: a.size, digest: a.digest || null, updated: a.updated_at || null } : null;
}

/** The checks on a downloaded copy: null when it is the recorded file, else the reason. */
export function copyProblem(buf, meta) {
  if (!buf || !buf.length) return "EMPTY_FILE";
  if (Number.isFinite(meta?.size) && buf.length !== meta.size) return "SIZE_MISMATCH";
  if (meta?.digest && meta.digest !== `sha256:${sha256(buf)}`) return "SHA256_MISMATCH";
  return null;
}

export async function fetchState(out, { repo, token, fetchImpl = globalThis.fetch, log = console.log }) {
  const meta = await assetOf({ repo, token, fetchImpl });
  if (!meta) { log("hunter: no state of its own yet (the release holds no hunter.enc)"); writeFileSync(join(out, "source.json"), JSON.stringify({ none: true })); return { none: true }; }
  let why = "NETWORK_ERROR";
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetchImpl(`https://api.github.com/repos/${repo}/releases/assets/${meta.id}`, { headers: { authorization: `Bearer ${token}`, accept: "application/octet-stream" } });
      if (r.status !== 200) { why = `HTTP_${r.status}`; continue; }
      const buf = Buffer.from(await r.arrayBuffer());
      why = copyProblem(buf, meta);
      if (!why) {
        writeFileSync(join(out, STATE), buf);
        writeFileSync(join(out, "hunter.prev.enc"), buf);
        writeFileSync(join(out, "source.json"), JSON.stringify({ id: meta.id, size: meta.size, digest: meta.digest, sha256: sha256(buf) }));
        log(`hunter: its own state read whole: ${buf.length} bytes · sha256 ${sha256(buf).slice(0, 16)}… · matches GitHub's record`);
        return { ok: true, ...meta };
      }
    } catch { why = "NETWORK_ERROR"; }
  }
  throw new Error(`the hunter's existing state could not be read whole (${why}): the run stops, nothing is written in its place`);
}

export async function unchanged(out, { repo, token, fetchImpl = globalThis.fetch, log = console.log }) {
  const src = JSON.parse(readFileSync(join(out, "source.json"), "utf8"));
  const now = await assetOf({ repo, token, fetchImpl });
  if (src.none && !now) return true;
  if (src.none || !now || now.id !== src.id || (src.digest && now.digest !== src.digest)) throw new Error("the release's hunter.enc is another file than the one this run read: nothing is uploaded over it");
  log("hunter: the release still holds the file this run read");
  return true;
}

export const businessIn = (out) => { try { return JSON.parse(readFileSync(join(out, "business.json"), "utf8")); } catch { return null; } };
/**
 * The run's result as eight separate statuses (14.12), each from the counts the run wrote: a green run is not a
 * complete morning, a written sheet is not full coverage, and a fingerprint made is not a timestamp confirmed.
 * COMPLETE / PARTIAL / INCOMPLETE / BLOCKED / UNKNOWN; nothing here changes what counts as complete for the pass.
 */
export function statusOf(b) {
  if (!b) return { TECHNICAL_STATUS: "UNKNOWN", FORECAST_SHEET_STATUS: "UNKNOWN", ORDERS_COVERAGE: "UNKNOWN", WORLD_COVERAGE: "UNKNOWN", SOURCE_HEALTH: "UNKNOWN", SIGNATURE_STATUS: "UNKNOWN", DATA_COMPLETENESS: "UNKNOWN", BUSINESS_STATUS: "UNKNOWN", missing: ["the run wrote no result file"] };
  const failed = Object.values(b.box?.codes || {}).reduce((a, n) => a + (Number(n) || 0), 0);
  const refused = Object.values(b.store?.refused || {}).reduce((a, n) => a + (Number(n) || 0), 0);
  const blocked = Number(b.box?.codes?.SOURCE_NOT_PERMITTED) > 0;
  const sheet = b.sheet ? "COMPLETE" : blocked ? "BLOCKED" : "INCOMPLETE";
  const orders = Number(b.ordersDue) > 0 ? "PARTIAL" : "COMPLETE";
  const world = Number(b.worldDue) > 0 || Number(b.birthsDue) > 0 ? "INCOMPLETE" : "COMPLETE";
  const source = blocked ? "BLOCKED" : failed || refused ? "PARTIAL" : "COMPLETE";
  const missing = [
    ...(b.sheet ? [] : ["today's race sheet"]),
    ...(Number(b.ordersDue) > 0 ? [`${b.ordersDue} order reading(s) due`] : []),
    ...(Number(b.worldDue) > 0 ? [`${b.worldDue} world grade(s) due`] : []),
    ...(Number(b.birthsDue) > 0 ? [`${b.birthsDue} births' world reading(s) due`] : []),
    ...(Number(b.sparksLeft) > 0 ? [`${b.sparksLeft} spark seed(s) left for a later pass`] : []),
  ];
  const data = missing.length === 0 ? "COMPLETE" : b.sheet && world === "COMPLETE" ? "PARTIAL" : "INCOMPLETE";
  return {
    TECHNICAL_STATUS: "COMPLETE", // the run reached its result file
    FORECAST_SHEET_STATUS: sheet,
    ORDERS_COVERAGE: orders,
    WORLD_COVERAGE: world,
    SOURCE_HEALTH: source,
    // The sheet's fingerprint is printed when it is written; a calendar's answer and a block's confirmation
    // are read by other steps, so this run can say only that much.
    SIGNATURE_STATUS: b.sheet ? "HASH_CREATED" : "NO_SHEET",
    DATA_COMPLETENESS: data,
    BUSINESS_STATUS: !b.complete ? (blocked && !b.sheet ? "BLOCKED" : "INCOMPLETE") : missing.length ? "PARTIAL" : "COMPLETE",
    missing,
  };
}
export const statusLine = (b) => { const s = statusOf(b); return `hunter statuses: ${Object.entries(s).filter(([k]) => k !== "missing").map(([k, v]) => `${k} ${v}`).join(" · ")}${s.missing.length ? ` · missing: ${s.missing.join(", ")}` : ""}`; };

export function businessText(b, first = null) {
  if (!b) return { ok: false, line: "hunter business result: UNKNOWN (the run wrote no result file)" };
  const codes = (o) => Object.entries(o || {}).map(([k, v]) => `${k} ${v}`).join(", ") || "0";
  // ONE word for the business result everywhere (14.12, an outside audit: the same run said "COMPLETE" on one
  // line and BUSINESS_STATUS PARTIAL on the next). The word is statusOf's BUSINESS_STATUS. Whether a second pass is
  // needed is another question (`complete`: the sheet and the world's grades, which a pass can still complete) and
  // is said apart, in its own words, at the end of the line.
  const line = `hunter business result ${b.day}: ${statusOf(b).BUSINESS_STATUS} · race sheet ${b.sheet ? "written" : "NOT written"} · race world grades still due ${b.worldDue} · births' world readings still due ${b.birthsDue} · race orders still due ${b.ordersDue} · spark seeds left ${b.sparksLeft ?? 0} · suggestion host: asked ${b.box?.asked ?? 0}, answered ${b.box?.answered ?? 0}, failed ${codes(b.box?.codes)} · store: answered ${b.store?.answered ?? 0}, empty ${b.store?.empty ?? 0}, refused ${codes(b.store?.refused)}${first ? ` · the first pass was ${first.complete ? "complete" : "incomplete"} (sheet ${first.sheet ? "written" : "not written"}, world grades due ${first.worldDue}): ${b.complete ? "recovered by the second pass" : "not recovered"}` : ""} · second pass ${b.complete ? "not needed" : "needed"}`;
  return { ok: b.complete === true, line, status: statusOf(b) };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [cmd, out] = process.argv.slice(2);
  const ctx = { repo: process.env.GITHUB_REPOSITORY, token: process.env.GH_TOKEN || process.env.GITHUB_TOKEN };
  try {
    if (cmd === "fetch") await fetchState(out, ctx);
    else if (cmd === "unchanged") await unchanged(out, ctx);
    else if (cmd === "complete") process.exit(businessIn(out)?.complete === true ? 0 : 1);
    else if (cmd === "report") {
      let first = null;
      try { first = JSON.parse(readFileSync(join(out, "business-first.json"), "utf8")); } catch { /* one pass */ }
      const t = businessText(businessIn(out), first);
      console.log(t.line);
      const b = businessIn(out);
      const st = statusOf(b);
      console.log(statusLine(b));
      const full = st.BUSINESS_STATUS === "COMPLETE";
      if (!full) console.log(`::${t.ok ? "notice" : "warning"} title=Hunter business result ${st.BUSINESS_STATUS}::${t.line} · ${statusLine(b)}`);
      if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### ${full ? "🟢" : t.ok ? "🟡" : "🔴"} ${t.line}\n\n${statusLine(b)}\n`);
    } else if (cmd === "post") {
      // The owner's control view (the site's server): the eight statuses and a few counts, never a name. Main only
      // (the workflow's own condition); a refusal or an outage is a log line and changes nothing of the run.
      const b = businessIn(out);
      const url = process.env.HUNTER_STATUS_URL, secret = process.env.AUTOPILOT_SECRET;
      if (!b || !url || !secret) { console.log("hunter status: not sent (no result file, address or secret)"); }
      else {
        const { missing, ...statuses } = statusOf(b);
        const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${secret}` }, body: JSON.stringify({ day: b.day, statuses, sheet: b.sheet === true, ordersDue: b.ordersDue, worldDue: b.worldDue, birthsDue: b.birthsDue, box: { asked: b.box?.asked, answered: b.box?.answered }, run: process.env.GITHUB_RUN_ID, event: process.env.GITHUB_EVENT_NAME }), signal: AbortSignal.timeout(20_000) });
        console.log(`hunter status: sent to the control view (${res.status})`);
      }
    } else throw new Error("unknown command");
  } catch (e) { console.log(`::error title=Hunter state guard::${e.message}`); process.exit(1); }
}
