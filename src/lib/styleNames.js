// A label for display only. Keep the raw title for search, provenance and all identity checks.
const names = [
  [/^שעון\s*·\s*נירוסטה$/, "שעון יד"],
  [/^עגילים · חישוק$/, "עגילי חישוק"],
  [/^עגילים · פנינים · חישוק/, "עגילי חישוק בעיצוב פנינים"],
  [/^עגילים · קריסטלים$/, "עגילים בעיצוב קריסטל"],
  [/^עגילים · תליון$/, "עגילים תלויים"],
  [/^שרשרת · נירוסטה · תליון · לב$/, "שרשרת עם תליון לב"],
  [/^שרשרת · נירוסטה · חרוז · לב$/, "שרשרת חרוזים בעיצוב לב"],
  [/^שרשרת · נירוסטה · לב$/, "שרשרת בעיצוב לב"],
  [/^שרשרת · זרקון · קריסטלים · תליון$/, "שרשרת עם תליון משובץ"],
  [/^שרשרת · תליון · חרוז$/, "שרשרת עם תליון חרוז"],
  [/^שרשרת · תליון$/, "שרשרת עם תליון"],
  [/^צמיד טניס · זרקון/, "צמיד טניס משובץ"],
  [/^טבעת שלוש אבנים · אובל$/, "טבעת עם שלוש אבנים בחיתוך אובלי"],
  [/^טבעת · זרקון · לב$/, "טבעת לב משובצת"],
  [/^טבעת · זרקון · נירוסטה · גיאומטרי$/, "טבעת משובצת בעיצוב גאומטרי"],
  [/^טבעת · זרקון$/, "טבעת משובצת"],
  [/^טבעת · וינטג/, "טבעת בסגנון וינטג׳"],
  [/^תיק · ירח$/, "תיק בעיצוב ירח"],
  [/^תיק · פרח$/, "תיק בעיצוב פרח"],
  [/^מחזיק כרטיסים פרוותי · מחזיק מפתחות$/, "מחזיק כרטיסים עם מחזיק מפתחות"],
  [/^טייץ קרוסובר מתרחב במותן גבוהה/, "טייץ מתרחב עם חגורה מוצלבת"],
  [/^סט יוגה 2 חלקים/, "סט יוגה בשני חלקים"],
  [/^סט יוגה (לייבוש|לספורט)/, "סט יוגה"],
  [/^מכנסי טרנינג רחבים בסגנון/, "מכנסי טרנינג רחבים"],
  [/^נעלי בלט .*רשת/, "נעלי בלרינה מרשת"],
  [/^נעלי בלרינה שטוחות/, "נעלי בלרינה שטוחות"],
  [/^כפכפי נשים עם צווארון פרווה/, "כפכפים עם שוליים פרוותיים"],
  [/^כפכפי פרווה לנשים מתאימים/, "כפכפים במראה פרוותי"],
  [/^סט קליפס שיער כריש/, "סט קליפסים גדולים לשיער"],
  [/^זוג קליפסים לשיער · פולקה דוט/, "זוג קליפסים לשיער בהדפס נקודות"],
  [/^משקפי שמש וינטג' חתוליים|^משקפי עין חתול שיק/, "משקפיים בסגנון עין חתול"],
  [/^מנורת שולחן פטריות חמודה/, "מנורת שולחן בצורת פטרייה"],
  [/^(סט )?מברשות איפור רכות/, "מברשות איפור"],
  [/^צעיף מרובע לנשים עם תחושת משי/, "צעיף מרובע לנשים"],
  [/^תיק קניות מתקפל עמיד למים/, "תיק קניות מתקפל"],
];

export function styleTitle(product) {
  const title = String(product?.title || "").replace(/\s*·\s*/g, " · ").trim();
  const seller = String(product?.storeTitle || "");
  if (title === "שעון · נירוסטה" && /אוטומט|\bautomatic\b/i.test(seller) && !/לא אוטומט/.test(seller)) return "שעון יד אוטומטי";
  if (title === "עגילים" && /אבני חן אובליות/.test(seller)) return "עגילים עם אבנים אובליות";
  if (title === "קליפס שיער בצורת סרטן" && /גדול/.test(seller)) return "קליפס שיער גדול";
  if (title === "עגילים" && /^עגילי חישוק/.test(seller)) return "עגילי חישוק";
  return names.find(([rule])=>rule.test(title))?.[1] || "";
}

// Explicit seller attribution only. A style reference, logo or keyword is not a certificate.
export function sellerLabel(product) {
  const t = String(product?.storeTitle || "").trim();
  if (fashionBrand(t)) return fashionBrand(t);
  if (/compatible|inspired|replica|copy|for |בסגנון|בהשראת|מתאים ל|חיקוי|דמוי|רפליקה/i.test(t)) return "";
  const maker = ["Pagani Design", "Yhpup", "Attagems", "Smyoue"].find(s=>t.toLowerCase().startsWith(s.toLowerCase()+" "));
  return maker || "";
}

const brands = [
  ["Rolex","רולקס"],["Seiko","סייקו"],["Casio","קסיו"],["Timex","טיימקס"],["Omega","אומגה"],["COS","קוס"],["Delulu Watch","דלולו"],["adidas","אדידס"],["Nike","נייקי"],["Alo Yoga","אלו יוגה"],["lululemon","לולולמון"],
  ["UGG","אגג"],["ZARA","זארה"],["The North Face","נורת פייס"],["Chanel","שאנל"],
  ["Bottega Veneta","בוטגה ונטה"],["Ralph Lauren","ראלף לורן"],["Dr. Martens","דוקטור מרטינס"],
  ["Gucci","גוצ׳י"],["New Balance","ניו באלאנס"],["Puma","פומה"],["Prada","פראדה"],
  ["Dior","דיור"],["Calvin Klein","קלווין קליין"],["Tommy Hilfiger","טומי הילפיגר"],
];
const normalize = s=>String(s||"").normalize("NFKC").replace(/[׳’]/g,"'").replace(/\./g,"").replace(/\s+/g," ").trim().toLowerCase();
export function brandIn(text) {
  const words = " "+normalize(text).replace(/[^\p{L}\p{N}' ]/gu," ")+" ";
  return brands.find(pair=>pair.some(b=>words.includes(" "+normalize(b)+" ")))?.[0] || "";
}
const fashion = [
  [/\b(?:wristwatch(?:es)?|watches|watch)\b|שעו[נן]/,"שעון יד"],[/\b(?:boots?|booties)\b|מגפ/, "מגפיים"],[/\b(?:slippers?|slides?)\b|כפכפ|נעלי בית/,"כפכפים"],
  [/\b(?:sneakers?|running shoes)\b|סניקרס|נעלי ריצה/,"נעלי ספורט"],
  [/\b(?:shoes?|flats?|loafers?)\b|נעליים|נעלי /,"נעליים"],
  [/\b(?:leggings|tights)\b|טייץ/,"טייץ"],[/\b(?:handbags?|bags?|totes?)\b|תיק /,"תיק"],
  [/\b(?:jacket|coat|parka)s?\b|מעיל|ג[׳']קט/,"מעיל"],[/\b(?:sweaters?|knitwear)\b|סריג/,"סריג"],
  [/\b(?:hoodies?|sweatshirts?)\b|סווטשירט/,"סווטשירט"],[/\bshirts?\b|חולצ/,"חולצה"],
  [/\b(?:pants|sweatpants|joggers|trousers|jeans)\b|מכנסיים|מכנסי /,"מכנסיים"],[/\bdress(?:es)?\b|שמל[תה]/,"שמלה"],
  [/\bsocks?\b|גרביים/,"גרביים"],
];
export function fashionKind(text) {
  return fashion.find(([rule])=>rule.test(normalize(text)))?.[1] || "";
}
export function fashionBrand(text) {
  const t = normalize(text);
  if (!fashionKind(t) || /\b(?:replica|copy|dupe|style|inspired|compatible|fake|imitation|replacement|accessory|cover|case|laces|patch|sticker|logo|toy|doll|keychain|charm|mirror|aaa)\b|1\s*[:x]\s*1|מתאים ל|בסגנון|בהשראת|חיקוי|דמוי|רפליקה|כיסוי|מדבקה|מחזיק מפתחות|בובה|שרוך/i.test(t)) return "";
  const hits = brands.filter(pair=>pair.some(b=>t.startsWith(normalize(b)+" ") || t.endsWith(" "+normalize(b))));
  if(hits.length!==1 || brands.some(pair=>pair!==hits[0] && pair.some(b=>(" "+t+" ").includes(" "+normalize(b)+" ")))) return "";
  return hits[0][0];
}

// Only remove the declared label for separate checking of the remaining words.
export function withoutFashionLabel(text) {
  const brand=fashionBrand(text);
  const pair=brands.find(([en])=>en===brand);
  if (!pair) return text;
  const alias=pair.find(x=>normalize(text).startsWith(normalize(x)+" ") || normalize(text).endsWith(" "+normalize(x)));
  const words=text.trim().split(/\s+/);
  const n=alias.split(" ").length;
  return (normalize(text).startsWith(normalize(alias)+" ")? words.slice(n):words.slice(0,-n)).join(" ");
}
