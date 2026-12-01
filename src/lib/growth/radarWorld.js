// 🌍 What the radar read in the world this morning (the owner, 30.11: "why does it say only AliExpress? the radar
// verifies what starts to run in the world, before everyone"). Pure, from the run receipt only (runReceipt.js:
// every request counted by its real answer), so the page says the real reach of the day's reading, never a fixed
// claim: the countries whose Google and YouTube searches answered, the answers, the new videos, the new shop
// domains read, the customs markets read, and the store's answers (where orders and the grade are measured).
import { searchCountries } from "./runReceipt.js";

const n = (x) => (Number.isFinite(Number(x)) && Number(x) > 0 ? Math.round(Number(x)) : 0);

/** The day's world reading, or null when the receipt carries no answer. */
export function worldReading(receipt) {
  const s = receipt?.sources;
  if (!s || typeof s !== "object") return null;
  const ans = (k) => n(s[k]?.answered);
  const out = {
    countries: searchCountries(receipt).length,
    searches: ans("worldSearch") + ans("suggest") + ans("youtube"),
    videos: ans("youtubeApi") ? n(s.youtubeApi?.kept) : 0,
    shops: ans("shops") ? n(s.shops?.kept) : 0,
    customs: ["trade", "tradeUk", "tradeUs"].filter((k) => ans(k) > 0).length,
    wikipedia: ans("wikipedia"),
    talk: ans("bluesky"),
    store: ans("aliexpress"),
  };
  // The doors that answered with data this morning, each counted once.
  out.doors = [out.searches, out.videos, out.shops, out.customs, out.wikipedia, out.talk, out.store, ans("trendsWorld") + ans("trendsIL"), ans("news")].filter((x) => x > 0).length;
  return out.doors ? out : null;
}

/** The radar in one line, both languages: what it reads in the world, where orders and grades are measured. */
export const RADAR_LINE = Object.freeze({
  he: "מה מתחיל לרוץ בעולם, לפני שכולם מכירים. כל בוקר הרדאר קורא חיפושים בעשרות מדינות, סרטונים חדשים, חנויות שנפתחות, משלוחים במכס ואת קצב ההזמנות. כל קביעה נחתמת מראש בביטקוין ומקבלת ציון בפומבי.",
  en: "What starts to run worldwide, before everyone knows it. Every morning the radar reads searches in dozens of countries, new videos, shops being opened, customs shipments and the pace of orders. Every call is sealed in advance in Bitcoin and graded in public.",
});
