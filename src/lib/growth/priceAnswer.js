// The product page's answer to the one question a shopper has at the buy button (the owner, 9.12: "enter as the
// biggest customer… what is missing for people to stay and buy"): is this price good today, and what to do if it is
// not. Read only from the radar's daily price record the page already carries (`priceTruth`, dealTruth.js); nothing
// is computed here that the record does not hold. Every product sold on AliExpress gets the price watch (an alert to
// the phone the morning the price really drops, /watch), whatever the record says.
import { aeItemId, trustedDeal, dealLine } from "./dealTruth.js";

const dm = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(String(d || "")) ? `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}` : "");
const shekel = (n) => (Number.isInteger(n) ? String(n) : Number(n).toFixed(2));

/** { tone: "good" | "wait" | "usual" | "tracking", line, watchTo, checkTo } for an AliExpress product, else null. */
export function priceAnswer(product = {}, lang = "he") {
  const id = aeItemId(product);
  if (!id) return null;
  const page = `https://www.aliexpress.com/item/${id}.html`;
  const watchTo = `/watch?u=${encodeURIComponent(page)}`;
  const checkTo = `/magic?u=${encodeURIComponent(page)}`;
  const en = lang === "en";
  const t = product?.priceTruth || null;
  const deal = trustedDeal(product);
  if (deal) return { tone: "good", head: en ? "A good price today" : "מחיר טוב היום", line: dealLine(deal, lang), watchTo, checkTo };
  const usual = Number(t?.usual);
  const since = dm(t?.since);
  const now = Number(t?.now);
  if (t && usual > 0 && now > 0 && since) {
    if (t.state === "HIGHER" || now > usual * 1.05) {
      return {
        tone: "wait",
        head: en ? "Worth waiting" : "כדאי לחכות",
        line: en
          ? `Today's price is above the usual ₪${shekel(usual)} the radar recorded since ${since}. Turn on the alert and hear the morning it drops.`
          : `המחיר היום מעל המחיר הרגיל ₪${shekel(usual)} שהרדאר רשם מאז ${since}. מפעילים התראה ושומעים בבוקר שהוא יורד.`,
        watchTo,
        checkTo,
      };
    }
    if (Math.abs(now / usual - 1) <= 0.05) return {
      tone: "usual",
      head: en ? "The usual price" : "המחיר הרגיל",
      line: en
        ? `Today's price is the usual ₪${shekel(usual)} the radar recorded since ${since}.`
        : `המחיר היום הוא המחיר הרגיל ₪${shekel(usual)} שהרדאר רשם מאז ${since}.`,
      watchTo,
      checkTo,
    };
  }
  return {
    tone: "tracking",
    head: en ? "The radar follows this price" : "הרדאר עוקב אחרי המחיר",
    line: en
      ? "Every morning the radar records this product's price at the store. Turn on the alert and hear the morning it really drops."
      : "כל בוקר הרדאר רושם את המחיר של המוצר בחנות. מפעילים התראה ושומעים בבוקר שהוא יורד באמת.",
    watchTo,
    checkTo,
  };
}
