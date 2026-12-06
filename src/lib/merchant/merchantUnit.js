// 🧮 The merchant unit (the owner, 6.12, over an AutoDS ad: "take its method, fit it to the radar like a glove,
// upgraded, professional, verified, in one click"). AutoDS's loop is find → import → price by a rule → watch the
// supplier. The radar already finds (sealed in advance, graded in public) and records every price every morning; this
// unit adds the rest, exact and checkable:
//   • the price, solved from the merchant's own costs instead of a multiplier: the price at which her target margin
//     holds after VAT, payment fees, shipping and the ad cost of one sale, rounded up to a price ending in .90; with it
//     the profit of one sale and the most she can pay for an ad per sale before she loses money (the break-even ad
//     cost). A multiplier ignores the ads, which is where dropshipping margins go; the unit prints both side by side;
//   • the store file, in one click: Shopify's own product CSV (the column names of Shopify's help page, read 6.12)
//     and Wix's (radarExport.js), the product imported as a draft and hidden, the cost per item filled in, the SKU
//     traceable to the item the radar measured, the seller's own title and photos, and never a "before" price;
//   • the radar's timing beside the numbers: the kind's stage and the market's state as the radar measured them.
// Every number is the store's, the radar's or the merchant's own; the unit invents none (zero for anything she has
// not entered, and it says so). Pure: no network, no storage.
import { WIX_COLUMNS, csvCell, wixRow } from "../growth/radarExport.js";
import { SATURATION } from "../growth/saturation.js";

export const VAT_IL = 18; // Israel's VAT rate from 1.1.2025
export const DEFAULTS = Object.freeze({ marginPct: 30, feePct: 0, fixedFee: 0, shipping: 0, adPerSale: 0, vat: false });
const round2 = (x) => Math.round(x * 100) / 100;
const fin = (x, d = 0) => (Number.isFinite(Number(x)) && Number(x) >= 0 ? Number(x) : d);

/** The smallest price ending in .90 that is at least `p`. */
export function endingNinety(p) {
  if (!(p > 0)) return null;
  return round2(Math.ceil(round2(p) - 0.9 - 1e-9) + 0.9);
}

/** Profit of one sale at price `price` (VAT included in the price when `vatPct` > 0). */
export function saleProfit(price, { cost, shipping = 0, feePct = 0, fixedFee = 0, adPerSale = 0, vatPct = 0 }) {
  const net = price / (1 + vatPct / 100);
  const fees = (feePct / 100) * price + fixedFee;
  const beforeAds = net - cost - shipping - fees;
  const profit = beforeAds - adPerSale;
  return { net: round2(net), fees: round2(fees), profit: round2(profit), marginPct: net > 0 ? Math.round((1000 * profit) / net) / 10 : null, breakEvenAd: round2(beforeAds) };
}

/**
 * The price that keeps the target margin (on the revenue after VAT) once every cost is paid:
 *   price = (cost + shipping + fixedFee + adPerSale) / ((1 − margin) / (1 + VAT) − feePct)
 * then rounded up to .90. → { ok, exact, price, ...saleProfit } | { ok: false, reason }
 */
export function planPrice(input = {}) {
  const cost = Number(input.cost);
  if (!(cost > 0)) return { ok: false, reason: "no_cost" };
  const shipping = fin(input.shipping);
  const feePct = fin(input.feePct);
  const fixedFee = fin(input.fixedFee);
  const adPerSale = fin(input.adPerSale);
  const vatPct = input.vat ? VAT_IL : fin(input.vatPct);
  const m = fin(input.marginPct, DEFAULTS.marginPct) / 100;
  const denom = (1 - m) / (1 + vatPct / 100) - feePct / 100;
  if (!(m < 1) || !(denom > 0)) return { ok: false, reason: "margin_unreachable" };
  const exact = (cost + shipping + fixedFee + adPerSale) / denom;
  const price = endingNinety(exact);
  return { ok: true, exact: round2(exact), price, ...saleProfit(price, { cost, shipping, feePct, fixedFee, adPerSale, vatPct }) };
}

/** A multiplier's price (the common pricing rule) and what one sale really leaves at it. */
export function markupPrice(input = {}, times = 2) {
  const cost = Number(input.cost);
  if (!(cost > 0) || !(times > 0)) return null;
  const vatPct = input.vat ? VAT_IL : fin(input.vatPct);
  const price = endingNinety(cost * times);
  return { times, price, ...saleProfit(price, { cost, shipping: fin(input.shipping), feePct: fin(input.feePct), fixedFee: fin(input.fixedFee), adPerSale: fin(input.adPerSale), vatPct }) };
}

// Shopify's product CSV columns, as named on Shopify's help page ("Using CSV files to import and export products",
// read 6.12.2026); only the ones a single product needs, in Shopify's own order.
export const SHOPIFY_COLUMNS = Object.freeze([
  "Title", "URL handle", "Description", "Vendor", "Type", "Tags", "Published on online store", "Status", "SKU",
  "Option1 name", "Option1 value", "Price", "Cost per item", "Requires shipping", "Product image URL", "Image position", "Image alt text",
]);
const ITEM = /^\d{6,20}$/;
const IMG = /^https:\/\/[a-z0-9.-]*(alicdn\.com|aliexpress-media\.com|aliexpress\.com)\//i;

/** A product the files can carry: an item number, a title, the store's shekel price and a price to sell at. */
export function importable(p) {
  return Boolean(p && ITEM.test(String(p.id || "")) && String(p.title || "").trim() && p.cost > 0 && p.price > 0);
}

/** Shopify's file: one row per product (draft, hidden), then one row per extra photo. */
export function shopifyCsv(products = []) {
  const rows = [];
  for (const p of (Array.isArray(products) ? products : []).filter(importable).slice(0, 200)) {
    const handle = `radar-${p.id}`;
    const title = String(p.title).replace(/\s+/g, " ").trim().slice(0, 255);
    const images = [...new Set([p.image, ...(Array.isArray(p.images) ? p.images : [])].filter((u) => typeof u === "string" && IMG.test(u)))].slice(0, 10);
    const first = Object.fromEntries(SHOPIFY_COLUMNS.map((c) => [c, ""]));
    Object.assign(first, {
      Title: title, "URL handle": handle, Description: title, Vendor: "", Type: String(p.kind || ""), Tags: "LikeLink Radar",
      "Published on online store": "false", Status: "draft", SKU: `AE-${p.id}`, "Option1 name": "Title", "Option1 value": "Default Title",
      Price: p.price.toFixed(2), "Cost per item": round2(p.cost).toFixed(2), "Requires shipping": "true",
      "Product image URL": images[0] || "", "Image position": images[0] ? "1" : "", "Image alt text": images[0] ? title.slice(0, 120) : "",
    });
    rows.push(first);
    images.slice(1).forEach((u, i) => rows.push({ ...Object.fromEntries(SHOPIFY_COLUMNS.map((c) => [c, ""])), "URL handle": handle, "Product image URL": u, "Image position": String(i + 2) }));
  }
  const lines = [SHOPIFY_COLUMNS.join(","), ...rows.map((r) => SHOPIFY_COLUMNS.map((c) => csvCell(r[c])).join(","))];
  return { csv: `${lines.join("\r\n")}\r\n`, count: rows.filter((r) => r.Title).length };
}

/** Wix's file (radarExport.js's own columns) with the planned price instead of a multiplier. */
export function wixPlannedCsv(products = []) {
  const rows = (Array.isArray(products) ? products : []).filter(importable).slice(0, 200).map((p) => {
    const row = wixRow({ id: p.id, title: p.title, price: p.cost, image: p.image, images: p.images });
    row.price = p.price.toFixed(2);
    return row;
  });
  const lines = [WIX_COLUMNS.join(","), ...rows.map((r) => WIX_COLUMNS.map((c) => csvCell(r[c])).join(","))];
  return { csv: `${lines.join("\r\n")}\r\n`, count: rows.length };
}

/** The radar's timing for a kind, from its call gate (callGate.js gateWhy, as signals.js carries it). What-IS words. */
const KEPT = new Set(["world_known", "world_spreading", "buzz", "israel_arrived", "fading", "saturated"]);
const WAITING = new Set(["unmeasured", "world_unmeasured", "noise"]);
export function timingOf(r = {}) {
  const g = r.gateWhy || null;
  if (g === "ok") return { tone: "go", he: "הסוג הזה עבר את כל הבדיקות של הרדאר: הביקוש צומח, השוק פתוח והעלייה אמיתית.", en: "This kind passed every one of the radar's checks: demand is growing, the market is open and the rise is real." };
  if (KEPT.has(g)) return { tone: "check", he: "הרדאר סימן את השוק של הסוג הזה כרווי, דועך או מוכר כבר בעולם. כדאי לבדוק היטב לפני שמעלים לחנות.", en: "The radar marked this kind's market as saturated, fading or already known worldwide. Worth checking well before listing." };
  if (WAITING.has(g)) return { tone: "wait", he: "חלק מהמדידות של הסוג הזה עוד בדרך. הקריאה הבאה של הרדאר תכריע.", en: "Part of this kind's measurement is still on its way. The radar's next reading decides." };
  return { tone: "steady", he: "הסוג הזה מוצג כנתון שוק יציב. כאן המחיר והרווח מכריעים.", en: "This kind is shown as steady market data. Here price and profit decide." };
}

/** The answer in one plain sentence, for anyone: the price, what one sale leaves, and the ad ceiling. */
export function plainAnswer(plan) {
  if (!plan?.ok) return null;
  const f = (x) => x.toFixed(2);
  if (plan.breakEvenAd <= 0) return { he: `במחיר ₪${f(plan.price)} העלויות עוד גבוהות מההכנסה. כדאי לבחור מחיר גבוה יותר או לחפש עלות נמוכה יותר.`, en: `At ₪${f(plan.price)} the costs still exceed the revenue. A higher price or a lower cost fits better.` };
  return {
    he: `אם תמכרו ב־₪${f(plan.price)}, יישאר לכם ₪${f(plan.profit)} על כל מכירה. כל עוד מכירה עולה לכם בפרסום עד ₪${f(plan.breakEvenAd)}, אתם ברווח.`,
    en: `Sell at ₪${f(plan.price)} and you keep ₪${f(plan.profit)} per sale. As long as one sale costs you up to ₪${f(plan.breakEvenAd)} in ads, you are in profit.`,
  };
}

/** The buying moment, from the radar's own daily price record (realDeal.js dealVerdict), read only. */
export function buyMoment(deal) {
  const s = deal?.state;
  if (s === "REAL_LOW" || s === "LOWER") return { tone: "go", he: "היום המחיר בחנות נמוך מהמחיר הרגיל שהרדאר רשם: עלות טובה לקנייה.", en: "Today the store's price is below the usual price the radar recorded: a good cost to buy at." };
  if (s === "HIGHER" || s === "RAISED") return { tone: "check", he: "היום המחיר בחנות גבוה מהמחיר הרגיל שהרדאר רשם. כדאי לחשב לפי המחיר הרגיל, או להמתין.", en: "Today the store's price is above the usual price the radar recorded. Worth pricing from the usual price, or waiting." };
  if (s === "SAME" || s === "DROPPED") return { tone: "steady", he: "היום המחיר בחנות קרוב למחיר הרגיל שהרדאר רשם.", en: "Today the store's price is close to the usual price the radar recorded." };
  return null;
}

// ⚖️ The deal's scale (the owner, 6.12: "what is on the scale, what supports the deal and what to beware of, from the
// truth of that moment, so people trust every word"). Every point is a measured fact with its source, judged only by
// the radar's own lines — never a new threshold: +10% orders a week (its RISING line), −5% (its COOLING line), 2,000
// similar listings (its saturation line, SATURATION.maxSimilar), three countries searching (its "spreading" world
// state), demand 15 points faster than sellers (its "room to make it" call). Unmeasured → no point, never a guess.
export const LINES = Object.freeze({ rising: 10, cooling: -5, saturated: SATURATION.maxSimilar, spreading: 3, roomPoints: 15 });
const nf = (x, lang) => Number(x).toLocaleString(lang === "en" ? "en-US" : "he-IL");
const GATE_WATCH = {
  saturated: ["השוק של הסוג הזה רווי לפי קו הרוויה של הרדאר.", "This kind's market is saturated by the radar's saturation line."],
  fading: ["תאוצת ההזמנות של הסוג נחלשת בין המדידות.", "This kind's order acceleration is easing between readings."],
  world_known: ["רוב המדינות שהרדאר בדק כבר מחפשות את הסוג הזה.", "Most countries the radar read already search for this kind."],
  world_spreading: ["הסוג הזה כבר מתפשט בחיפושים בעולם.", "This kind is already spreading in searches worldwide."],
  buzz: ["ההשלמות של גוגל כבר מצמידות לסוג מילים כמו טיקטוק או ויראלי: הרבה מוכרים כבר שם.", "Google's suggestions already pair this kind with TikTok or viral: many sellers are already there."],
  israel_arrived: ["בישראל כבר מחפשים את הסוג הזה בעברית.", "People in Israel already search for this kind in Hebrew."],
};

/** The scale: { pros: [{he,en,src}], watch: [{he,en,src}] } from the radar's measurement, the price record and the math. */
export function dealScale({ signal = null, deal = null, plan = null, times2 = null, input = {}, flagged = false } = {}) {
  const pros = [];
  const watch = [];
  const add = (list, he, en, src) => list.push({ he, en, src });
  const r = signal || {};
  const dm = Number.isFinite(r.demandPct) ? r.demandPct : null;
  const sp = Number.isFinite(r.supplyPct) ? r.supplyPct : null;
  if (dm !== null && dm >= LINES.rising) add(pros, `ההזמנות של הסוג עולות ${dm}% בשבוע.`, `Orders for this kind rise ${dm}% a week.`, "radar");
  if (dm !== null && dm <= LINES.cooling) add(watch, `ההזמנות של הסוג יורדות ${Math.abs(dm)}% בשבוע.`, `Orders for this kind fall ${Math.abs(dm)}% a week.`, "radar");
  if (dm !== null && sp !== null && dm >= LINES.roomPoints && dm - sp >= LINES.roomPoints) add(pros, `הביקוש רץ מהר מהמוכרים: הזמנות ${dm}% בשבוע מול מודעות ${sp}%.`, `Demand outruns sellers: orders ${dm}% a week against listings ${sp}%.`, "radar");
  if (Number.isFinite(r.listings)) {
    if (r.listings < LINES.saturated) add(pros, `${nf(r.listings)} מודעות דומות, מתחת לקו הרוויה של הרדאר (${nf(LINES.saturated)}).`, `${nf(r.listings, "en")} similar listings, under the radar's saturation line (${nf(LINES.saturated, "en")}).`, "radar");
    else add(watch, `${nf(r.listings)} מודעות דומות, מעל קו הרוויה של הרדאר (${nf(LINES.saturated)}): הרבה מתחרים.`, `${nf(r.listings, "en")} similar listings, past the radar's saturation line (${nf(LINES.saturated, "en")}): many competitors.`, "radar");
  }
  if (Number.isFinite(r.worldSearched) && Number.isFinite(r.worldMeasured) && r.worldMeasured > 0) {
    if (r.worldSearched < LINES.spreading) add(pros, `מחפשים אותו רק ב־${r.worldSearched} מתוך ${r.worldMeasured} מדינות שנבדקו: העולם עוד שקט.`, `Searched in only ${r.worldSearched} of ${r.worldMeasured} countries read: the world is still quiet.`, "radar");
    else add(watch, `מחפשים אותו כבר ב־${r.worldSearched} מתוך ${r.worldMeasured} מדינות שנבדקו.`, `Already searched in ${r.worldSearched} of ${r.worldMeasured} countries read.`, "radar");
  }
  if (r.israel === "GAP" || r.israel === "QUIET") add(pros, "בישראל עוד שקט בחיפושים בעברית.", "Searches in Hebrew in Israel are still quiet.", "radar");
  if (r.israel === "ARRIVING") add(watch, "בישראל מתחילים לחפש אותו בעברית.", "People in Israel are starting to search for it in Hebrew.", "radar");
  const g = GATE_WATCH[r.gateWhy];
  if (g && !(r.gateWhy === "saturated" && Number.isFinite(r.listings))) add(watch, g[0], g[1], "radar");
  const s = deal?.state;
  if (s === "REAL_LOW" || s === "LOWER") add(pros, "המחיר בחנות היום נמוך מהמחיר הרגיל שהרדאר רשם.", "The store's price today is below the usual price the radar recorded.", "prices");
  if (s === "HIGHER" || s === "RAISED") add(watch, "המחיר בחנות היום גבוה מהמחיר הרגיל שהרדאר רשם.", "The store's price today is above the usual price the radar recorded.", "prices");
  if (plan?.ok && plan.profit > 0) add(pros, `במחיר המומלץ נשאר רווח של ₪${plan.profit.toFixed(2)} על כל מכירה.`, `At the recommended price, ₪${plan.profit.toFixed(2)} stays per sale.`, "math");
  if (times2 && times2.profit < 0) add(watch, `במחיר כפול 2 כל מכירה מפסידה ₪${Math.abs(times2.profit).toFixed(2)} עם העלויות שהוזנו.`, `At price × 2, each sale loses ₪${Math.abs(times2.profit).toFixed(2)} with the costs entered.`, "math");
  if (!(Number(input.adPerSale) > 0)) add(watch, "החישוב כולל עלות פרסום של ₪0. פרסום ממומן מוריד את הרווח: כדאי להזין את העלות האמיתית.", "The math counts ₪0 of ads. Paid ads lower the profit: worth entering the real cost.", "math");
  if (flagged) add(watch, "בדיקת הרגע של כפתור הקסם סימנה את הפריט.", "The magic button's check of this moment flagged the item.", "magic");
  return { pros, watch };
}

// ✅ The decision (the owner, 6.12: "the radar decides, verifies, verifies again, and only when it is sure it says
// what is a yes and what is not, guides to the yes, and explains to everyone why"). Three answers, by fixed rules:
//   GO    — the kind passed every one of the radar's checks, one sale leaves a profit after a real ad cost, and two
//           readings agree: the radar's measurement and a read of the store at this moment (or the magic check's own);
//   CHECK — something is still missing (ad cost not entered, a measurement on its way, today's price above the usual);
//   WAIT  — the market is closed to a call (saturated, fading, known, buzzing, already in Israel), the sale loses
//           money, or the magic button flagged the item.
// Each answer carries the reasons that decided it and what turns it into a yes. Facts only; never a forecast.
export function decide({ signal = null, deal = null, plan = null, input = {}, flagged = false, confirmed = false } = {}) {
  const wait = [];
  const check = [];
  const g = signal?.gateWhy || null;
  if (flagged) wait.push({ he: "כפתור הקסם סימן את הפריט בבדיקת הרגע.", en: "The magic button flagged the item in this moment's check." });
  if (GATE_WATCH[g]) wait.push({ he: GATE_WATCH[g][0], en: GATE_WATCH[g][1] });
  if (!plan?.ok) wait.push({ he: "רווח היעד הזה גבוה מדי ביחס לעמלות ולמע״מ.", en: "That target margin is out of reach with these fees and VAT." });
  else if (plan.profit <= 0 || plan.breakEvenAd <= 0) wait.push({ he: "במחיר הזה כל מכירה מפסידה כסף.", en: "At this price every sale loses money." });
  if (["unmeasured", "world_unmeasured", "noise"].includes(g)) check.push({ he: "חלק מהמדידות של הרדאר לסוג הזה עוד בדרך.", en: "Part of the radar's measurement of this kind is still on its way." });
  if (signal && g !== "ok" && !GATE_WATCH[g] && !["unmeasured", "world_unmeasured", "noise"].includes(g)) check.push({ he: "הסוג מוצג כנתון שוק יציב, בלי קביעה של הרדאר.", en: "The kind is shown as steady market data, without a radar call." });
  if (!signal) check.push({ he: "הפריט הזה מחכה למדידת סוג ברדאר: ההחלטה נשענת כרגע על המחיר והחישוב.", en: "The radar has no kind measurement for this item yet: the decision rests on price and math only." });
  if (!(Number(input.adPerSale) > 0)) check.push({ he: "עלות הפרסום למכירה מחכה להזנה.", en: "The ad cost per sale is still to be entered." });
  if (deal?.state === "HIGHER" || deal?.state === "RAISED") check.push({ he: "המחיר בחנות היום גבוה מהרגיל שהרדאר רשם.", en: "The store's price today is above the usual price the radar recorded." });
  if (!confirmed) check.push({ he: "הקריאה מהחנות ברגע הזה עוד בדרך לאשר את המחיר.", en: "This moment's read of the store has yet to confirm the price." });

  // What turns it into a yes: the lowest price at which one sale breaks even, the real ad cost, or another kind.
  let fix = null;
  if (plan?.ok === false || (plan?.ok && (plan.profit <= 0 || plan.breakEvenAd <= 0))) {
    const floor = planPrice({ ...input, marginPct: 0 });
    if (floor.ok) fix = { he: `מחיר מינימלי בלי הפסד: ₪${floor.price.toFixed(2)}.`, en: `The lowest price without a loss: ₪${floor.price.toFixed(2)}.` };
  } else if (!(Number(input.adPerSale) > 0)) {
    fix = { he: "כדאי להזין כמה עולה לכם מכירה אחת בפרסום: ההחלטה תתעדכן מיד.", en: "Enter what one sale costs you in ads: the decision updates at once." };
  } else if (GATE_WATCH[g]) {
    fix = { he: "ברשימת הרדאר מסומנים הסוגים שעברו את כל הבדיקות: שם כדאי לחפש.", en: "The radar's list marks the kinds that passed every check: that is where to look." };
  }

  if (wait.length) return { verdict: "WAIT", reasons: wait, fix, confirmed };
  if (check.length) return { verdict: "CHECK", reasons: check, fix, confirmed };
  return {
    verdict: "GO",
    reasons: [
      { he: "הסוג עבר את כל הבדיקות של הרדאר.", en: "The kind passed every one of the radar's checks." },
      { he: `כל מכירה משאירה ₪${plan.profit.toFixed(2)} אחרי פרסום של ₪${Number(input.adPerSale).toFixed(2)}.`, en: `Each sale leaves ₪${plan.profit.toFixed(2)} after ₪${Number(input.adPerSale).toFixed(2)} of ads.` },
      { he: "מדידת הרדאר והקריאה מהחנות עכשיו מסכימות.", en: "The radar's measurement and this moment's store read agree." },
    ],
    fix: null,
    confirmed,
  };
}

export const VERDICT_LABEL = Object.freeze({
  GO: { he: "כן: העסקה עומדת בכל הבדיקות", en: "Yes: the deal meets every check" },
  CHECK: { he: "לבדוק עוד לפני שמחליטים", en: "Check more before deciding" },
  WAIT: { he: "עדיף לחכות או לבחור מוצר אחר", en: "Better to wait or pick another product" },
});
