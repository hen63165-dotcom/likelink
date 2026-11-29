// 🧪 The live trap check for the static pages (/en): the same pure core as src/lib/v2/trapCheck.js (a test keeps
// them equal), plus a small mount that asks the magic button's existing door and prints the reading. CSP-safe: a
// same-origin module, no inline script, no third party. A measurement of this moment, never a sealed forecast.
export const TELEGRAM = "https://t.me/likelink_deals";

export const TRAP_READINGS = Object.freeze({
  EVERYWHERE: Object.freeze({
    tone: "trap",
    he: "⚠️ סימני מלכודת: כבר בכל מקום",
    en: "⚠️ Trap signs: already everywhere",
    hintHe: "הרבה מוכרים כבר מוכרים אותו והרשתות מדברות עליו. כאן הכניסה מאוחרת.",
    hintEn: "Many sellers already sell it and the networks talk about it. Entering here is late.",
  }),
  BUZZING: Object.freeze({
    tone: "hype",
    he: "🚀 באז שמתחיל",
    en: "🚀 The buzz is starting",
    hintHe: "הרשתות מדברות עליו ועוד יחסית מעט מוכרים. כדאי לראות שהביקוש מחזיק לפני מלאי גדול.",
    hintEn: "The networks talk about it and relatively few sellers have it. Worth seeing demand hold before a big stock.",
  }),
  KNOWN: Object.freeze({
    tone: "saturated",
    he: "🏪 שוק רווי",
    en: "🏪 A saturated market",
    hintHe: "הרבה מוכרים כבר מוכרים אותו, והרשתות שקטות סביבו כרגע.",
    hintEn: "Many sellers already sell it, and the networks are quiet around it right now.",
  }),
  EARLY: Object.freeze({
    tone: "early",
    he: "🌱 מוקדם",
    en: "🌱 Early",
    hintHe: "יש לו קונים, מעט מוכרים, והרשתות עוד שקטות.",
    hintEn: "It has buyers, few sellers, and the networks are still quiet.",
  }),
  QUIET: Object.freeze({
    tone: "quiet",
    he: "🤫 עוד שקט",
    en: "🤫 Still quiet",
    hintHe: "מעט מוכרים, והרשתות שקטות סביבו.",
    hintEn: "Few sellers, and the networks are quiet around it.",
  }),
  MEASURING: Object.freeze({
    tone: "measuring",
    he: "⏳ נמדד עכשיו",
    en: "⏳ Being measured",
    hintHe: "חלק מהמדידה עוד בדרך. בדיקה נוספת בעוד דקה תשלים אותה.",
    hintEn: "Part of the measurement is on its way. Another check in a minute completes it.",
  }),
});

const LINK = /^https?:\/\/[^\s]*aliexpress\.[a-z.]+\/\S*$/i;
const MAX_WORDS = 80;

/** What the visitor typed: an AliExpress link (checked by its item), words (found first), or nothing usable. */
export function inputOf(text) {
  const t = String(text || "").trim();
  if (!t) return { kind: "empty" };
  const link = t.split(/\s+/).find((w) => LINK.test(w));
  if (link) return { kind: "link", url: `/api/store?mode=magic&u=${encodeURIComponent(link)}` };
  if (/^https?:\/\//i.test(t)) return { kind: "other_link" };
  const words = t.replace(/\s+/g, " ").slice(0, MAX_WORDS);
  return { kind: "words", url: `/api/store?mode=magic&q=${encodeURIComponent(words)}` };
}

/** The item a first answer points at (the check's report, or the first item found for the words), else null. */
export function itemOf(answer) {
  const id = String(answer?.report?.item?.id || answer?.items?.[0]?.id || "");
  return /^\d{6,20}$/.test(id) ? id : null;
}

export const hypeUrl = (id) => `/api/store?mode=magic&hype=${encodeURIComponent(id)}`;

/** The reading the page shows for the hype door's answer (a missing or malformed answer reads as being measured). */
export function readingOf(answer) {
  const h = answer?.hype;
  const level = Object.prototype.hasOwnProperty.call(TRAP_READINGS, h?.level) ? h.level : "MEASURING";
  const r = TRAP_READINGS[level];
  return {
    level,
    ...r,
    phrase: typeof h?.phrase === "string" ? h.phrase.slice(0, 80) : null,
    listings: Number.isFinite(h?.listings) ? h.listings : null,
    networks: Array.isArray(h?.buzz) ? h.buzz.filter((x) => typeof x === "string").slice(0, 6) : [],
  };
}

/** Why a check could not finish, in the owner's words (what to do next). */
export function stopOf(answer, input) {
  if (input?.kind === "empty") return { he: "כתבי שם של מוצר או הדביקי קישור מאליאקספרס.", en: "Type a product name or paste an AliExpress link." };
  if (input?.kind === "other_link") return { he: "הבדיקה קוראת קישורים מאליאקספרס. אפשר גם לכתוב את שם המוצר.", en: "The check reads AliExpress links. You can also type the product's name." };
  if (answer?.reason === "rate_limited") return { he: "הרבה בדיקות בדקה האחרונה. אפשר לנסות שוב בעוד דקה.", en: "Many checks in the last minute. Try again in a minute." };
  if (answer?.reason === "no_words") return { he: "המילים האלה חסרות במילון של הבדיקה. נסי שם אחר או הדביקי קישור.", en: "These words are missing from the check's dictionary. Try another name or paste a link." };
  return { he: "החנות עוד מחזירה תשובה. אפשר לנסות שוב בעוד רגע.", en: "The store is still answering. Try again in a moment." };
}

/** The gold envelope's line for the home page, from the pulse's `gold` field (never a product, never a signal). */
export function goldLine(g, dmy = (d) => d) {
  if (!g || typeof g !== "object") return null;
  const area = typeof g.area === "string" && g.area ? g.area : null;
  if (g.state === "open") return { state: "open", he: `מעטפת הזהב של ${dmy(g.d)} פתוחה לבלעדיות · נפתחת לציבור ב־${dmy(g.opens)}`, en: `The gold envelope of ${g.d} is open for exclusivity · it opens to everyone on ${g.opens}`, area };
  if (g.state === "exclusive") return { state: "exclusive", he: `מעטפת הזהב של ${dmy(g.d)} ננעלה בלעדית עד ${dmy(g.until)} · נפתחת לציבור ב־${dmy(g.opens)}`, en: `The gold envelope of ${g.d} is held exclusively until ${g.until} · it opens to everyone on ${g.opens}`, area };
  if (g.state === "opened") return { state: "opened", he: `מעטפת הזהב של ${dmy(g.d)} נפתחה ב־${dmy(g.opens)}, והציון שלה בספר ההוכחות`, en: `The gold envelope of ${g.d} opened on ${g.opens}; its grade is in the proof book`, area };
  if (g.state === "quiet") return { state: "quiet", he: "היום עוד שקט · מעטפת הזהב הבאה נחתמת כשכל הסימנים מסכימים", en: "A quiet day · the next gold envelope is sealed when every signal agrees", area: null };
  if (g.state === "no_lock") return { state: "no_lock", he: "בוקר NO-LOCK: הקלט היה חלקי, ומעטפת הזהב הבאה נחתמת בבוקר שלם", en: "A NO-LOCK morning: the input was partial; the next gold envelope is sealed on a complete morning", area: null };
  return null;
}

const el = (tag, attrs = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  for (const k of kids) n.append(k);
  return n;
};
const getJson = async (url) => {
  const r = await fetch(url, { headers: { accept: "application/json" }, credentials: "same-origin", cache: "no-store" });
  try { return await r.json(); } catch { return null; }
};

/** Mounts the check on every [data-trap-check] box of the page (English on an lang="en" page, else Hebrew). */
export function mountTrapCheck(doc = document) {
  const en = doc.documentElement.lang === "en";
  const T = (he, eng) => (en ? eng : he);
  let gold = null;
  getJson("/api/v2/pulse").then((p) => { gold = goldLine(p?.gold); }).catch(() => {});
  for (const box of doc.querySelectorAll("[data-trap-check]")) {
    const form = box.querySelector("form");
    const input = box.querySelector("input");
    const out = box.querySelector("[data-trap-out]");
    const btn = box.querySelector("button");
    form?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const ask = inputOf(input.value);
      const show = (...kids) => out.replaceChildren(...kids);
      const next = () => {
        const kids = [];
        if (gold) kids.push(el("p", {}, `🥇 ${T(gold.he, gold.en)}`));
        const links = el("p", { class: "trap-links" });
        if (gold?.state === "open") links.append(el("a", { href: "/v2-account#gold" }, T("לפתוח את מעטפת הזהב", "Open the gold envelope")), " · ");
        links.append(el("a", { href: TELEGRAM, rel: "noopener" }, T("עדכוני הבוקר בטלגרם", "Morning updates on Telegram")));
        kids.push(links);
        return kids;
      };
      if (ask.kind !== "link" && ask.kind !== "words") { const s = stopOf(null, ask); show(el("p", {}, T(s.he, s.en))); return; }
      btn.disabled = true;
      btn.textContent = T("בודקת…", "Checking…");
      try {
        const first = await getJson(ask.url);
        const id = itemOf(first);
        if (!id) { const s = stopOf(first, ask); show(el("p", {}, T(s.he, s.en)), ...next()); return; }
        const r = readingOf(await getJson(hypeUrl(id)));
        const facts = el("dl", {});
        if (r.phrase) facts.append(el("dt", {}, T("השם שנבדק", "Name checked")), el("dd", {}, el("bdi", { dir: "ltr" }, r.phrase)));
        if (r.listings !== null) facts.append(el("dt", {}, T("מודעות דומות באליאקספרס", "Similar AliExpress listings")), el("dd", {}, el("bdi", { dir: "ltr" }, new Intl.NumberFormat(en ? "en-US" : "he-IL").format(r.listings))));
        show(el("div", { class: `trap-reading is-${r.tone}` },
          el("p", { class: "trap-level" }, T(r.he, r.en)),
          el("p", {}, T(r.hintHe, r.hintEn)),
          facts,
          el("p", { class: "fine" }, T("זו מדידה של הרגע. התחזיות החתומות, גם אזהרות המלכודת, נמצאות בספר ההוכחות ומקבלות ציון בפומבי.", "This is a measurement of this moment. The sealed forecasts, trap warnings included, are in the proof book and graded in public."))),
        ...next());
      } catch { const s = stopOf(null, ask); show(el("p", {}, T(s.he, s.en))); }
      finally { btn.disabled = false; btn.textContent = T("בדיקה", "Check"); }
    });
  }
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => mountTrapCheck());
  else mountTrapCheck();
}
