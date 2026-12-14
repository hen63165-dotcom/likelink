// 🚦 The control view's lights (pure; the owner, 14.12: "make the control centre able to know by itself when its
// own data must not be trusted"). One light per area, never one score for all:
//   green  only when the conditions that area needs were verified;
//   yellow when it works with a known limit;
//   red    when something failed;
//   grey   when there is not enough information to say — a missing record is never green and never zero.
// Each light carries its evidence (what was read, and when) and, when one exists, the action it asks for.
// It reads only the control view's own object, so the page and any other reader get the same lights.
const HOUR = 3_600_000;
const light = (id, he, color, state, evidence, action = null, at = null) => ({ id, he, color, state, evidence: evidence.filter(Boolean), action, at });
const ago = (h) => (h === null || h === undefined ? null : `לפני ${h} שעות`);

/** The next expected run of an hourly job at minute `m` (UTC), as an ISO time. */
export function nextAt(minute, now = Date.now()) {
  const d = new Date(now); d.setUTCSeconds(0, 0);
  if (d.getUTCMinutes() >= minute) d.setUTCHours(d.getUTCHours() + 1);
  d.setUTCMinutes(minute);
  return d.toISOString();
}

export function controlLights(view, { now = Date.now() } = {}) {
  const b = view?.backups || {}, h = view?.hunter || {}, m = view?.memory || {};
  const out = [];

  // The report itself: is the summary fresh? Everything else about the backups rests on it.
  const rep = b.report?.state;
  out.push(light("report", "מצב הדיווח", rep === "FRESH" ? "green" : rep === "STALE" ? "red" : "grey", rep || "NOT_REPORTED",
    [rep === "FRESH" ? `הדיווח האחרון ${ago(b.report.ageHours)}` : rep === "STALE" ? `הדיווח האחרון ${ago(b.report.ageHours)}: מערכת הדיווח הפסיקה לעדכן` : "הבית השני עוד לא דיווח: אין על מה להישען"],
    rep === "STALE" ? "לבדוק למה פונקציית הדיווח הפסיקה לרוץ" : rep === "FRESH" ? null : "להפעיל את פונקציית הדיווח במסד", b.report?.at || null));
  const trust = rep === "FRESH";

  // The backup job: did it run, and did copies fail?
  const tick = b.source?.tick, failed = b.copies?.failedLast24h, runs = b.source?.tickRuns;
  const bColor = !trust ? "grey" : tick !== "RUNNING" || (runs && runs.lastStatus && runs.lastStatus !== "succeeded") ? "red" : failed || runs?.failed24h ? "yellow" : "green";
  out.push(light("backup", "מצב הגיבוי", bColor, !trust ? "UNKNOWN" : tick || "UNKNOWN",
    [trust ? `תהליך הגיבוי שאל את המקור לאחרונה ב־${b.source?.askedAt || "חסר מידע"}` : "בלי דיווח עדכני מצב הגיבוי אינו ידוע", trust && runs ? `ריצות ביממה: ${runs.runs24h}, נכשלו: ${runs.failed24h}` : null, trust ? `העתקות שנכשלו ביממה: ${failed ?? "חסר מידע"}` : null, trust ? `קבצים בבית השני: ${b.copies?.files?.length ?? 0}` : null],
    bColor === "red" ? "תהליך הגיבוי הפסיק לרוץ או נכשל: לבדוק את התזמון במסד" : null, b.source?.askedAt || null));

  // The sources: did every listing at the source answer?
  const src = b.source?.state;
  out.push(light("sources", "מצב המקורות", !trust ? "grey" : src === "READ" ? "green" : src === "INCOMPLETE_AT_SOURCE" ? "red" : src === "PARTLY_UNREAD" ? "yellow" : "grey", !trust ? "UNKNOWN" : src || "UNKNOWN",
    trust ? (b.source?.tags || []).map((t) => `${t.tag}: ${t.state === "OK" ? `נקראה, ${t.files} קבצים` : t.state}${t.absent?.length ? ` (חסר: ${t.absent.join(", ")})` : ""}`) : ["בלי דיווח עדכני קריאת המקורות אינה ידועה"],
    src === "INCOMPLETE_AT_SOURCE" ? "קובץ חובה חסר במקור עצמו: לבדוק את המקור לפני הכול" : src === "PARTLY_UNREAD" ? "רשימה במקור נשארה בלי תשובה: הבדיקה חוזרת בשעה הבאה" : null, b.source?.askedAt || null));

  // Completeness: every promised file, against the source.
  const c = b.completeness || {};
  out.push(light("completeness", "שלמות הנתונים", !trust ? "grey" : c.state === "COMPLETE" ? "green" : c.state === "CATCHING_UP" ? "yellow" : c.state === "INCOMPLETE" || c.state === "EMPTY" ? "red" : "grey", !trust ? "UNKNOWN" : c.state || "UNKNOWN",
    [trust && c.expected !== null && c.expected !== undefined ? `${c.copied} מתוך ${c.expected} קבצים שהמקור מבטיח נמצאים בבית השני` : "השלמות אינה ידועה", ...(c.missing || []).map((f) => `חסר: ${f.tag}/${f.name} (${f.why})`), ...(c.onTheWay || []).map((f) => `בדרך: ${f.tag}/${f.name}`)],
    c.state === "INCOMPLETE" ? "קבצים חסרים בבית השני: ההעתקה מנסה שוב כל שעתיים; אם זה נמשך, לבדוק את פונקציית הגיבוי" : c.state === "EMPTY" ? "רשימת הקבצים הצפויים ריקה: זו תקלה במקור או בקריאה שלו" : null, b.report?.at || null));

  // The last restore: proven only by the drill.
  const r = b.restore?.full || {};
  out.push(light("restore", "השחזור האחרון", r.state === "PROVEN" ? "green" : r.state === "PARTIAL" || r.state === "STALE" ? "yellow" : r.state === "FAILED" ? "red" : "grey", r.state || "NOT_PROVEN",
    [r.at ? `שחזור מלא עם פענוח ${ago(r.ageHours)}${r.run ? ` (ריצה ${r.run})` : ""}` : "עוד לא בוצע שחזור מלא שדווח", ...(r.files || []).map((f) => `${f.tag}/${f.name}: ${f.bytesEqualSource ? "זהה למקור" : "שונה מהמקור"}, ${f.opened ? "נפתח עם המפתח" : "נשאר סגור"}`), ...(r.uncovered || []).map((k) => `בלי כיסוי בשחזור האחרון: ${k}`), r.seconds ? `משך השחזור: ${r.seconds} שניות` : null, r.point ? `נקודת המידע האחרונה שממנה אפשר לשחזר: ${r.point}` : null],
    r.state === "FAILED" ? "השחזור האחרון נכשל: להריץ שוב ולבדוק איזה קובץ" : r.state === "STALE" || r.state === "PARTIAL" ? "להריץ את תרגיל השחזור (Actions → Restore drill)" : r.state === "PROVEN" ? null : "להריץ את תרגיל השחזור הראשון", r.at || null));

  // The decision archive: is it in the second home at all?
  const held = (b.copies?.files || []).find((f) => f.name === "decisions.enc");
  const expected = (c.files || []).find((f) => f.name === "decisions.enc");
  out.push(light("archive", "ארכיון ההחלטות", !trust ? "grey" : expected ? (expected.state === "COPIED" ? "green" : expected.state === "PENDING" || expected.state === "IN_FLIGHT" ? "yellow" : "red") : "grey", !trust ? "UNKNOWN" : expected ? expected.state : "NOT_AT_SOURCE_YET",
    [expected ? `במקור: עודכן ${expected.sourceUpdated || "חסר מידע"}` : "הארכיון עוד לא נכתב במקור (הכתיבה הראשונה בריצת הצייד הבאה מהענף הראשי)", held ? `בבית השני: עותק אחרון ${ago(held.ageHours)}` : null],
    null, expected?.copiedAt || null));

  // The hunter's last morning.
  const biz = h.statuses?.BUSINESS_STATUS;
  out.push(light("hunter", "מצב הצייד", h.state !== "REPORTED" ? "grey" : biz === "COMPLETE" ? "green" : biz === "PARTIAL" ? "yellow" : "red", h.state !== "REPORTED" ? h.state || "NOT_REPORTED" : biz,
    h.state === "REPORTED" ? [`יום ${h.day}, דווח ${ago(h.ageHours)}${h.run ? ` (ריצה ${h.run})` : ""}`, `דף המרוץ: ${h.sheet ? "נכתב" : "חסר"}`, `קריאות עולם שעוד חסרות: ${h.worldDue ?? "חסר מידע"}`, `קריאות הזמנות שעוד חסרות: ${h.ordersDue ?? "חסר מידע"}`] : [h.state === "STALE" ? `הדיווח האחרון ${ago(h.ageHours)}` : "הצייד עוד לא דיווח לשרת"],
    h.state === "STALE" ? "הצייד הפסיק לדווח: לבדוק את ריצת הבוקר שלו" : h.state === "REPORTED" && biz !== "COMPLETE" && biz !== "PARTIAL" ? "הבוקר של הצייד לא הושלם: מעבר התאוששות" : null, h.reportedAt || null));

  // The product memory's serving copy.
  out.push(light("memory", "זיכרון המוצרים", m.state === "FRESH" ? "green" : m.state === "STALE" ? "yellow" : m.state === "MISSING" ? "red" : "grey", m.state || "UNKNOWN",
    [m.listings ? `${m.listings} מודעות, מ־${m.firstDay} עד ${m.lastDay}` : "העותק בשרת חסר", m.updatedAt ? `עודכן ${ago(m.ageHours)}` : null], m.state === "MISSING" ? "העותק של זיכרון המוצרים חסר בשרת" : null, m.updatedAt || null));

  const times = [b.report?.at, r.at, h.reportedAt].map((t) => Date.parse(t || "")).filter(Number.isFinite);
  return {
    lights: out,
    lastVerifiedAt: times.length ? new Date(Math.max(...times)).toISOString() : null,
    next: { backup: nextAt(35, now), report: nextAt(50, now) },
    // Stated plainly: grey is "not known", and a grey light is never to be read as fine.
    counts: { green: out.filter((l) => l.color === "green").length, yellow: out.filter((l) => l.color === "yellow").length, red: out.filter((l) => l.color === "red").length, grey: out.filter((l) => l.color === "grey").length },
    actions: out.filter((l) => l.action).map((l) => ({ area: l.he, action: l.action })),
    staleAfterHours: { report: 3, hunter: 30, memory: 30 },
    hour: HOUR,
  };
}
