// 📖 The public decision record (the owner, 22.12, over an outside review of EXP-008: "a public proof of successes
// and failures, including decisions with no outcome and why"; "a reliability measure per category"). Pure.
// It changes nothing of the experiment: the protocol block of decisionProof.js, the sealed sheets and the judge are
// read as they are. It only says in public, in counts, what the sealed sheets hold and how they were graded:
//   * every sealed morning with its SHA-256 (the same fingerprint the public run log printed that morning), its
//     number of advice lines, and whether its week is still open (PENDING, never counted) or final;
//   * for final mornings, every line counted once by what happened: saved / cost / flat / no reading for a wait,
//     rose / fell / flat / no reading for a deal and for the usual price. Nothing is left out of the count;
//   * the answer of the experiment's own judge (gradeSheets): IN_TEST until the first 20 graded mornings, then the
//     claims as they are, kept either way;
//   * the same counts per shop category, said as MEASURED only from 30 final decisions of that advice in that
//     category, BUILDING below it. A category is the radar's own label for the listing; a listing without one is
//     counted under "uncategorised", never dropped.
// Counts and fingerprints only: never an item number, a price or a name. A simulation on store prices, said as one.
import { DP, gradeSheets, outcomeOf, priceSeries } from "./decisionProof.js";

export const PUB = Object.freeze({ version: "decision-public-1", minCategory: 30 });
const ADVICE = { REAL_LOW: "deal", LOWER: "deal", HIGHER: "wait", SAME: "same" };
const DAY = 86_400_000;
const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const blank = () => ({ wait: { all: 0, saved: 0, cost: 0, flat: 0, noReading: 0 }, deal: { all: 0, rose: 0, fell: 0, flat: 0, noReading: 0 }, same: { all: 0, rose: 0, fell: 0, flat: 0, noReading: 0 } });
const MOVE = { up: "rose", down: "fell", flat: "flat" };

function add(t, advice, o) {
  const s = t[advice];
  s.all += 1;
  if (advice === "wait") s[o.follow === "NO_READING" || !o.follow ? "noReading" : o.follow] += 1;
  else s[MOVE[o.move] || "noReading"] += 1;
}

/** The newest category the memory holds for each listing (pure). */
export function categoryOf(byDay) {
  const out = {};
  for (const d of Object.keys(byDay).sort()) for (const [id, c] of Object.entries(byDay[d]?.c || {})) out[id] = c;
  return out;
}

/** The public record (pure): counts and fingerprints only. */
export function decisionPublic(book = {}, byDay = {}, { now } = {}) {
  const series = priceSeries(byDay);
  const lastDay = Object.keys(byDay).sort().at(-1) || null;
  const cats = categoryOf(byDay);
  const mornings = [], byCat = {}, seen = new Set();
  for (const d of Object.keys(book).sort()) {
    const sheet = book[d] || {}, list = Array.isArray(sheet.list) ? sheet.list : [];
    const row = { day: d, sha256: String(sheet.sha || ""), lines: list.length, state: "PENDING", finalFrom: addDays(d, DP.h + DP.slack), counts: null };
    const t = blank();
    let final = 0;
    for (const a of list) {
      const advice = ADVICE[a.state];
      if (!advice) continue;
      const o = outcomeOf(series[a.id] || [], d, a.price, advice, lastDay);
      if (o.status !== "FINAL") continue;
      final += 1;
      add(t, advice, o);
      // Per category: one decision per listing per advice (its first final morning), like the judge.
      const key = `${a.id}|${advice}`;
      if (seen.has(key)) continue;
      seen.add(key);
      add((byCat[cats[a.id] || "uncategorised"] ||= blank()), advice, o);
    }
    if (final) { row.state = "FINAL"; row.counts = t; }
    mornings.push(row);
  }
  const g = gradeSheets(book, byDay);
  const h = g.halves?.decision || null;
  const categories = Object.entries(byCat).map(([category, c]) => ({
    category, ...c,
    state: { wait: c.wait.all >= PUB.minCategory ? "MEASURED" : "BUILDING", deal: c.deal.all >= PUB.minCategory ? "MEASURED" : "BUILDING" },
  })).sort((a, b) => b.wait.all + b.deal.all - (a.wait.all + a.deal.all) || (a.category < b.category ? -1 : 1));
  return {
    version: PUB.version, experiment: "EXP-008", protocol: DP.decision,
    updatedAt: Number.isFinite(now) ? new Date(now).toISOString() : null, memoryThrough: lastDay,
    rule: { decidesOn: `the first ${DP.minMornings} sealed mornings with a final grade, read once`, windowDays: DP.h, moveShare: DP.move, minCategory: PUB.minCategory },
    sealedMornings: mornings.length, finalMornings: mornings.filter((m) => m.state === "FINAL").length,
    decided: !!g.decided, decidedOn: g.decidedOn || null,
    claims: h?.claims || { WAIT: "IN_TEST", DEAL: "IN_TEST" },
    judged: g.decided && h ? { wait: { all: h.wait.all, saved: h.wait.saved, cost: h.wait.cost, flat: h.wait.flat, noReading: h.wait.noReading, medianSavingPct: h.wait.medianSavingPct }, deal: { all: h.deal.all, read: h.deal.n, rose: h.deal.up, fell: h.deal.down, waitingInsteadCostPct: h.deal.ignoreCostPct }, same: { read: h.same.n, rose: h.same.up, fell: h.same.down } } : null,
    mornings, categories,
    limits: [
      "a simulation on the store's own prices (shekels, shipped to Israel), never purchases by real shoppers",
      "the price only: shipping, coupons, taxes and the chosen variant are outside this record",
      "a wait with no price read in its week is counted as no reading, and as money lost in the judge's worst case",
      "a high price returning to its usual level is what the advice says, never a forecast",
    ],
  };
}

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const dm = (d) => (typeof d === "string" && d.length >= 10 ? `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}.${d.slice(0, 4)}` : "");
const CLAIM_HE = { IN_TEST: "בבדיקה", SUPPORTED: "נתמכת", NOT_SUPPORTED: "נדחתה", TOO_FEW: "מעט מדי החלטות" };
const n = (x) => Number(x || 0).toLocaleString("en-US");

/** The static Hebrew page (pure, no script). Public wording says what IS. */
export function decisionPage(pub) {
  const m = pub?.mornings || [];
  const rows = m.map((r) => `<tr><td>${esc(dm(r.day))}</td><td dir="ltr"><code>${esc(r.sha256.slice(0, 16))}…</code></td><td>${n(r.lines)}</td><td>${r.state === "FINAL" ? "ציון סופי" : `השבוע עוד פתוח · ציון סופי מ־${esc(dm(r.finalFrom))}`}</td><td>${r.counts ? `חסכה ${n(r.counts.wait.saved)} · עלתה יותר ${n(r.counts.wait.cost)} · בלי שינוי ${n(r.counts.wait.flat)} · קריאה חסרה ${n(r.counts.wait.noReading)}` : "—"}</td><td>${r.counts ? `המחיר עלה ${n(r.counts.deal.rose)} · ירד ${n(r.counts.deal.fell)} · בלי שינוי ${n(r.counts.deal.flat)} · קריאה חסרה ${n(r.counts.deal.noReading)}` : "—"}</td></tr>`).join("");
  const cats = (pub?.categories || []).map((c) => `<tr><td dir="ltr">${esc(c.category)}</td><td>${c.state.wait === "MEASURED" ? `חסכה ${n(c.wait.saved)} מתוך ${n(c.wait.all)} · עלתה יותר ${n(c.wait.cost)} · קריאה חסרה ${n(c.wait.noReading)}` : `נבנה: ${n(c.wait.all)} מתוך ${n(pub.rule.minCategory)} החלטות`}</td><td>${c.state.deal === "MEASURED" ? `המחיר עלה ${n(c.deal.rose)} מתוך ${n(c.deal.all)} · ירד ${n(c.deal.fell)} · קריאה חסרה ${n(c.deal.noReading)}` : `נבנה: ${n(c.deal.all)} מתוך ${n(pub.rule.minCategory)} החלטות`}</td></tr>`).join("");
  const status = pub?.decided ? `ההכרעה נקראה פעם אחת, על 20 הבקרים הראשונים עם ציון סופי (עד ${esc(dm(pub.decidedOn))}), ונשמרת כמו שהיא.` : `בבדיקה: ${n(pub?.finalMornings)} מתוך 20 בקרים קיבלו ציון סופי. ההכרעה תיקרא פעם אחת, כשיהיו 20.`;
  const j = pub?.judged;
  return `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>פנקס עצות המחיר · LikeLink</title><meta name="description" content="עצות המחיר של LikeLink נחתמות כל בוקר לפני התוצאה, ומקבלות ציון סופי בפומבי שבוע אחר כך: הצלחות, כישלונות וקריאות חסרות יחד."><style>body{margin:0;background:#fbfbfd;color:#18181b;font:16px/1.7 Heebo,Arial,sans-serif}main{max-width:980px;margin:0 auto;padding:24px max(16px,env(safe-area-inset-right)) 48px max(16px,env(safe-area-inset-left))}h1{font-size:28px;line-height:1.25;margin:0 0 8px}h2{font-size:20px;margin:28px 0 8px}.box{background:#fff;border:1px solid #e4e4e7;padding:14px;margin:12px 0}.wrap{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:14px}th,td{border-bottom:1px solid #e4e4e7;padding:8px;text-align:right;vertical-align:top}code{font-size:12px}small{color:#52525b}</style></head><body><main>
<h1>פנקס עצות המחיר</h1>
<p>כל בוקר האתר נותן לכל מוצר שהוא מודד אחת משלוש עצות מחיר: מבצע אמיתי, אפשר לחכות, או המחיר הרגיל. העצות של אותו בוקר נחתמות בטביעת אצבע (SHA-256) שמודפסת ביומן הריצה הפומבי לפני שהתוצאה ידועה. שבוע אחר כך כל עצה מקבלת ציון סופי אחד, והוא נשאר כמו שהוא.</p>
<div class="box"><strong>${status}</strong><br>טענת ההמתנה: ${CLAIM_HE[pub?.claims?.WAIT] || "בבדיקה"} · טענת המבצע: ${CLAIM_HE[pub?.claims?.DEAL] || "בבדיקה"}<br><small>בקרים חתומים: ${n(pub?.sealedMornings)} · הזיכרון מעודכן עד ${esc(dm(pub?.memoryThrough))}</small></div>
${j ? `<div class="box"><strong>20 הבקרים שהכריעו, החלטה אחת לכל מוצר ועצה:</strong><br>המתנה (${n(j.wait.all)} החלטות): חסכה ${n(j.wait.saved)} · עלתה יותר ${n(j.wait.cost)} · בלי שינוי ${n(j.wait.flat)} · קריאה חסרה ${n(j.wait.noReading)} · חיסכון חציוני ${esc(j.wait.medianSavingPct)}%<br>מבצע (${n(j.deal.all)} החלטות, ${n(j.deal.read)} עם קריאה): המחיר עלה אחרי שבוע ב־${n(j.deal.rose)} · ירד ב־${n(j.deal.fell)} · מחיר ההמתנה במקום הקנייה, חציון: ${esc(j.deal.waitingInsteadCostPct)}%</div>` : ""}
<h2>כל בוקר חתום</h2>
<div class="wrap"><table><thead><tr><th>בוקר</th><th>טביעת אצבע</th><th>עצות</th><th>מצב</th><th>״אפשר לחכות״: מה קרה למי שחיכתה</th><th>״מבצע אמיתי״: מה קרה למחיר אחרי שבוע</th></tr></thead><tbody>${rows || `<tr><td colspan="6">הבוקר החתום הראשון יופיע כאן.</td></tr>`}</tbody></table></div>
<h2>אמינות לפי קטגוריה</h2>
<p><small>קטגוריה מוצגת כמדודה רק מ־${n(pub?.rule?.minCategory)} החלטות עם ציון סופי. מתחת לזה היא נבנית, והמספר שנאסף מוצג כמו שהוא.</small></p>
<div class="wrap"><table><thead><tr><th>קטגוריה</th><th>״אפשר לחכות״</th><th>״מבצע אמיתי״</th></tr></thead><tbody>${cats || `<tr><td colspan="3">הקטגוריות יופיעו עם הציונים הסופיים הראשונים.</td></tr>`}</tbody></table></div>
<h2>מה נמדד כאן, בדיוק</h2>
<ul><li>הדמיה על מחירי החנות עצמה, בשקלים, במשלוח לישראל. חיסכון של קונים אמיתיים נמדד בנפרד, מרגע שיהיו רכישות.</li><li>המחיר בלבד: משלוח, קופונים, מסים וגרסת המוצר נמצאים מחוץ לפנקס הזה.</li><li>עצת המתנה שהשבוע שלה עבר בלי קריאת מחיר נספרת כקריאה חסרה, ובמבחן המחמיר כהפסד.</li><li>מחיר גבוה שחוזר לרגיל הוא מה שהעצה אומרת. זו בדיקה של העצה, ותחזית מחירים נמצאת מחוץ לה.</li><li>הפנקס מציג ספירות וטביעות אצבע בלבד. כל מספר כאן מחושב מהגיליונות החתומים.</li></ul>
<p><small>עודכן: ${esc((pub?.updatedAt || "").slice(0, 16).replace("T", " "))} UTC · <a href="/decisions.json">הנתונים כקובץ</a> · <a href="/audit">כל הקביעות של הרדאר</a></small></p>
</main></body></html>`;
}
