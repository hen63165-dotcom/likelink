// The live trap check for the static pages (/en): the same pure core as src/lib/v2/trapCheck.js (a test keeps
// them equal), plus a small mount that asks the magic button's existing door and prints the reading. CSP-safe: a
// same-origin module, no inline script, no third party. A measurement of this moment, never a sealed forecast.
export const TELEGRAM = "https://t.me/likelink_deals";

export const TRAP_READINGS = Object.freeze({
  EVERYWHERE: Object.freeze({
    tone: "trap",
    he: "כולם כבר מוכרים אותו",
    en: "Everyone sells it already",
    hintHe: "הרבה מוכרים כבר מוכרים אותו והרשתות מדברות עליו. כאן הכניסה מאוחרת.",
    hintEn: "Many sellers already sell it and the networks talk about it. Entering here is late.",
  }),
  BUZZING: Object.freeze({
    tone: "hype",
    he: "מוצר בעלייה",
    en: "A product on the rise",
    hintHe: "יש עניין ראשוני ועוד יחסית מעט מוכרים. מומלץ לעקוב לפני הזמנת מלאי.",
    hintEn: "Early interest and relatively few sellers. Worth watching before you order stock.",
  }),
  KNOWN: Object.freeze({
    tone: "saturated",
    he: "השוק כבר צפוף",
    en: "The market is already crowded",
    hintHe: "הרבה מוכרים כבר מוכרים אותו, וקשה לבלוט.",
    hintEn: "Many sellers already sell it, and standing out is hard.",
  }),
  EARLY: Object.freeze({
    tone: "early",
    he: "יש מקום להיכנס",
    en: "Room to enter",
    hintHe: "יש קונים ומעט מוכרים, והרשתות עוד שקטות.",
    hintEn: "There are buyers, few sellers, and the networks are still quiet.",
  }),
  QUIET: Object.freeze({
    tone: "quiet",
    he: "עוד מוקדם",
    en: "Still early",
    hintHe: "מעט קונים ומעט מוכרים בינתיים.",
    hintEn: "Few buyers and few sellers so far.",
  }),
  MEASURING: Object.freeze({
    tone: "measuring",
    he: "הבדיקה נמשכת",
    en: "Still checking",
    hintHe: "חלק מהבדיקה עוד בדרך. נסו שוב בעוד דקה.",
    hintEn: "Part of the check is on its way. Try again in a minute.",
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

// The traffic light (the owner, 30.11: "a clear coloured mark, one everyday sentence, one next step"): each measured
// level → green / yellow / red (grey while measuring) and the bottom line in plain words. Measured now, never a forecast.
export const LIGHTS = Object.freeze({
  EARLY: Object.freeze({ light: "green", he: "יש קונים ומעט מוכרים, והרשתות עוד שקטות.", en: "There are buyers, few sellers, and the networks are still quiet." }),
  QUIET: Object.freeze({ light: "yellow", he: "עוד מוקדם: מעט קונים ומעט מוכרים, כדאי לעקוב לפני שמזמינים מלאי.", en: "Still early: few buyers and few sellers, worth watching before you order stock." }),
  BUZZING: Object.freeze({ light: "yellow", he: "מוצר בעלייה: יש עניין ראשוני, מומלץ לעקוב לפני הזמנת מלאי.", en: "A product on the rise: early interest, worth watching before you order stock." }),
  KNOWN: Object.freeze({ light: "red", he: "הרבה מוכרים כבר מוכרים אותו, וקשה לבלוט.", en: "Many sellers already sell it, and standing out is hard." }),
  EVERYWHERE: Object.freeze({ light: "red", he: "כולם כבר מוכרים ומדברים עליו: הכניסה כאן מאוחרת.", en: "Everyone already sells it and talks about it: entering here is late." }),
  MEASURING: Object.freeze({ light: "grey", he: "הבדיקה עוד נמשכת. נסו שוב בעוד דקה.", en: "The check is still running. Try again in a minute." }),
});
export const LIGHT_NAMES = Object.freeze({ green: ["יש מקום להיכנס", "Room to enter"], yellow: ["כדאי לעקוב", "Worth watching"], red: ["השוק כבר צפוף", "The market is crowded"], grey: ["בבדיקה", "Checking"] });

/** The light for a reading (a level the table lacks reads as measuring). */
export const lightOf = (level) => LIGHTS[Object.prototype.hasOwnProperty.call(LIGHTS, level) ? level : "MEASURING"];

/** "Try a live example": a real listing on the site's own shelf, checked live like any other link. */
export const EXAMPLE_LINK = "https://www.aliexpress.com/item/1005007382224504.html";

/**
 * The quick-tap samples under the check (the owner, 30.11: "three small real product pictures; a tap runs the
 * live check"): real listings on the site's own shelf, each with a picture the site ships itself (the seller's
 * own photo or video frame; never a picture made by us), checked live like any pasted link.
 */
export const SAMPLES = Object.freeze([
  Object.freeze({ item: "1005004921269497", from: "p-live-03", img: "/samples/p-live-03.jpg", he: "צמיד טניס", en: "Tennis bracelet" }),
  Object.freeze({ item: "1005009615326128", from: "p-live-04", img: "/samples/p-live-04.jpg", he: "שרשרת יד", en: "Hand chain" }),
  Object.freeze({ item: "1005007011405828", from: "ae-1005007011405828", img: "/samples/ae-1005007011405828.jpg", he: "מרסס שמן", en: "Oil sprayer" }),
]);
export const sampleLink = (item) => `https://www.aliexpress.com/item/${item}.html`;

/** The one next step after a reading: the full check of the same item on the magic button. */
export const nextStepUrl = (id) => (/^\d{6,20}$/.test(String(id || "")) ? `/magic?u=${encodeURIComponent(`https://www.aliexpress.com/item/${id}.html`)}` : "/magic");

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

/** The trust line from the public board (the same rule as src/lib/v2Home.js trustLine; a test keeps them equal). */
export function trustItems(board, now = Date.now()) {
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(new Date(now));
  const ago = (d) => Math.floor((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${d}T00:00:00Z`)) / 86_400_000);
  const items = [];
  const a = Array.isArray(board?.anchors?.list) ? board.anchors.list.find((x) => iso.test(String(x?.d)) && Number(x?.height) > 0) : null;
  if (a && ago(a.d) <= 4) items.push({ id: "bitcoin", he: "מאומת יומית בביטקוין", en: "Verified daily in Bitcoin" });
  const kept = Number(board?.receipt?.sources?.aliexpress?.kept);
  const d = String(board?.receipt?.finished || board?.at || "").slice(0, 10);
  if (Number.isFinite(kept) && kept >= 1000 && iso.test(d) && ago(d) <= 3) {
    const n = new Intl.NumberFormat("en-US").format(Math.floor(kept / 1000) * 1000);
    items.push({ id: "tracked", he: `\u2066${n}+\u2069 מוצרים במעקב יומי`, en: `${n}+ products tracked daily` });
  }
  if (!items.length) items.push({ id: "live", he: "בדיקה חיה, תוך שניות", en: "A live check, in seconds" });
  return items;
}

/** Mounts the check on every [data-trap-check] box of the page (English on an lang="en" page, else Hebrew). */
export function mountTrapCheck(doc = document) {
  const en = doc.documentElement.lang === "en";
  const T = (he, eng) => (en ? eng : he);
  // A page that imports only the helpers (the account page) asks nothing.
  if (!doc.querySelector("[data-trap-check], [data-trust]")) return;
  let gold = null;
  getJson("/api/v2/pulse").then((p) => { gold = goldLine(p?.gold); }).catch(() => {});
  getJson("/radar/board.json").then((b) => {
    for (const t of doc.querySelectorAll("[data-trust-text]")) t.textContent = trustItems(b).map((x) => T(x.he, x.en)).join(" · ");
  }).catch(() => {});
  for (const box of doc.querySelectorAll("[data-trap-check]")) {
    const form = box.querySelector("form");
    const input = box.querySelector("input");
    const out = box.querySelector("[data-trap-out]");
    const btn = box.querySelector("button[type=submit]");
    const show = (...kids) => out.replaceChildren(...kids);
    const next = () => {
      const links = el("p", { class: "trap-links" });
      if (gold) links.append(`${T(gold.he, gold.en)} · `);
      if (gold?.state === "open") links.append(el("a", { href: "/v2-account#gold" }, T("לפתוח את מעטפת הזהב", "Open the gold envelope")), " · ");
      links.append(el("a", { href: TELEGRAM, rel: "noopener" }, T("עדכוני הבוקר בטלגרם", "Morning updates on Telegram")));
      return links;
    };
    const run = async (value) => {
      const ask = inputOf(value);
      if (ask.kind !== "link" && ask.kind !== "words") { const s = stopOf(null, ask); show(el("p", {}, T(s.he, s.en))); return; }
      btn.disabled = true;
      btn.textContent = T("בודקת…", "Checking…");
      try {
        const first = await getJson(ask.url);
        const id = itemOf(first);
        if (!id) { const s = stopOf(first, ask); show(el("p", {}, T(s.he, s.en)), next()); return; }
        const r = readingOf(await getJson(hypeUrl(id)));
        const light = lightOf(r.level);
        const meta = `${r.phrase ? `${r.phrase} · ` : ""}${r.listings !== null ? T(`${new Intl.NumberFormat("he-IL").format(r.listings)} מודעות דומות באליאקספרס · נבדק עכשיו`, `${new Intl.NumberFormat("en-US").format(r.listings)} similar AliExpress listings · checked now`) : T("נבדק עכשיו", "Checked now")}`;
        show(el("div", { class: `light is-${light.light}` },
          el("span", { class: "verdict" }, el("span", { class: "dot", "aria-hidden": "true" }), T(LIGHT_NAMES[light.light][0], LIGHT_NAMES[light.light][1])),
          el("p", { class: "light-line" }, T(light.he, light.en)),
          el("p", { class: "light-meta" }, meta),
          el("a", { class: "next", href: nextStepUrl(id) }, T("לבדיקה המלאה", "See the full check"))),
        next());
      } catch { const s = stopOf(null, ask); show(el("p", {}, T(s.he, s.en))); }
      finally { btn.disabled = false; btn.textContent = T("בדיקה", "Check"); }
    };
    form?.addEventListener("submit", (e) => { e.preventDefault(); run(input.value); });
    box.querySelector("[data-paste]")?.addEventListener("click", async () => {
      try { const t = await navigator.clipboard.readText(); if (t) { input.value = t.slice(0, 600); run(t); return; } } catch { /* the visitor pastes herself */ }
      input.focus();
    });
    box.querySelector("[data-example]")?.addEventListener("click", () => { input.value = EXAMPLE_LINK; run(EXAMPLE_LINK); });
    for (const b of box.querySelectorAll("[data-sample]")) {
      b.addEventListener("click", () => {
        const s = SAMPLES.find((x) => x.item === b.getAttribute("data-sample"));
        if (!s) return;
        for (const o of box.querySelectorAll("[data-sample]")) o.setAttribute("aria-pressed", String(o === b));
        input.value = sampleLink(s.item);
        run(input.value);
      });
    }
  }
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => mountTrapCheck());
  else mountTrapCheck();
}
