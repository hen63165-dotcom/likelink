// Plain words for the radar page (the owner, 3.12: "translate every programmer's term — 'the gate opens a
// call', 'the run receipt' — into language anyone understands"). A display layer only: the frozen modules and
// every sealed text keep their words; this changes how a sentence is drawn on /radar, /en/radar and the plans
// page (radarDisplay.jsx plain()). Whole phrases first, so gender and number stay right in Hebrew.
//
//   the run receipt → the daily scan log     the run → the scan         the gate → the filter
//   a book / books → a list / lists          a root → a seal            a sniper call → a full call
//   Brier → an accuracy score (Brier)

const HE = "א-ת";
const B = `(?<![${HE}])`; // no Hebrew letter before
const E = `(?![${HE}])`; // no Hebrew letter after

/** [pattern, replacement] in order; longer phrases first. */
const HEBREW = [
  // the run receipt → the daily scan log
  [new RegExp(`${B}([בלמו]?)קבלת הריצה${E}`, "g"), "$1יומן הסריקה היומית"],
  [/טביעת האצבע של הקבלה, חתומה בביטקוין עם שאר הספרים/g, "טביעת האצבע של היומן, חתומה בביטקוין עם שאר הרשימות"],
  [/הטקסט המדויק של הקבלה/g, "הטקסט המדויק של היומן"],
  // the run → the scan (ריצה and סריקה are both feminine; פריצה, a boom, is left as it is)
  [new RegExp(`${B}([בלמהוש]{0,3})ריצה${E}`, "g"), "$1סריקה"],
  [new RegExp(`${B}([בלמהוש]{0,3})ריצות${E}`, "g"), "$1סריקות"],
  // books → lists
  [/ספר החתימות המלא/g, "רשימת החתימות המלאה"],
  [new RegExp(`${B}([בלמו]?)ספר החתימות${E}`, "g"), "$1רשימת החתימות"],
  [new RegExp(`${B}([בלמו]?)ספר הקביעות${E}`, "g"), "$1רשימת הקביעות"],
  [/ספרים חתומים/g, "רשימות חתומות"],
  [/הספרים נחתמים/g, "הרשימות נחתמות"],
  [/בספר החתום/g, "ברשימה החתומה"],
  [new RegExp(`${B}([הבלו]{0,2})ספרים${E}`, "g"), "$1רשימות"],
  [new RegExp(`${B}בספר${E}`, "g"), "ברשימה"],
  // a root → a seal (the Bitcoin block's own Merkle root keeps its name)
  [new RegExp(`${B}([הבלמוש]{0,3})שורש(?! המרקל| של הבלוק)${E}`, "g"), "$1חותם"],
  // the gate → the filter
  [new RegExp(`${B}([בלמו]?)השער${E}`, "g"), "$1הסינון"],
  // a sniper call → a full call (all four signals)
  [/קביעת צלף/g, "קביעה מלאה"],
  [/לקביעת צלף/g, "לקביעה מלאה"],
  [/מצב צלף/g, "מצב קפדני"],
  // Brier
  [/ציון Brier/g, "ציון דיוק (Brier)"],
  // a "door" (the radar's word for a data source) → a source; whole phrases, so gender and number agree
  [/ששתי דלתות שונות, לפני יוטיוב וטיקטוק, קוראות לו/g, "ששני מקורות נפרדים, עוד לפני יוטיוב וטיקטוק, מצביעים עליו"],
  [/ששתי דלתות קראו להם/g, "ששני מקורות נפרדים הצביעו עליהם"],
  [/כששתי דלתות מסכימות/g, "כששני מקורות נפרדים מסכימים"],
  [/בשלוש דלתות ציבוריות של גוגל/g, "בשלושה מקורות ציבוריים של גוגל"],
  [/קורא בדלת פתוחה אחרת/g, "קורא דרך מקור פתוח אחר"],
  [/אם הדלת נפתחה/g, "אם הגישה נפתחה"],
  [/דלתות שנפתחות בחיבור של בעלת האתר/g, "מקורות שנפתחים בחיבור של בעלת האתר"],
  [/הדלתות הבאות/g, "המקורות הבאים"],
  // robots.txt, said in words first
  [/את robots\.txt של כל אתר/g, "את כללי הגישה של כל אתר (robots.txt)"],
  [/לפי robots\.txt/g, "לפי כללי הגישה של האתר"],
  [/אחרי בדיקת robots\.txt/g, "אחרי בדיקת כללי הגישה (robots.txt)"],
  // the last "books" of the ledger, by whole phrase
  [/טביעת האצבע של הספר נחתמת בביטקוין\. מהרגע הזה הספר קבוע, וכל שינוי בו/g, "טביעת האצבע של הרשימה נחתמת בביטקוין. מהרגע הזה הרשימה קבועה, וכל שינוי בה"],
  [/של כל ספר חתום/g, "של כל רשימה חתומה"],
  [/של ספר אחד, וכל ספר מתפרסם/g, "של רשימה אחת, וכל רשימה מתפרסמת"],
];

const ENGLISH = [
  [/\b[Tt]he run receipt\b/g, (m) => (m[0] === "T" ? "The daily scan log" : "the daily scan log")],
  [/\bthe run's\b/g, "the scan's"],
  [/\bThe run's\b/g, "The scan's"],
  [/\b(the|this|each|every|today's|Today's|latest|in the) run\b/g, "$1 scan"],
  [/\b(\d[\d,]*) runs\b/g, "$1 scans"],
  [/\bthe latest finished run\b/g, "the latest finished scan"],
  [/\bpassed the (?:call )?gate\b/g, "passed every check"],
  [/\bThe gate:/g, "The filter:"],
  [/\bthe (?:call )?gate\b/g, "the radar's checks"],
  // a "book" of the ledger only, never a product word such as a book light (the shops' words stay as they are)
  [/\b(\d[\d,]*|the|other|sealed|all|its) books\b/g, "$1 lists"],
  [/\b(the|a|each|every|its|sealed|one) book\b/g, "$1 list"],
  [/\b(?<!Merkle )root\b/g, "seal"],
  [/\bRoot\b/g, "Seal"],
  [/\bSniper call\b/g, "Full call"],
  [/\bsniper call\b/g, "full call"],
  [/\bBrier(?! score)\b/g, "accuracy score (Brier)"],
  // a "door" (the radar's word for a data source) → a source, by whole phrase only (never "indoor" and the like)
  [/\btwo different doors upstream of YouTube and TikTok name\b/g, "two independent sources, upstream of YouTube and TikTok, name"],
  [/\bproducts two doors named\b/g, "products two independent sources named"],
  [/\bwhen two doors agree\b/g, "when two independent sources agree"],
  [/\bthree of Google's public doors\b/g, "three of Google's public sources"],
  [/\bthrough another open door\b/g, "through another open source"],
  [/\bwhether the door opened\b/g, "whether access opened"],
  [/\bDoors the owner's connection opens\b/g, "Sources the owner's connection opens"],
  [/\bThe next doors\b/g, "The next sources"],
];

/** The sentence in plain words; anything that is not a string passes through. */
export function plainWords(t) {
  if (typeof t !== "string" || !t) return t;
  let out = t;
  if (/[א-ת]/.test(out)) for (const [re, to] of HEBREW) out = out.replace(re, to);
  else for (const [re, to] of ENGLISH) out = out.replace(re, to);
  return out;
}
