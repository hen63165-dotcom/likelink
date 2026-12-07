// 🗓️ The weekly report in Hebrew (the owner, 7.12: "תעשה את הכל יחד… ללא שקרים"): once a week, one short page for
// her, built only from the public records the site already serves — the radar's public board and Radar 2's proof
// manifest. Nothing is computed here that the board does not already say: the proven statements and the ones still
// in test come from proven.js (its bars were written before any result), the rest are counts copied as they are.
// A missing record is said as missing, never filled. Read only, pure: no network, no file, no change to any radar.
import { provenFacts } from "./proven.js";

const FREEZE_UNTIL = "2026-12-29";

const num = (x) => (Number.isFinite(x) ? x : null);
const day = (iso) => (typeof iso === "string" && /^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(0, 10) : null);
const dm = (iso) => {
  const d = day(iso);
  return d ? `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}` : null;
};

/** Whole days from `from` to `to` (ISO days), or null. */
export function daysBetween(from, to) {
  const a = day(from), b = day(to);
  if (!a || !b) return null;
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

/** The report's lines (Hebrew), from a public board and (optionally) Radar 2's manifest. */
export function weeklyLines(board, { manifest = null, today = new Date().toISOString() } = {}) {
  const out = [];
  const t = day(today);
  out.push(`# דוח שבועי · ${dm(t) ?? "—"}`);
  out.push("");
  const read = day(board?.at);
  out.push(read ? `נבנה מהקריאה של הרדאר מ־${dm(read)} ומהמניפסט הציבורי של רדאר 2. כל מספר כאן מופיע ברשומות הציבוריות.` : "הלוח הציבורי של הרדאר לא נקרא השבוע, אז אין כאן מספרים שלו.");
  const left = daysBetween(t, FREEZE_UNTIL);
  if (left !== null && left >= 0) out.push(`ההקפאה נמשכת עוד ${left} ימים, עד 29.12. שום כלל לא משתנה עד אז.`);
  out.push("");

  if (board && typeof board === "object") {
    const { proven, testing } = provenFacts(board);
    out.push("## מה כבר מוכח ברשומות");
    if (proven.length) for (const p of proven) out.push(`- ${p.he}`);
    else out.push("- עוד כלום עומד ברף שנכתב מראש.");
    out.push("");
    out.push("## מה עדיין בבדיקה, כמו שהוא");
    if (testing.length) for (const p of testing) out.push(`- ${p.he}`);
    else out.push("- אין קביעות בבדיקה בלוח הזה.");
    out.push("");

    const g = board.callGate;
    if (g && typeof g === "object") {
      out.push("## השער של הבוקר האחרון");
      out.push(`- ${dm(g.d) ?? "—"}: ${num(g.rising) ?? 0} סוגים עולים, ${num(g.called) ?? 0} עברו את כל הבדיקות ונחתמו.`);
      const kept = ["saturated", "world_known", "world_spreading", "buzz", "israel_arrived", "fading", "noise"]
        .map((k) => [k, num(g[k]) ?? 0]).filter(([, n]) => n > 0);
      const he = { saturated: "רווי", world_known: "ידוע בעולם", world_spreading: "מתפשט בעולם", buzz: "באז", israel_arrived: "כבר בישראל", fading: "דועך", noise: "בתוך הרעש" };
      if (kept.length) out.push(`- נשארו בחוץ: ${kept.map(([k, n]) => `${he[k]} ${n}`).join(", ")}.`);
      out.push("");
    }

    const a = Array.isArray(board.anchors?.list) ? board.anchors.list : [];
    const last = a.filter((x) => num(x?.height)).sort((x, y) => (x.d < y.d ? 1 : -1))[0];
    out.push("## נעילה בביטקוין");
    out.push(last ? `- היום האחרון שאומת בתוך בלוק: ${dm(last.d)}, בלוק ${last.height.toLocaleString("en-US")}.` : "- אין השבוע יום שאומת בתוך בלוק ברשומה הציבורית.");
    out.push("");
  }

  if (manifest && typeof manifest === "object") {
    out.push("## רדאר 2");
    const days = num(manifest.unbroken_chain_days);
    const bad = num(manifest.tampered_records_count);
    out.push(`- ימים חתומים ברצף: ${days ?? "—"}. רשומות שנערכו בדיעבד: ${bad ?? "—"}.`);
    const closed = num(manifest.sample_size_closed);
    out.push(closed !== null ? `- תחזיות סגורות: ${closed}. ההשוואה מול מזל נפתחת מ־50 לכל צד.` : "- מספר התחזיות הסגורות חסר במניפסט.");
    out.push("");
  }

  out.push("## מה הלאה");
  out.push("- 10–15.12: הציונים הראשונים של מחקר המבצעים, דו־קרב הכסף ומרוץ המוקדמים. כל תוצאה תוצג כמו שהיא, גם הפסד.");
  out.push("- 29.12: הדוח החתום של המבחן העיוור, לפי הכללים שנכתבו לפני הבוקר הראשון.");
  return out;
}

export function weeklyReport(board, opts) {
  return `${weeklyLines(board, opts).join("\n")}\n`;
}
