// Eligibility for a merchant recommendation, not a claim that a listing's orders are invalid.
// A title explicitly describing a freight/payment link is evidence of a non-product listing.
// Anchor fee/service phrases to avoid rejecting products that merely mention free shipping.
const EN = /^(?:(?:extra|additional|special|resend|return)\s+)?(?:(?:freight|shipping|postage|delivery)\s+(?:link|fees?|charges?|costs?|payment|service)\b|(?:payment|deposit|balance)\s+link\b|(?:extra|additional)\s+(?:fees?|charges?|payment)\b|(?:pay(?:ment)?\s+(?:the\s+)?)?price\s+difference\b|balance\s+payment\b)/i;
const HE = /^(?:שירות\s+משלוחים|קישור\s+ל(?:תשלום|משלוח)|(?:תשלום|דמי|עלות)\s+(?:עבור\s+)?משלוח|תשלום\s+(?:נוסף|הפרש)|הפרש\s+מחיר)(?:\s|[:.,!]|$)/u;
const normalizeTitle = (title) => typeof title === "string"
  ? title.normalize("NFKC").replace(/^[\s\p{P}\p{S}]+/u, "").replace(/[-_/]+/g, " ").replace(/\s+/g, " ").trim()
  : "";

export function isNonProductListing(row) {
  return [row?.title, row?.titleHe].some((title) => {
    const s = normalizeTitle(title);
    return EN.test(s) || HE.test(s);
  });
}

/** Filter only the recommendations on a public copy. Do not modify history, outcomes, readings or source objects. */
export function publicOpenList(raw) {
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.open) || !/^\d{4}-\d{2}-\d{2}$/.test(raw.d || "")) {
    throw new Error("Invalid open-list document");
  }
  const open = raw.open.filter((row) => !isNonProductListing(row));
  const previous = Number.isSafeInteger(raw.excludedNonProduct) && raw.excludedNonProduct >= 0 ? raw.excludedNonProduct : 0;
  return { ...raw, open, shown: open.length, excludedNonProduct: previous + raw.open.length - open.length };
}
