// The identity audit of 6.12 (the owner: "every product it checks … reliable, verified, with no faults or weaknesses,
// a supreme value"). Every name below is a real one the radar showed, ranked or listed that day: the store gate's
// identity check (storeGate.js identityRefusal) must refuse each one that carries a brand, a licensed character, a
// collectible figure, the device it is "for", a seller's label or a copy claim, and pass each plain product name.
// Every surface that shows or posts a product asks the same check: the channel engine, the Radar Guardian (every product
// of the owner's, Studio-added too), the radar page's buy buttons and seller titles, the Wix page and its import file.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { frozenBrandName, identityRefusal, makerBrand, makerLabel, modelCode, moreBrandName, notListedKind, printableName, withoutMaker } from "../src/lib/growth/storeGate.js";
import { exportable } from "../src/lib/growth/radarExport.js";
import { freshOf, newKindsOf, watchOf } from "../src/lib/growth/wixRadar.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

// Refused on 6.12: where each was seen, and why.
const REFUSED = [
  // ranked for the owner's channel
  "מחזיק מפתחות מותאם אישית של Spotify Music Player תמונה",
  "דמות \"שרשרת איש\" – מלאך ושטן, דגם PVC בגובה 8 ס\"מ, סדרת \"ריזה ארק\", פסלון אספנות",
  // the waves' "legal alternative"
  "מטען אלחוטי מגנטי של Essager עבור iWatch 8 7 6 5 4 3 2 SE, מטען מהיר מגנטי נייד",
  "ערכת יישור אוטומטית זכוכית מחוסמת עבור ipad pro 11 12.9 מגן מסך עבור ipad מיני 6 5 4 סרט",
  // the kinds' buy picks
  "סטיק סומק לשפתיים וללחיים של רוד סקין",
  "רוד פוקט בלאש ליפ סטיק לשפתיים וללחיים",
  "צעצוע סקוושי אותנטי של וזלין בצורת קוביית גבינה ג'מבו",
  "פח אשפה לאחסון בדלת הקדמית של YZ עבור טסלה דגם Y YL",
  "עור כבש לכיסוי טעינה אלחוטית Magsafe עבור Samsung S26",
  "כיסוי טעינה אלחוטית מגנטי של Magsafe לאייפון 18 17 16 15",
  "צעצועי פרווה של פוגלר",
  "Monchhichi מצויר וחמוד",
  // the new products' pool
  "2026 New Limited Dockable Protective Cover for Switch 2,Back Case Protector for Switch2 Dock Game Accessories",
  "LAXASFIT 2026 New Smart Watch Bluetooth Calling Fitness Tracking Music Playback",
  "Golden Camel Men's High-top Snow Boots 2026 Winter New Thick-Soled Velvet Warm",
  "FSLE Women's Wide-leg Straight-leg Slim-fit Casual Pants with No Waistband New Style",
  "CHIC VEN New Women Cardigan Stand Collar Loose Casual Long Sleeved Top",
  "IVMI 2026 New 18 Pro Max Global Version Smartphone 3G Dual SIM",
  "BirdTree 93.8% Silk Satin Bra, Women Wire Free Lace Mesh",
  "Sumuyoo Satin Camisole Skirt 2026 Spring Summer New Item Lace Edge",
  "2026 New Arrival Schylling Needoh Nice Cube, Sensory Toys, Stress Relief Blocks",
  "MoKo 3 Pack Matte Slim Film Screen Protector for 6\" Kindle Basic 2026",
  "Nokia 235 4G Backup Phone 2SIM GSM 2.8-inch Bluetooth 5.0 FM Radio",
  "2026 NEW Game Love and Deepspace Sylus Caleb Xavier Rafayel Zayne 316 Stainless Steel 710ML Insulated",
  // listed on the site, or in its catalog copy
  "עגילי Smyoue מואסניט ורודים 0.2-3 קראט",
  "צמיד טניס מואסניט ATTAGEMS מצופה זהב לבן",
  "חולצת טי-שירט גדולה במיוחד Dukeen במשקל 280 גרם לגברים",
  "HTMCK – מכשיר הקלטת קול מיני, נפח אחסון 8GB/16GB",
  "חליפת ג'קט בומבר עם רוכסן בצבע אחיד לנשים מבית HH + מכנסי ולווט",
  "מכשירי איתור JSPTEC Airtag Bluetooth GPS עמידים במים בתקן IPX 5",
  "בקר משחק GameSir G8 Plus עבור נינטנדו סוויץ' 2",
  "מכנסיים רחבים במותן גבוהה מניילון SOISOU, בד חמאה רך במיוחד לנשים",
  "סט ספורט HISTELLO בעל 2 חלקים לנשים, חגורת גימנסטיקה",
  "שרשרת תליון לב מיני דקה בצבע זהב מפלדת אל-חלד 316L EILIECK לנשים",
  "סטים לבגדי ילדים ותינוקות IYEAL חורף פליז קז'ואל 2 חתיכות",
  "כיסויים לאייפונים",
];

// Plain products the radar showed the same day: they must keep passing.
const CLEAN = [
  "צעצוע לחיצה להפגת מתחים בצורת קפיברה עם נצנצים",
  "250ml מיני מועך שום חשמלי אלחוטי USB נטענת קוצץ ירקות",
  "16 טיפים מדבקת ציפורן ג'ל חצי מטופחת צבע טהור UV LED",
  "Halter Top Strappy Bra Shorts סט בגדי אימון יוגה לנשים",
  "ארבע עונות שיער אלסטי להקות בנות 4 ס מ ממתקים scrunchie",
  "תיק יפני חמוד Y2K Ita Bag לוליטה ילדה שקוף תיק כתף גדול נפח תיק צד קז'ואלי DIY תצוגה תיקי יד",
  "קוביית לוח עסיסי לתינוקות צעצועים חושיים מונטסורי",
  "תיק כרטיסי אשראי דק מתכתי דק לגברים ונשים עם חסימת Rfid Anti Blocking Smart ID Bank Card Holder",
  "מיקרופון דש אלחוטי מקצועי עם חיבור Type-C לסמארטפונים, מחשבים, טאבלטים, Plug and Play",
  "סיכת שיער גדולה בצבעים שונים, בסגנון בלוגר INS, קליפס שיער עבה מחומר PC",
  "צעצוע לחיץ בצורת כיסון נוצץ עם קופסה, כדור בצק TPR רך למשחק חושי",
  "נעלי בית פרוותיות לנשים, חמות ונעימות לחורף, עם סוליה רכה נגד החלקה מ-EVA",
  "בלוקים מגנטיים בגודל בינוני, צעצועי בנייה מגנטיים DIY STEM, ערכת משחק חינוכית לילדים",
  "טבעת זירקון מרקיזה קלאסית בסגנון אופנתי מכסף סטרלינג 925 לנשים",
  "2026 new Anti-scald Clip Silicone Kitchen Anti Scald Plate Bowl Dish Pot Holder",
  "2026 New Minimalist Thin Rings for Women Wedding Brilliant Cubic Zircon High Quality",
  "3 Gears Rabbit Electric Milk Bottle Shaker, USB Smart Intelligent Milk Powder Mixer",
  "Pure Desire Strapless Bra Women's Anti-Slip Wear-Outside Chest Wrap 2026 New Summer",
  "Women Cat Eye Sunglasses UV400 Y2K",
  "Faux fur bucket hat women",
];

test("every brand, character, figure, device and copy claim seen on 6.12 is refused; a seller's own label is never printed", () => {
  // 10.12 (the owner: "תפתח את סוג 2"): a seller's own label or model code passes the gate, but no page or post prints
  // it — printableName() refuses it and withoutMaker() takes it out of the shown name.
  for (const t of REFUSED) {
    if (identityRefusal(t)) continue;
    assert.equal(printableName(t), false, t);
    const shown = withoutMaker(t);
    assert.ok(!(makerBrand(shown) || modelCode(shown) || makerLabel(shown)), `${t} -> ${shown}`);
  }
});

test("the plain products seen the same day keep passing", () => {
  for (const t of CLEAN) assert.equal(identityRefusal(t), null, t);
});

test("the frozen list's names count only as words of their own (with Hebrew prefixes and plural endings)", () => {
  // Inside a longer word: never a brand.
  assert.equal(frozenBrandName("1/3/5 זוגות גרביים נשים בצבע אחיד, אופנתיות ויומיומיות"), null, "מיו מיו inside יומיומיות");
  assert.equal(frozenBrandName("Ultrasonic jewelry cleaner"), null, "sonic inside ultrasonic");
  assert.equal(frozenBrandName("Gift wrapper paper roll"), null, "rapper inside wrapper");
  assert.equal(frozenBrandName("מעמד לטלפון עם אפליקציה"), null, "אפל inside אפליקציה");
  // A word of its own, with a prefix or a plural ending: a brand.
  assert.ok(frozenBrandName("מגן מסך לאייפון 15"));
  assert.ok(frozenBrandName("זכוכית מחוסמת לשעון אפל"));
  assert.ok(frozenBrandName("Pineapple Apple Watch band"), "the whole word after a longer one");
  assert.ok(frozenBrandName("Nike style socks"));
});

test("the more names, the characters and the figures", () => {
  for (const t of ["for Switch 2 dock", "Tesla Model Y bin", "Vaseline squishy", "anime figure Naruto", "collectible figures set", "Spotify keychain", "Love and Deepspace bottle", "IPhone14Pro case"]) {
    assert.ok(moreBrandName(t) || frozenBrandName(t), t);
  }
  // A wall switch with two gangs is a switch, not the console.
  assert.equal(moreBrandName("Smart Wall Light Switch 2 Gang WiFi"), null);
  // A ring line named in quotes is not a character; a character named in quotes is.
  assert.equal(moreBrandName("טבעות כסף סטרלינג לנשים, סדרת \"ווייט\" חדשה"), null);
  assert.ok(moreBrandName("דמות \"גיבור\" מפלסטיק"));
});

test("a seller's label: in a Hebrew title any Latin name the translation kept; in an English title capitals or a capital inside", () => {
  assert.equal(makerLabel("עגילי Smyoue מואסניט ורודים"), "Smyoue");
  assert.equal(makerLabel("חליפת ג'קט בומבר לנשים מבית HH + מכנסי ולווט"), "HH");
  assert.equal(makerLabel("בקר משחק GameSir G8 Plus"), "GameSir");
  assert.equal(makerLabel("LAXASFIT 2026 New Smart Watch"), "LAXASFIT");
  assert.equal(makerLabel("CHIC VEN New Women Cardigan"), "VEN");
  assert.equal(makerLabel("BirdTree Silk Satin Bra"), "BirdTree");
  // Materials, sizes, technologies and styles every seller writes.
  for (const t of ["תיק עשוי PU שחור", "מטען USB Type-C", "סיכת שיער בסגנון בלוגר INS", "צעצוע ASMR למבוגרים", "חיטוי UV מתקפל", "Wireless Earbuds Bluetooth 6.0 HiFi", "USB LED DIY Kit", "WOMEN WINTER BOOTS WARM FUR"]) {
    assert.equal(makerLabel(t), null, t);
  }
});

test("a tool gun is a tool; every other gun stays a weapon", () => {
  assert.equal(notListedKind("380ML תרסיס קיטור K5 אלחוטי ריסוס חיטוי אקדח ריסוס"), false);
  assert.equal(notListedKind("Mini massage gun for muscles"), false);
  assert.equal(notListedKind("Hot glue gun 20W"), false);
  assert.equal(notListedKind("אקדח עיסוי נטען"), false);
  assert.equal(notListedKind("Airsoft gun toy"), true);
  assert.equal(notListedKind("אקדח מים לילדים"), true);
});

test("the Wix import file and the Wix page leave a brand-named find out", () => {
  const f = (id, title) => ({ id, title, price: 20, image: "https://ae01.alicdn.com/x.jpg" });
  assert.equal(exportable(f("1005001", "Faux fur bucket hat women")), true);
  assert.equal(exportable(f("1005002", "LAXASFIT 2026 New Smart Watch")), false);
  const board = {
    fresh: {
      risers: [f("1005001", "Faux fur bucket hat women"), f("1005002", "Golden Camel snow boots")],
      watch: [{ ...f("1005003", "Sumuyoo satin skirt"), dayN: 2, exit: "RUNNING" }, { ...f("1005004", "Ribbed crew socks"), dayN: 3, exit: "RUNNING" }],
    },
    kinds: { list: [{ en: "satin skirt", members: 3, samples: [f("1005005", "CHIC VEN satin skirt"), f("1005006", "Satin midi skirt women")] }] },
  };
  assert.deepEqual(freshOf(board).map((r) => r.id), ["1005001"]);
  assert.deepEqual(watchOf(board).map((w) => w.id), ["1005004"]);
  assert.deepEqual(newKindsOf(board)[0].samples.map((s) => s.id), ["1005006"]);
});

test("the radar page prints and links a store title only when its name is clean, and a kind's store button only when the gate promotes it", () => {
  const radar = read("src/components/discover/radar.jsx");
  assert.match(radar, /export const cleanTitle = \(title\) => printableName\(title\);/);
  assert.match(radar, /return !keptOut\(c\) && PROMOTING\.includes\(c\.action\) \? "buy" : "measure";/);
  assert.match(radar, /\{pick === "buy" \? \(/, "the kind's buy pick");
  assert.match(radar, /\{x\.buy && cleanTitle\(x\.title\) \? \(/, "the takeoff's open picks");
  assert.match(radar, /cta=\{cleanTitle\(r\.title\) \? <a href=\{r\.buy\}/, "the new products");
  assert.match(radar, /k\.samples\.filter\(\(m\) => cleanTitle\(m\.title\)\)/, "the new kinds' listings");
  assert.match(radar, /\{w\.alt && cleanTitle\(w\.alt\.title\) \? \(/, "the waves' legal alternative");
  assert.match(radar, /\{c\.buy && cleanTitle\(c\.title\) \? <a href=\{c\.buy\}/, "the crowd's checks");
  assert.match(radar, /cleanTitle\(w\.title\) \? <a href=\{`https:\/\/www\.aliexpress\.com\/item\/\$\{w\.id\}\.html`\}/, "the finds watched after they were found");
});
