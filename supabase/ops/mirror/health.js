// 🪞 What the second home really holds, judged against the source (pure; the owner, 14.12, over an outside audit:
// "ten files expected, eight arrived, two never started, zero failed copies — and the control view shows a fresh
// report"). A fresh report, a healthy copy job, a complete set and a proven restore are four different things, so
// this answers each apart and none stands in for another:
//   report       is the summary itself fresh?
//   source       did GitHub's own listing of every release answer, and what does it promise?
//   completeness every file the listings promise, by its SHA-256: copied, on its way, or missing — and why
//   copies       the copy job's own failures, and what the second home holds
//   restore      what a restore has actually proven: a read-back of the bytes, and a full restore with the key
// Rules written before any reading:
//   - a listing that did not answer is UNKNOWN, never "nothing to copy";
//   - a listing with none of its files, and a set with no expected file at all, are never a success;
//   - a file that never started is as missing as one that failed;
//   - nothing here is cut to a count: every expected file is judged (a display may page, the check may not).

export const MIRROR_HEALTH = Object.freeze({
  version: "mirror-health-1",
  reportFreshHours: 3, // the report runs every hour
  tickFreshMinutes: 100, // the copy job asks GitHub every hour; older than this, it is not running
  graceHours: 3, // a file GitHub replaced less than this ago is still on its way (listed one hour, copied the next)
  inFlightMinutes: 10, // a copy call answers within 145 s; after this with no result, it did not finish
  oldCopyDays: 14,
  restoreFreshDays: 8, // the full restore drill is weekly
  // What each release must hold at the source. A listing without it is a source problem, never "complete".
  required: Object.freeze({ radar: ["state.enc"], "radar-v2": ["state-v2.enc"], "radar-v3": ["hunter.enc"], "product-memory": ["index.enc"] }),
  tags: Object.freeze(["product-memory", "radar", "radar-v2", "radar-v3"]),
});

const H = 3_600_000;
const ms = (iso) => { const t = Date.parse(iso || ""); return Number.isFinite(t) ? t : null; };
const hoursAgo = (iso, now) => { const t = ms(iso); return t === null ? null : Math.round(((now - t) / H) * 10) / 10; };
const short = (d) => (typeof d === "string" && /^sha256:[0-9a-f]{64}$/.test(d) ? d.slice(7, 19) : null);
const MONTH = /^\d{4}-(0[1-9]|1[0-2])\.enc$/;

/** One expected file's state (pure). */
export function fileState(a, { now, cfg = MIRROR_HEALTH } = {}) {
  if (a?.copy?.ok === true) {
    // The log says copied; the bucket must agree: the manifest and every part there, the bytes at least the file's.
    const st = a.copy.stored;
    if (!st) return "COPIED";
    const parts = Number(a.copy.parts) || 0;
    return st.manifest === true && st.objects >= parts + 1 && st.bytes >= (Number(a.size) || 0) ? "COPIED" : "COPY_LOST";
  }
  const callAge = a?.call?.at ? (now - (ms(a.call.at) ?? now)) / 60_000 : null;
  const copyAt = ms(a?.copy?.at), callAt = ms(a?.call?.at);
  // A failed copy counts until a later call is still in flight.
  if (a?.copy && a.copy.ok !== true && !(callAt !== null && copyAt !== null && callAt > copyAt && callAge <= cfg.inFlightMinutes)) return "COPY_FAILED";
  if (callAge !== null && callAge <= cfg.inFlightMinutes) return "IN_FLIGHT";
  if (callAge !== null) return "CALLED_NOT_FINISHED";
  const age = hoursAgo(a?.updated, now);
  return age !== null && age <= cfg.graceHours ? "PENDING" : "NOT_STARTED";
}

/**
 * The four answers (pure). `status` is what ops_mirror_report() wrote; `restore` what the restore drill reported.
 */
export function mirrorHealth({ status = null, restore = null, now = Date.now(), cfg = MIRROR_HEALTH } = {}) {
  const reportAge = hoursAgo(status?.at, now);
  const report = !status || status.v !== 2 ? { state: "NOT_REPORTED" } : { state: reportAge !== null && reportAge <= cfg.reportFreshHours ? "FRESH" : "STALE", at: status.at, ageHours: reportAge };
  if (report.state === "NOT_REPORTED") {
    return { version: cfg.version, report, source: { state: "UNKNOWN", tags: [] }, completeness: { state: "UNKNOWN", expected: null, copied: null, onTheWay: null, missing: [] }, copies: { state: "UNKNOWN", failedLast24h: null, files: [] }, restore: restoreView(restore, null, now, cfg), attention: ["backups_not_reported: the second home has not reported yet"] };
  }

  const askedMin = status.askedAt ? (now - (ms(status.askedAt) ?? 0)) / 60_000 : null;
  const tick = askedMin === null ? "NEVER_ASKED" : askedMin <= cfg.tickFreshMinutes ? "RUNNING" : "STALE";
  const tickRuns = status.tick && typeof status.tick === "object" ? { last: status.tick.last || null, lastStatus: status.tick.lastStatus || null, runs24h: Number(status.tick.runs24h) || 0, failed24h: Number(status.tick.failed24h) || 0 } : null;
  const byTag = new Map((Array.isArray(status.listings) ? status.listings : []).filter((l) => l && typeof l.tag === "string").map((l) => [l.tag, l]));
  const tags = cfg.tags.map((tag) => {
    const l = byTag.get(tag);
    const assets = Array.isArray(l?.assets) ? l.assets.filter((a) => a && typeof a.name === "string") : [];
    let state = !l ? "NOT_ASKED" : String(l.state || "ERROR");
    const names = new Set(assets.map((a) => a.name));
    const absent = state === "OK" ? (cfg.required[tag] || []).filter((n) => !names.has(n)) : [];
    if (state === "OK" && tag === "product-memory" && !assets.some((a) => MONTH.test(a.name))) absent.push("<month>.enc");
    if (state === "OK" && !assets.length) state = "EMPTY_LISTING";
    else if (state === "OK" && absent.length) state = "MISSING_AT_SOURCE";
    return { tag, state, httpStatus: l?.status ?? null, files: assets.length, absent, assets };
  });
  const unread = tags.filter((t) => !["OK", "EMPTY_LISTING", "MISSING_AT_SOURCE"].includes(t.state));
  const source = { state: tick !== "RUNNING" ? "NOT_READ" : unread.length ? "PARTLY_UNREAD" : tags.some((t) => t.state !== "OK") ? "INCOMPLETE_AT_SOURCE" : "READ", tick, askedAt: status.askedAt || null, tickRuns, tags: tags.map(({ assets, ...t }) => t) };

  // Five different things, never merged (the owner, 14.12): changed and not copied; copied by the log only;
  // copied and seen in the bucket; restored from the bucket, compared and opened; and a file not yet due.
  const restoredDigest = new Map((Array.isArray(restore?.files) ? restore.files : []).filter((f) => f && f.bytesEqualSource === true && f.opened === true && f.checked === true).map((f) => [`${f.tag}/${f.name}`, String(f.digest || "").slice(0, 12)]));
  const levelOf = (tag, a, state) => state !== "COPIED" ? "NOT_COPIED" : restoredDigest.get(`${tag}/${a.name}`) === short(a.digest) ? "RESTORED_AND_COMPARED" : a.copy?.stored ? "COPIED_SEEN_IN_STORAGE" : "COPIED_BY_LOG_ONLY";
  const judged = tags.flatMap((t) => t.assets.map((a) => { const state = a.digest && short(a.digest) ? fileState(a, { now, cfg }) : "NO_DIGEST"; return { tag: t.tag, name: a.name, digest: short(a.digest), size: Number(a.size) || null, sourceUpdated: a.updated || null, copiedAt: a.copy?.ok === true ? a.copy.at || null : null, storedBytes: a.copy?.stored?.bytes ?? null, state, level: levelOf(t.tag, a, state) }; }));
  const copied = judged.filter((f) => f.state === "COPIED");
  const onTheWay = judged.filter((f) => f.state === "PENDING" || f.state === "IN_FLIGHT");
  const missing = judged.filter((f) => !["COPIED", "PENDING", "IN_FLIGHT"].includes(f.state));
  const completenessState = source.state === "NOT_READ" || source.state === "PARTLY_UNREAD" ? "UNKNOWN"
    : !judged.length ? "EMPTY"
    : source.state === "INCOMPLETE_AT_SOURCE" || missing.length ? "INCOMPLETE"
    : onTheWay.length ? "CATCHING_UP" : "COMPLETE";
  const completeness = { state: completenessState, expected: judged.length, copied: copied.length, onTheWay: onTheWay.map(({ tag, name, state }) => ({ tag, name, why: state })), missing: missing.map(({ tag, name, state }) => ({ tag, name, why: state })), files: judged };

  const have = (Array.isArray(status.have) ? status.have : []).filter((f) => f && typeof f.name === "string").map((f) => ({ tag: String(f.tag || ""), name: f.name, digest: short(f.digest), copiedAt: f.at || null, ageHours: hoursAgo(f.at, now), size: Number(f.size) || null }));
  const failed = Number.isSafeInteger(status.failed24h) ? status.failed24h : null;
  const copies = { state: failed === null ? "UNKNOWN" : failed ? "FAILURES" : have.length ? "OK" : "NONE", failedLast24h: failed, files: have };

  const attention = [
    ...(report.state === "STALE" ? [`backups_stale: the second home's last report is older than ${cfg.reportFreshHours} hours`] : []),
    ...(tick !== "RUNNING" ? ["backups_tick_stale: the copy job has not asked the source in the last hour and a half"] : []),
    ...(tickRuns && tickRuns.failed24h ? [`backups_tick_failed: ${tickRuns.failed24h} run(s) of the copy job failed in the last 24 hours`] : []),
    ...unread.map((t) => `backups_source_unread: the source's list of ${t.tag} did not answer (${t.state}${t.httpStatus ? ` ${t.httpStatus}` : ""})`),
    ...tags.filter((t) => t.state === "EMPTY_LISTING").map((t) => `backups_source_empty: the source's list of ${t.tag} holds none of its files`),
    ...tags.filter((t) => t.state === "MISSING_AT_SOURCE").map((t) => `backups_source_missing: ${t.tag} lacks ${t.absent.join(", ")} at the source`),
    ...(tick === "RUNNING" && !unread.length && !judged.length ? ["backups_empty: no file is expected at all; an empty list is not a success"] : []),
    ...missing.map((f) => `backups_missing: ${f.tag}/${f.name} is not in the second home (${f.state})`),
    ...(failed ? ["backups_failed: a copy to the second home failed in the last 24 hours"] : []),
    ...(have.some((f) => f.ageHours !== null && f.ageHours > cfg.oldCopyDays * 24) ? [`backups_old_copy: a file's newest copy is older than ${cfg.oldCopyDays} days`] : []),
  ];
  const rv = restoreView(restore, judged, now, cfg);
  if (rv.full.state !== "PROVEN") attention.push(`restore_${rv.full.state.toLowerCase()}: a full restore with the key is not proven for the current files`);
  return { version: cfg.version, report, source, completeness, copies, restore: { ...rv, readBack: readBackView(status.drills, judged, now) }, attention };
}

/** The byte read-backs the database logged (ops-mirror's own drill): proven only for the digest GitHub lists now. */
function readBackView(drills, judged, now) {
  const rows = (Array.isArray(drills) ? drills : []).filter((d) => d && typeof d.name === "string");
  const cur = new Map((judged || []).map((f) => [`${f.tag}/${f.name}`, f.digest]));
  return rows.map((d) => ({ tag: String(d.tag || ""), name: d.name, ok: d.ok === true, at: d.at || null, ageHours: hoursAgo(d.at, now), currentDigest: d.ok === true && short(d.digest) !== null && short(d.digest) === cur.get(`${d.tag}/${d.name}`) }));
}

/** The full restore (download from the second home, compare with the source, open with the key), as the drill reported it. */
function restoreView(restore, judged, now, cfg) {
  const none = { full: { state: "NOT_PROVEN" }, readBack: [] };
  if (!restore || !Array.isArray(restore.files) || !restore.at) return none;
  const age = hoursAgo(restore.at, now);
  const files = restore.files.filter((f) => f && typeof f.name === "string").map((f) => ({ tag: String(f.tag || ""), name: f.name, digest: typeof f.digest === "string" ? f.digest.slice(0, 12) : null, bytesEqualSource: f.bytesEqualSource === true, opened: f.opened === true, checked: f.checked === true }));
  const allOk = files.length > 0 && files.every((f) => f.bytesEqualSource && f.opened && f.checked);
  // Proven only for what the source lists now: a file replaced since the drill is not covered by it.
  const cur = judged ? new Map(judged.map((f) => [`${f.tag}/${f.name}`, f.digest])) : null;
  const uncovered = cur ? [...cur.keys()].filter((k) => !files.some((f) => `${f.tag}/${f.name}` === k)) : [];
  const state = !allOk ? "FAILED" : age === null || age > cfg.restoreFreshDays * 24 ? "STALE" : uncovered.length ? "PARTIAL" : "PROVEN";
  return { full: { state, at: restore.at, ageHours: age, run: restore.run || null, seconds: restore.seconds ?? null, point: restore.point || null, memory: restore.memory || null, files, uncovered, note: "PROVEN covers the files' versions at the time of the drill; the radars replace their files every morning" }, readBack: [] };
}

/** What a restore drill may report (pure): the cleaned record, or null. */
export function cleanRestoreStatus(body, { now = Date.now() } = {}) {
  if (!body || typeof body !== "object" || !Array.isArray(body.files) || !body.files.length || body.files.length > 400) return null;
  const files = [];
  for (const f of body.files) {
    if (!f || !/^[a-z0-9-]{2,30}$/.test(String(f.tag || "")) || !/^[A-Za-z0-9._-]{3,60}$/.test(String(f.name || "")) || !/^[0-9a-f]{12,64}$/.test(String(f.digest || ""))) return null;
    files.push({ tag: f.tag, name: f.name, digest: String(f.digest).slice(0, 12), bytesEqualSource: f.bytesEqualSource === true, opened: f.opened === true, checked: f.checked === true });
  }
  const n = (v) => (Number.isSafeInteger(v) && v >= 0 && v < 1e9 ? v : null);
  const day = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || "")) ? v : null);
  const mem = body.memory && typeof body.memory === "object" ? { days: n(body.memory.days), readings: n(body.memory.readings), firstDay: day(body.memory.firstDay), lastDay: day(body.memory.lastDay), gaps: n(body.memory.gaps) } : null;
  return { at: new Date(now).toISOString(), run: /^\d{6,14}$/.test(String(body.run || "")) ? String(body.run) : null, seconds: n(body.seconds), point: Number.isFinite(Date.parse(body.point || "")) ? new Date(Date.parse(body.point)).toISOString() : null, memory: mem, files };
}
