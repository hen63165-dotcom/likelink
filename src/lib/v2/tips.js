// The one-sentence explanations behind the ⓘ (the owner, 30.11: "a senior engineer and a first-time shopper both
// understand every element in one second"). Plain words, what IS, one sentence each; no promise of a result.
// Tested for the owner's language rule (never "לא", "אין" or "ללא").
export const TIPS = Object.freeze({
  verified: {
    he: "כל בוקר הרדאר חותם את מה שמדד בחותמת זמן בביטקוין, וכל אחד יכול לוודא שהנתונים נשארו בדיוק כפי שנחתמו.",
    en: "Every morning the radar stamps what it measured with a Bitcoin timestamp, so anyone can confirm the data stayed exactly as sealed.",
  },
  envelope: {
    he: "כל בוקר הרדאר נועל בחירות לפני כולם, מראה כאן רק את השינוי בהזמנות מאז הנעילה, ופותח את התוכן לכולם ביום הציון.",
    en: "Every morning the radar locks its picks ahead of everyone, shows here only the change in orders since the lock, and opens them to all on grading day.",
  },
  sample: { he: "לחצו לבדיקה מיידית", en: "Tap for an instant check" },
  // The plain status words (v2Home.js STATUS_BADGES) and the traffic light (trapCheck.js LIGHT_NAMES).
  status: {
    RUNNING: { he: "ההזמנות בחנות עולות מהר השבוע: לקונים זה זמן טוב לבדוק, ולמוכרים זה חלון כניסה.", en: "Store orders are climbing fast this week: a good time for shoppers to look and for sellers to enter." },
    SLOWING: { he: "ההזמנות עדיין גבוהות והעלייה מתמתנת: מתאים לקנייה, ולמוכרים כדאי לעקוב לפני הזמנת מלאי.", en: "Orders are still high and the climb is easing: fine to buy, and sellers should watch before ordering stock." },
    COOLING: { he: "ההזמנות בחנות יורדות השבוע: לקונים זה זמן להשוות מחירים, ולמוכרים זה זמן לחכות.", en: "Store orders are easing this week: a time for shoppers to compare prices and for sellers to wait." },
    CROWDED: { he: "כבר יש הרבה מודעות דומות: לקונים יש בחירה רחבה, ולמוכרים קשה יותר לבלוט.", en: "Many similar listings already exist: wide choice for shoppers, harder for sellers to stand out." },
    FILLING: { he: "מספר המודעות הדומות עולה מהר, והחלון לכניסה מצטמצם.", en: "Similar listings are multiplying fast, and the window to enter is narrowing." },
    MEASURING: { he: "הרדאר עוד אוסף מדידות על המוצר הזה.", en: "The radar is still collecting readings for this product." },
  },
  light: {
    green: { he: "יש קונים ומעט מוכרים כרגע: לקונים זה מוצר טרי, ולמוכרים זה חלון כניסה.", en: "Buyers are here and sellers are few: a fresh find for shoppers, an opening for sellers." },
    yellow: { he: "העניין מתחיל לעלות: שווה לעקוב כמה ימים לפני שמזמינים מלאי.", en: "Interest is starting to rise: worth watching a few days before ordering stock." },
    red: { he: "הרבה מוכרים כבר מוכרים אותו: לקונים יש בחירה רחבה, ולמוכרים קשה יותר לבלוט.", en: "Many sellers already sell it: wide choice for shoppers, harder for sellers to stand out." },
    grey: { he: "הבדיקה עוד נמשכת, והתוצאה מגיעה תוך רגע.", en: "The check is still running; the result follows in a moment." },
  },
});

/** The tip for a plain status badge (v2Home.js statusBadge), by the badge's own words. */
export function statusTip(badge) {
  const byWords = { "מזנק עכשיו": "RUNNING", "בשיא שלו": "SLOWING", "יורד בביקוש": "COOLING", "השוק צפוף": "CROWDED", "השוק מתמלא": "FILLING", "בבדיקה": "MEASURING" };
  return TIPS.status[byWords[badge?.he]] || null;
}
