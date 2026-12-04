// A number the reading has yet to give is said as what it is: "בבדיקה" / "measuring" (the owner, 3.12: "בבדיקה
// instead of null"). A template that met an empty value would print null, undefined or NaN (and "null%"); this
// turns each such whole word into the page's own word, in the sentence's language. Words inside other words, and
// every real number, stay as they are.
const EMPTY = /(^|[^\p{L}\p{N}_])(?:null|undefined|NaN|-?Infinity)(?![\p{L}\p{N}_])%?/gu;
const HEBREW = /[֐-׿]/;

export function measuringWords(t) {
  if (typeof t !== "string" || !/null|undefined|NaN|Infinity/.test(t)) return t;
  const word = HEBREW.test(t) ? "בבדיקה" : "measuring";
  return t.replace(EMPTY, (_, pre) => `${pre}${word}`);
}

/** A display number: the value formatted, or the page's word for a value still being measured. */
export function shownNumber(v, { lang = "he", format = (x) => String(x) } = {}) {
  return Number.isFinite(v) ? format(v) : lang === "en" ? "measuring" : "בבדיקה";
}
