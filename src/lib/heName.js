// A short Hebrew name for a store listing (the owner, 30.11: "a clean Hebrew title under the picture; the seller's
// raw English words inside the details"). A fixed dictionary of what a thing is, never a guess: the earliest noun
// phrase of the seller's own title that the list knows, skipping a "for X" (an accessory names what it fits). A
// title the list does not cover reads as its shop area, else "מוצר חדש". The seller's full title stays on the card,
// one tap away. Display only: nothing here is stored, sealed or graded.
const NOUNS = [
  ["oil sprayer", "מרסס שמן"], ["oil dispenser", "מתקן שמן"], ["tennis bracelet", "צמיד טניס"], ["hand chain", "שרשרת יד"],
  ["phone case", "כיסוי לטלפון"], ["power bank", "סוללה ניידת"], ["water bottle", "בקבוק מים"], ["lunch box", "קופסת אוכל"],
  ["storage box", "קופסת אחסון"], ["yoga mat", "מזרן יוגה"], ["hair clip", "קליפס לשיער"], ["claw clip", "קליפס לשיער"],
  ["bucket hat", "כובע טמבל"], ["window perch", "מיטת חלון לחתול"], ["night light", "מנורת לילה"], ["desk lamp", "מנורת שולחן"],
  ["garlic chopper", "קוצץ שום"], ["cable knit scarf", "צעיף סריגה"], ["crew socks", "גרביים"], ["fidget", "צעצוע פידג׳ט"],
  ["bracelet", "צמיד"], ["necklace", "שרשרת"], ["earring", "עגילים"], ["ring", "טבעת"], ["pendant", "תליון"], ["brooch", "סיכה"],
  ["anklet", "צמיד רגל"], ["watch", "שעון"], ["sunglasses", "משקפי שמש"], ["backpack", "תיק גב"], ["wallet", "ארנק"], ["tote", "תיק"],
  ["bag", "תיק"], ["sneaker", "סניקרס"], ["slipper", "נעלי בית"], ["sandal", "סנדלים"], ["boot", "מגפיים"], ["shoe", "נעליים"],
  ["dress", "שמלה"], ["skirt", "חצאית"], ["sweater", "סוודר"], ["cardigan", "קרדיגן"], ["hoodie", "קפוצ׳ון"], ["jacket", "ז׳קט"],
  ["coat", "מעיל"], ["jeans", "ג׳ינס"], ["pants", "מכנסיים"], ["legging", "טייץ"], ["t-shirt", "חולצת טי"], ["shirt", "חולצה"],
  ["blouse", "חולצה"], ["sock", "גרביים"], ["scarf", "צעיף"], ["hat", "כובע"], ["beanie", "כובע גרב"], ["belt", "חגורה"],
  ["headband", "קשת לשיער"], ["hairpin", "סיכת שיער"], ["wig", "פאה"], ["lipstick", "שפתון"], ["mascara", "מסקרה"], ["serum", "סרום"],
  ["perfume", "בושם"], ["lamp", "מנורה"], ["candle", "נר"], ["vase", "אגרטל"], ["mug", "ספל"], ["tumbler", "כוס תרמית"], ["bottle", "בקבוק"],
  ["knife", "סכין"], ["grater", "פומפייה"], ["chopper", "קוצץ"], ["blender", "בלנדר"], ["organizer", "ארגונית"], ["rack", "מתלה"],
  ["towel", "מגבת"], ["pillow", "כרית"], ["blanket", "שמיכה"], ["rug", "שטיח"], ["curtain", "וילון"], ["mirror", "מראה"],
  ["squishy", "סקווישי"], ["plush", "בובה רכה"], ["doll", "בובה"], ["puzzle", "פאזל"], ["toy", "צעצוע", "צעצועים"], ["sticker", "מדבקות"],
  ["charger", "מטען"], ["cable", "כבל"], ["earbud", "אוזניות"], ["headphone", "אוזניות"], ["speaker", "רמקול"], ["tripod", "חצובה"],
  ["keyboard", "מקלדת"], ["humidifier", "מכשיר אדים"], ["massager", "מכשיר עיסוי"], ["dumbbell", "משקולת"], ["leash", "רצועה"],
  ["keychain", "מחזיק מפתחות"], ["umbrella", "מטרייה"], ["notebook", "מחברת"], ["sprayer", "מרסס"], ["dispenser", "מתקן"],
].map(([en, he, many]) => ({ en, he, many, re: new RegExp(`\\b${en.replace(/[-]/g, "[- ]?")}(?:e?s)?\\b`, "i") }));

/** The Hebrew name of a listing, from its own title ({ he, from: "dictionary" }), or null when the list is silent. */
export function heName(title) {
  const t = ` ${String(title || "").toLowerCase()} `;
  let best = null;
  for (const n of NOUNS) {
    const re = new RegExp(n.re.source, "gi");
    let m;
    while ((m = re.exec(t))) {
      const before = t.slice(Math.max(0, m.index - 9), m.index);
      if (/\bfor (?:the |your |a )?$/.test(before)) continue; // "for air fryer": what it fits, never what it is
      const plural = n.many && /s$/i.test(m[0]);
      if (!best || m.index < best.at || (m.index === best.at && n.en.length > best.en.length)) best = { at: m.index, en: n.en, he: plural ? n.many : n.he };
      break;
    }
  }
  return best ? best.he : null;
}

/** The card's Hebrew title: the dictionary's name, else the shop area's name, else a plain "new product". */
export function cardTitle(title, areaHe = null) {
  return heName(title) || (areaHe ? String(areaHe) : null) || "מוצר חדש";
}

/** The card's English title for the English page: the same dictionary's English noun, else a plain "New listing". */
export function enCardTitle(title) {
  const t = ` ${String(title || "").toLowerCase()} `;
  let best = null;
  for (const n of NOUNS) {
    const re = new RegExp(n.re.source, "gi");
    let m;
    while ((m = re.exec(t))) {
      const before = t.slice(Math.max(0, m.index - 9), m.index);
      if (/\bfor (?:the |your |a )?$/.test(before)) continue;
      if (!best || m.index < best.at || (m.index === best.at && n.en.length > best.en.length)) best = { at: m.index, en: n.en, word: m[0].trim() };
      break;
    }
  }
  return best ? best.word.charAt(0).toUpperCase() + best.word.slice(1).toLowerCase() : "New listing";
}
