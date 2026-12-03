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
];

/** The sentence in plain words; anything that is not a string passes through. */
export function plainWords(t) {
  if (typeof t !== "string" || !t) return t;
  let out = t;
  if (/[א-ת]/.test(out)) for (const [re, to] of HEBREW) out = out.replace(re, to);
  else for (const [re, to] of ENGLISH) out = out.replace(re, to);
  return out;
}
