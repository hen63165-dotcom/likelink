import { fashionBrand } from "../styleNames.js";
// 🚪 The store's gate (the owner, 1.12: "check again and again, 100%, that the radar's rules hold — never a product
// the market is saturated with, in any form; only hot trends, only hot hits on the site"). One gate for every product
// LikeLink adds or posts outside the radar's own sealed discoveries: the trend shelf and the owner's channel.
//
// It applies the radar's own rules, exactly as the radar applies them, and adds no threshold of its own:
//   • hot now — the item's 30-day orders rose ≥ +10% a week against a reading 3–14 days older, with ≥ 300 orders
//     (radarOpportunity.js itemMomentum, HOT); one reading is UNVERIFIED, never hot;
//   • a rise beyond counting noise — p ≤ 0.05 against a flat week (freshRisers.js growthEvidence, as the channel
//     engine asks it);
//   • not saturated — under 5,000 orders in 30 days (saturation.js isMass), and the store's listings for the item's
//     own most specific name ≤ 2,000 with no tiktok / viral / trending / amazon in Google's US suggestions
//     (freshRisers.js unknownCheck); a check that could not be read is never open;
//   • never a brand, a character, an unlisted kind or a copy claim (deals.js; the owner's rule of 27.11: the look,
//     never the name, the logo or "1:1").
//
// One gap the audit of 1.12 found, closed here: a listing named by its maker's brand and model ("Magcubic HY300 Pro",
// "QCY Crossky C50i") has the model as its most specific name, and few sellers write a model, so a projector sold by
// thousands read as 17 similar listings and was posted on 26.11. A brand or model code in the title is refused
// before the market is read (`brand_or_model`), the same way a famous brand is.
import { brandWord, hasBrandName, isNotListedKind } from "./deals.js";
import { isMass, SATURATION } from "./saturation.js";
import { distinctPhrase, growthEvidence, phraseCounts, unknownCheck } from "./freshRisers.js";
import { HOT, itemMomentum } from "./radarOpportunity.js";

export const STORE_GATE = Object.freeze({
  noiseP: 0.05, // channelEngine.js ENGINE.noiseP
  minOrders: HOT.minOrders,
  risingWeek: HOT.risingWeek,
  massOrders: SATURATION.massOrders,
  maxSimilar: SATURATION.maxSimilar,
});

// A copy claim, in English or Hebrew ("1:1", "replica", "original", "אחד לאחד"): a counterfeit, never listed.
export const COPY_CLAIM = /(?<![\p{L}\d])(1\s*:\s*1|replica|copy|dupe|original|authentic|designer|luxury\s*brand|top\s*quality\s*brand|aaa|super\s*copy|mirror\s*quality|אחד\s*לאחד|רפליקה|העתק|מקורי(?:ת|ים|ות)?|אותנטי(?:ת|ים|ות)?)(?![\p{L}\d])/iu;

// Makers' own brands that AliExpress listings carry in the title (electronics, watches, cameras). They are real brands,
// not imitations, but a post never names a brand, and their model is the only "most specific name" the market check
// would read. Lower case; Latin and the Hebrew spellings the store's translation used.
const MAKER_BRANDS = /(?<![\p{L}\d])(magcubic|qcy|crossky|baseus|ugreen|anker|soundcore|haylou|soundpeats|edifier|hoco|remax|joyroom|orico|vention|essager|toocki|blitzwolf|colmi|kospet|zeblaze|kieslect|mibro|imilab|lige|curren|naviforce|poedagar|skmei|olevs|pagani\s*design|cadisen|benyar|megir|transpeed|wanbo|hongtop|dreame|roborock|ecovacs|ulanzi|neewer|godox|boya|insta360|dji|hollyland|jisulife|tinsol|thinkplus|awei|tronsmart|bluedio|havit|onikuma|aula|redragon|royal\s*kludge|epomaker|ajazz|machenike|fifine|maono|lenovo|gamesir|golden\s*camel|sumuyoo|birdtree|moko|chic\s*ven|smyoue|attagems|histello|soisou|eilieck|iyeal|dukeen|htmck|jsptec|laxasfit|fsle|ivmi|מגקוביק|תינסול|לנובו)(?![\p{L}\d])/iu;

// A model code: letters then digits ("HY300", "LP40", "AX210"), two letters or more with two digits or more, or three
// digits or more. Material, safety and socket codes every seller writes are never a model.
const CODE = /(?<![\p{L}\d.])([A-Za-z]{1,4})(\d{2,5})([A-Za-z]{0,3})(?![\p{L}\d])/gu;
const NOT_A_MODEL = /^(dc\d+v?|ac\d+v?|kn\d{2}|ffp\d|eu\d{2}|us\d{1,2}|uk\d{1,2}|uv\d+|ip\d{2}|ipx\d+|s9\d\d|cr\d{4}|lr\d{2}|ag\d{1,2}|sr\d{3}|pd\d{2}w?|qc\d+|gu\d{2}|mr\d{2}|rj\d{2}|sus\d{3}|aisi\d{3}|iso\d+|smd\d+|ws\d{4}|rgb\d+|usb\d+|hdmi\d+|ddr\d+|pm\d+|n\d{2}|m\d{2}|g\d{2}|e\d{2}|h\d{2}|t\d{2}|a\d{2}|cm\d*|mm\d*|ml\d*|kg\d*|pcs\d*|w\d{2,4}|v\d{2})$/i;

/** The maker's brand word in a title (lower case), or null. */
export function makerBrand(title = "") {
  const m = String(title || "").match(MAKER_BRANDS);
  return m ? m[1].toLowerCase().replace(/\s+/g, " ") : null;
}

/** The first model code in a title ("HY300"), or null. */
export function modelCode(title = "") {
  for (const m of String(title || "").matchAll(CODE)) {
    const [whole, letters, digits] = m;
    if (NOT_A_MODEL.test(whole)) continue;
    if ((letters.length >= 2 && digits.length >= 2) || digits.length >= 3) return whole;
  }
  return null;
}

// A seller's own label is no name for a kind of product (the audit of 1.12: "EILIECK 316L … heart pendant" read as
// "eilieck thin", 5 listings; "IYEAL Children's …" as "iyeal children's", 225; "Lnngy Certified …" as "lnngy
// certified", 315 — each a saturated kind measured by its seller's label). Before the market read, a word written in
// capitals (four letters or more) and a title's first word that no other title in the pool uses are taken out.
const LEAD = /^\s*(?:\d+\s*(?:pcs|pc|pieces|piece|set|sets|pairs?)?\s*[,:-]?\s*)?([A-Za-z][A-Za-z'’]+)/i;
const latinWords = (t) => String(t || "").toLowerCase().match(/[a-z][a-z'’]+/g) || [];

/** Pure: how many pool titles use each Latin word (each title counted once). */
export function wordCounts(titles = []) {
  const df = new Map();
  for (const t of Array.isArray(titles) ? titles : []) for (const w of new Set(latinWords(t))) df.set(w, (df.get(w) || 0) + 1);
  return df;
}

/** A store title without its seller's label (capitals, or a first word no other title uses). */
export function withoutSellerLabel(title = "", words = new Map()) {
  let t = String(title || "").replace(/(?<![\p{L}\d])[A-Z]{4,}(?![\p{L}\d])/gu, " ");
  const lead = LEAD.exec(t)?.[1];
  if (lead && lead.length >= 4 && /^[A-Z]/.test(lead) && (words.get(lead.toLowerCase()) || 0) < 2) t = t.replace(lead, " ");
  return t.replace(/\s+/g, " ").trim();
}

/** Pure: the pool's word and phrase counts, seller labels taken out first (for `marketPhrase`). */
export function marketPool(titles = []) {
  const words = wordCounts(titles);
  return { words, df: phraseCounts((Array.isArray(titles) ? titles : []).map((t) => withoutSellerLabel(t, words))) };
}

/** The name the market is read by: the radar's most specific phrase (freshRisers.js distinctPhrase) of the title
 * without its seller's label, against a pool of titles. Null when no product phrase is left (then unread, never open). */
export function marketPhrase(title = "", pool = marketPool([])) {
  return distinctPhrase(withoutSellerLabel(title, pool.words), pool.df);
}

// ── The audit of 6.12 (the owner: "every product it checks … reliable, verified, with no faults or weaknesses, a
// supreme value"). The identity check let through names the frozen famous-brand list (deals.js) does not hold: a
// Spotify keychain and a "Chainsaw Man" collectible figure ranked for the channel; an iPad screen protector, a Switch 2
// dock and an iWatch charger offered as the waves' legal alternative; a Tesla door bin, Vaseline and Rhode Skin as the
// kinds' picks; and the sellers' own labels (HTMCK, HH, Dukeen, Smyoue) on products the site lists. Three more
// readings close them, beside the frozen list, which stays exactly as sealed:
//   • more famous names, in English and in the Hebrew spellings the store's translation writes, the device a listing
//     is "for" included (a listing that names the iPad sells on the brand);
//   • a collectible figure, or a character named in quotes or by its series: a licensed character, almost always;
//   • a seller's or maker's label: in a Hebrew title, a Latin word the translation kept as a name (a lone capitalised
//     word, a word in capitals, a word with a capital inside, or a word after "של / מבית / מאת"); in an English
//     title, a word in capitals of four letters or more, or with a capital inside — each unless it is a material,
//     size, technology, style or product word every seller writes (GENERIC_LATIN).

// Hebrew letters a word can carry in front of it (ו ה ל ב כ מ ש), at most two.
const HE_PREFIX = "[והלבכמש]{0,2}";
const MORE_BRANDS_EN = [
  // dolls and toy lines (the owner, 8.12: "תוסיף את Bratz לרשימה")
  "bratz",
  // devices and platforms a listing is sold "for"
  "spotify", "i-?phone\\d\\w*", "ipads?", "ipod", "i-?watch", "apple\\s*(?:watch|pencil|tv)", "air\\s*tags?", "mag\\s*safe", "imac", "homepod",
  "galaxy\\s*(?:s\\d{1,2}|z\\s*(?:flip|fold)\\s*\\d*|a\\d{2}|note\\s*\\d*|tab|buds|watch)", "google\\s*(?:pixel|nest|home)", "pixel\\s*\\d{1,2}(?:\\s*(?:pro|a))?",
  "switch\\s*2(?!\\s*(?:gang|ways?|pcs|pack|pieces|buttons?|keys?|channels?|positions?|pins?|holes?))", "switch2", "switch\\s*(?:oled|lite)", "joy-?cons?", "steam\\s*deck", "dualsense", "dualshock", "ps[345]",
  "alexa", "echo\\s*dot", "chromecast", "roku", "fire\\s*tv",
  // cars
  "tesla", "bmw", "mercedes(?:-?benz)?", "porsche", "ferrari", "lamborghini", "audi", "toyota", "volkswagen", "hyundai", "land\\s*rover", "range\\s*rover", "harley(?:-?davidson)?",
  // beauty
  "vaseline", "cerave", "cosrx", "medicube", "anua", "beauty\\s*of\\s*joseon", "skin1004", "innisfree", "sulwhasoo", "olaplex", "moroccanoil", "k[eé]rastase", "maybelline",
  "l'?or[eé]al", "nivea", "clinique", "lanc[oô]me", "est[eé]e\\s*lauder", "urban\\s*decay", "too\\s*faced", "nyx", "revlon", "rimmel", "sephora", "the\\s*ordinary",
  "la\\s*roche-?posay", "kiehl'?s", "bioderma", "mac\\s*cosmetics", "summer\\s*fridays", "tatcha",
  // fashion, shoes, bags, drinkware
  "uniqlo", "levi'?s", "wrangler", "carhartt", "bape", "palm\\s*angels", "timberland", "dr\\.?\\s*martens", "doc\\s*martens", "golden\\s*goose", "valentino", "givenchy",
  "moncler", "canada\\s*goose", "stone\\s*island", "fila", "umbro", "kate\\s*spade", "marc\\s*jacobs", "tory\\s*burch", "goyard", "pol[eè]ne", "jw\\s*pei", "telfar",
  "owala", "hydro\\s*flask", "jibbitz", "salomon", "oakley", "mizuno", "saucony", "skechers",
  // tech and home appliances
  "logitech", "razer", "corsair", "steelseries", "hyperx", "oppo", "realme", "motorola", "nokia", "oura", "canon", "nikon", "fujifilm", "instax", "polaroid",
  "sennheiser", "marshall", "bang\\s*&?\\s*olufsen", "skullcandy", "philips", "braun", "bosch", "makita", "dewalt", "ryobi", "black\\s*\\+?\\s*decker", "k[aä]rcher",
  "nutribullet", "keurig", "de'?longhi", "smeg", "kitchenaid", "le\\s*creuset", "tupperware", "ikea",
  // networks, food and drink, sport
  "tik\\s*tok", "youtube", "instagram", "facebook", "whatsapp", "netflix", "mcdonald'?s", "coca-?cola", "pepsi", "red\\s*bull", "monster\\s*energy",
  "nba", "nfl", "fifa", "real\\s*madrid", "manchester\\s*united", "messi", "ronaldo", "juventus", "lakers",
  // characters, series, games and collectible toys
  "re\\s*:?\\s*zero", "demon\\s*slayer", "kimetsu", "jujutsu(?:\\s*kaisen)?", "dragon\\s*ball", "goku", "sailor\\s*moon", "ghibli", "totoro", "spirited\\s*away",
  "attack\\s*on\\s*titan", "my\\s*hero\\s*academia", "death\\s*note", "hunter\\s*x\\s*hunter", "genshin", "honkai", "league\\s*of\\s*legends", "valorant", "fortnite",
  "roblox", "among\\s*us", "five\\s*nights", "fnaf", "squid\\s*game", "wednesday\\s*addams", "stranger\\s*things", "batman", "superman", "wonder\\s*woman",
  "avengers", "iron\\s*man", "hulk", "captain\\s*america", "deadpool", "groot", "baby\\s*yoda", "grogu", "mandalorian", "darth\\s*vader", "minions?",
  "despicable\\s*me", "sponge\\s*bob", "patrick\\s*star", "bluey", "cocomelon", "toy\\s*story", "buzz\\s*lightyear", "lilo", "mickey(?:\\s*mouse)?", "minnie(?:\\s*mouse)?",
  "winnie\\s*the\\s*pooh", "snoopy", "garfield", "pompompurin", "pochacco", "keroppi", "hangyodon", "badtz-?maru", "super\\s*mario", "mario\\s*(?:kart|bros)", "luigi",
  "zelda", "kirby", "yu-?gi-?oh", "digimon", "tamagotchi", "care\\s*bears", "smurfs?", "bratz", "lol\\s*surprise", "polly\\s*pocket", "hot\\s*wheels",
  "optimus\\s*prime", "transformers?\\s*(?:toys?|robots?|figures?|movie)", "gundam", "power\\s*rangers", "ninja\\s*turtles", "tmnt", "hogwarts", "lord\\s*of\\s*the\\s*rings",
  "game\\s*of\\s*thrones", "simpsons", "rick\\s*and\\s*morty", "south\\s*park", "shrek", "pop\\s*mart", "skullpanda", "jellycat", "squishmallows?", "sonny\\s*angels?",
  "smiski", "be@?rbrick", "kaws", "hirono", "dimoo", "funko", "nendoroid", "figma\\s*(?:figure|action)", "pixar", "marvel\\s*legends",
  "nee\\s*doh", "schylling", "monchhichi", "fugglers?",
  "love\\s*and\\s*deep\\s*space", "deepspace", "blue\\s*lock", "haikyuu", "spy\\s*x\\s*family", "frieren", "tokyo\\s*revengers", "oshi\\s*no\\s*ko", "evangelion",
  "hatsune\\s*miku", "vocaloid", "hololive", "arknights", "zenless", "wuthering\\s*waves", "honor\\s*of\\s*kings",
];
const MORE_BRANDS_HE = [
  "ברץ",
  "ספוטיפיי?", "אייפונים", "אייפדים", "אייפד", "איי\\s*פד", "אייפוד", "אייווטש", "אייוואץ'?", "אפל\\s*ווטש", "איירטאג", "אייר\\s*טאג", "מגסייף", "מג\\s*סייף", "גוגל\\s*פיקסל",
  "נינטנדו", "סוויץ'?\\s*(?:2|OLED|לייט)", "סוויטץ'?\\s*2", "ג'וי\\s*קון", "סטים\\s*דק", "דואלסנס", "דואל\\s*סנס",
  "טסלה", "מרצדס", "פורשה", "פרארי", "למבורגיני", "אאודי", "טויוטה", "פולקסווגן", "יונדאי", "ב\\.מ\\.וו",
  "ווזלין", "וזלין", "רוד\\s*(?:סקין|ביוטי|פוקט)", "סראווה", "סרווה", "קוסרקס", "ניוואה", "לוריאל", "מייבלין", "קליניק", "לנקום", "אסתי\\s*לאודר", "אולפלקס",
  "פראדה", "פנדי", "ורסאצ'ה", "בלנסיאגה", "סן\\s*לורן", "מייקל\\s*קורס", "הרמס", "ואן\\s*קליף", "ג'יבנשי", "ולנטינו", "מונקלר", "בורברי",
  "סלין", "בוטגה", "ז'קמוס", "לונגשאן", "לקוסט", "קונברס", "קרוקס", "הוקה", "נורת'\\s*פייס", "סטוסי", "גוצי", "פומה", "אנדר\\s*ארמור", "ג'ימשארק", "אלו\\s*יוגה",
  "ג'י\\s*שוק", "דייסון", "סטנלי", "לגו", "יוניקלו", "ליוויס", "טימברלנד", "ד\"ר\\s*מרטינס", "דוקטור\\s*מרטינס", "סקצ'רס", "קנדה\\s*גוס",
  "לוג'יטק", "פיליפס", "מקיטה", "דיוולט", "קרשר", "נוטריבולט", "דלונגי", "קיצ'נאייד", "טאפרוור", "איקאה", "קאנון", "ניקון", "פוג'יפילם", "אינסטקס", "פולארויד",
  "טיק\\s*טוק", "טיקטוק", "יוטיוב", "אינסטגרם", "פייסבוק", "וואטסאפ", "נטפליקס", "מקדונלדס", "קוקה\\s*קולה", "פפסי", "רד\\s*בול",
  "מסי", "רונאלדו", "ריאל\\s*מדריד", "מנצ'סטר\\s*יונייטד", "יובנטוס",
  "איש\\s*המסור", "נארוטו", "וואן\\s*פיס", "דר[א]?גון\\s*בול", "גוקו", "סיילור\\s*מון", "קוטל\\s*השדים", "ג'וג'וטסו", "ג'וג'וצו", "טוטורו", "ג'?יבלי",
  "התקפת\\s*הטיטאנים", "ב[א]?טמן", "סופרמן", "וונדר\\s*וומן", "הנוקמים", "איירון\\s*מן", "האלק", "קפטן\\s*אמריקה", "דדפול", "בייבי\\s*יודה", "דארת'\\s*ויידר",
  "מיניונים", "גנוב\\s*על\\s*הירח", "בוב\\s*?ספוג", "בלואי", "קוקומלון", "צעצוע\\s*של\\s*סיפור", "באז\\s*שנות\\s*אור", "מיני\\s*מאוס", "פו\\s*הדב", "וויני\\s*הפו",
  "סנופי", "גארפילד", "סופר\\s*מריו", "מריו\\s*קארט", "קירבי", "יו-?גי-?הו", "דיג'ימון", "טמגוצ'י", "דובוני\\s*אכפת\\s*לי", "ה?דרדסים", "בראץ", "הוט\\s*ווילס",
  "רובוטריקים", "גאנדם", "פאוור\\s*ריינג'רס", "צבי\\s*הנינג'ה", "הוגוורטס", "שר\\s*הטבעות", "משחקי\\s*הכס", "הסימפסונים", "ריק\\s*ומורטי", "פופ\\s*מארט",
  "ג'ליקאט", "סקווישמלו", "סוני\\s*אנג'ל", "סמיסקי", "קאווס", "פאנקו", "רובלוקס", "פורטנייט", "מיינקר[א]?פט", "אמונג\\s*אס", "משחקי\\s*הדיונון", "וו?נסדיי",
  "דברים\\s*מוזרים", "רה\\s*זירו", "ריזירו", "מארוול", "פיקסאר", "מלחמת\\s*הכוכבים", "סטאר\\s*וורס", "מונצ'יצ'י", "פוגלר", "פאגלר",
];
const MORE_NAMES = new RegExp(
  `(?<![\\p{L}\\d])(?:(?:${MORE_BRANDS_EN.join("|")})|${HE_PREFIX}(?:${MORE_BRANDS_HE.join("|")}))(?![\\p{L}\\d])`,
  "iu",
);
// A collectible figure, or a character named in quotes or by its series ("דמות "שרשרת איש" … סדרת "ריזה ארק"").
const CHARACTER_MERCH = /(?<![\p{L}\d])(?:(?:anime|manga|pvc|action|collectible|collectable|collector'?s?|gk)\s*(?:figures?|figurines?|statues?|model\s*(?:kits?|toys?))|nendoroid|figma)(?![\p{L}\d])|(?<![\p{L}\d])(?:פסלוני?\s*(?:ה)?אספנות|(?:דמות|דמויות|בובת|בובות)\s*(?:ה)?אספנות|(?:דגם|דמות|פסלון)\s*PVC|(?:דמות|דמויות|פסלון|פסלוני|בובת|פיגורת|פיגורות)\s*(?:ה)?(?:אנימה|מנגה|אקשן)|(?:דמות|דמויות)\s*["“”״]|(?:מסדרת|מהסדרה|סדרת|הסדרה)\s*["“”״][^"“”״]{1,40}["“”״][^]{0,80}?(?:פסלון|פסלוני|דמות|דמויות|בובת|אספנות|PVC))/iu;

/** A famous name the frozen list misses, a licensed character or a collectible figure (lower case), or null. */
export function moreBrandName(title = "") {
  const t = norm(title);
  const m = t.match(MORE_NAMES) || t.match(CHARACTER_MERCH);
  return m ? m[0].toLowerCase().replace(/\s+/g, " ").trim() : null;
}

// Words every seller writes in Latin letters, which never name a maker: materials, sizes, units, technologies,
// standards, styles, and product words the store's translation sometimes keeps. Lower case, letters only.
const GENERIC_LATIN = new Set(`usb led leds uv uva uvb uvc ai pu pc pvc abs eva tpr tpu tpe epe pp pe pet petg pla ps pa pmma pom nbr gps rgb rgbw rgbic hd uhd fhd
  hdr lcd oled amoled qled ips tft tws anc enc nfc sd tf id otg aux dc ac pd qc eu us uk il xs xl xxl xxxl xxxxl cm mm ml kg pcs diy ins asmr rfid hdmi wifi wi fi bt
  ble ios android windows linux ce fda spf upf bpa tv dj vr ar abc sos ok vip cpu gpu ram rom ssd hdd pir ir sim esim aa hifi rf smd cob cnc oem odm mdf pcb lte ecg
  ems tens ipl ph ppm atx itx mah kwh db mw kw mhz ghz hz ipx ip ntc ptc mos mosfet dac adc mcu cctv ptz nvr dvr ahd poe wan lan ups mppt pwm bms ev obd obdii sae iso
  ansi din sus aisi rohs fcc ul etl gmp ccc kc ukca cb qi ssr hepa ptfe tpee nmn jk dk dk
  type typec bluetooth kawaii boho bohemian vintage retro chic bling punk gothic goth lolita harajuku emo preppy aesthetic cottagecore streetwear techwear grunge
  steampunk unisex oversize oversized plus size mini maxi midi pro max lite ultra smart magic love happy mom dad baby kids girl girls boy boys women woman men man
  ladies lady sexy cute fashion style styles premium sport sports fitness yoga gym pilates new hot sale free best top gift gifts set sets pack lot super mega
  wireless portable home kitchen outdoor indoor winter summer spring autumn fall black white pink red blue green gold silver rose beige brown grey gray purple
  yellow orange nude khaki navy simple classic elegant luxury quality high hiphop hip hop rock disco party wedding powerbank soundbar ebook esports ndfeb lipo
  nimh nicd lifepo montessori fidget squishy mochi jelly matcha boba nano air pop it scrunchie scrunchies crop tops tee tees hoodie hoodies jogger joggers
  legging leggings sneaker sneakers tote clutch choker beanie balaclava cardigan blazer jumpsuit romper bodysuit bralette bikini tankini kimono poncho caftan
  sarong halter strappy bra shorts selfie vlog blogger influencer stem steam arrival arrivals limited edition genuine warm soft thick thin long short
  large small big wholesale fast express shipping seller official brand handmade custom trendy trend viral popular unique special exclusive`.trim().split(/\s+/));

const HEB_LETTER = /[א-ת]/;
const LATIN_TOKEN = /^[A-Za-z][A-Za-z'’&.-]*[A-Za-z]$/;
const norm = (t) => String(t || "").replace(/[׳’‘`´]/g, "'").replace(/[״“”]/g, '"');
const isGeneric = (word) => {
  const key = word.toLowerCase().replace(/[^a-z]/g, "");
  if (GENERIC_LATIN.has(key)) return true;
  const parts = word.toLowerCase().split(/[^a-z]+/).filter(Boolean);
  return parts.length > 0 && parts.every((p) => p.length < 2 || GENERIC_LATIN.has(p));
};
const letters = (word) => word.replace(/[^A-Za-z]/g, "");
const isCaps = (word) => /^[A-Z]{2,}$/.test(letters(word));
const isCamel = (word) => /[a-z][A-Z]/.test(word);
// A word after "של / מבית / מאת / מתוצרת / מהמותג" names who made it.
const LABEL_AFTER = /(?:^|[\s,(–-])(?:של|מבית|מאת|מתוצרת|מהמותג|המותג|מותג)\s+["“”״']?([A-Za-z][A-Za-z&'’.-]*[A-Za-z])/u;

/**
 * A seller's or maker's own label in a title (as written), or null. Pure. In a Hebrew title the store's translation
 * keeps a name in Latin letters; in an English title every word is capitalised, so only a word in capitals of four
 * letters or more ("LAXASFIT", "FSLE") or with a capital inside ("GameSir") is read as a label, and a title written
 * mostly in capitals is read by its capital-inside words only.
 */
export function makerLabel(title = "") {
  const t = norm(title);
  const tokens = t.split(/\s+/).map((w) => w.replace(/^[^\p{L}\d]+|[^\p{L}\d]+$/gu, "")).filter(Boolean);
  const kind = (w) => (HEB_LETTER.test(w) ? "he" : LATIN_TOKEN.test(w) ? "latin" : "other");
  const kinds = tokens.map(kind);
  const hebrew = (t.match(/[א-ת]/g) || []).length >= 3;
  if (hebrew) {
    const after = LABEL_AFTER.exec(t);
    if (after && !isGeneric(after[1])) return after[1];
    for (let i = 0; i < tokens.length; i++) {
      const w = tokens[i];
      if (kinds[i] !== "latin" || isGeneric(w)) continue;
      if (isCaps(w) || isCamel(w)) return w;
      const alone = kinds[i - 1] !== "latin" && kinds[i + 1] !== "latin";
      if (alone && /^[A-Z][a-z]/.test(w)) return w;
    }
    return null;
  }
  const latin = tokens.filter((w, i) => kinds[i] === "latin");
  const mostlyCaps = latin.filter(isCaps).length * 2 >= latin.length;
  // A seller's label leads the title ("CHIC VEN New Women …", "IVMI 2026 …"): a word in capitals among its first three.
  const lead = tokens.slice(0, 3).filter((w, i) => kinds[i] === "latin");
  for (const w of latin) {
    if (isGeneric(w) || isGeneric(w.replace(/([a-z])([A-Z])/g, "$1 $2"))) continue;
    if (isCamel(w)) return w;
    if (!mostlyCaps && isCaps(w) && (letters(w).length >= 4 || lead.includes(w))) return w;
  }
  return null;
}

// The frozen list reads some names as parts of longer words ("מיו מיו" inside "יומיומיות", "אפל" inside "אפליקציה",
// "sonic" inside "ultrasonic", "rapper" inside "wrapper"). A name counts here only as a word of its own: in Hebrew with
// up to two prefix letters (לאייפון) and a plural or possessive ending (אייפונים); in Latin letters with an "s" or "es".
const HE_ENDING = /^(?:ים|ות|ית|י|ה)?$/u;
const LATIN_ENDING = /^(?:s|es|'s)?$/iu;
/** The frozen famous-brand list (deals.js, read only) with names inside longer words left out. */
export function frozenBrandName(title = "") {
  let t = String(title || "");
  for (let i = 0; i < 8 && hasBrandName(t); i++) {
    const word = brandWord(t);
    const at = word ? t.toLowerCase().search(new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s*"), "u")) : -1;
    if (at < 0) return word || "brand";
    const end = at + t.slice(at).toLowerCase().match(new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s*"), "u"))[0].length;
    const before = /[\p{L}\d]+$/u.exec(t.slice(0, at))?.[0] || "";
    const after = /^[\p{L}\d'’]+/u.exec(t.slice(end))?.[0] || "";
    const hebrew = HEB_LETTER.test(word);
    const whole = hebrew ? /^[והלבכמש]{0,2}$/u.test(before) && HE_ENDING.test(after) : !before && LATIN_ENDING.test(after);
    if (whole) return word;
    t = `${t.slice(0, at)}${" ".repeat(end - at)}${t.slice(end)}`;
  }
  return null;
}

// The frozen list of kinds the site never lists reads "gun" / "אקדח" as a weapon; a spray, steam, glue, heat, massage
// or nail gun is a tool (the audit of 6.12: a disinfection spray gun on the site read as a weapon). Those phrases are
// taken out before the frozen check; every other reading of the word stays a weapon.
const TOOL_GUN = /(?<![\p{L}\d])(?:(?:spray|steam|glue|hot\s*glue|heat|massage|massager|nail|caulking|caulk|paint|foam|staple|soldering|airbrush|fascia|percussion)\s*guns?|guns?\s*(?:spray|sprayer|massager))(?![\p{L}\d])|(?<![\p{L}\d])[והלבכמש]{0,2}אקדח\s*(?:ה)?(?:ריסוס|קיטור|דבק|הדבקה|חום|עיסוי|סיליקון|מסמרים|סיכות|קצף|צבע|הלחמה|חיטוי)|(?:ריסוס|חיטוי|קיטור|עיסוי|דבק)(?:\s+\S+){0,2}?\s+אקדח(?![\p{L}\d])/giu;
/** The frozen unlisted-kind check (deals.js, read only) with tool guns taken out first. */
export function notListedKind(title = "") {
  const t = String(title || "");
  return isNotListedKind(t) && isNotListedKind(t.replace(TOOL_GUN, " "));
}

/** Why a title can never be listed or posted, or null: brand, maker's brand or model, unlisted kind, copy claim. */
// Licensed characters by their Hebrew names, and by the store's own word-for-word machine translations of them
// (6.12: the channel posted a "Chainsaw Man" figure titled "דמות 'שרשרת איש' – מלאך ושטן, דגם PVC": the English name is
// in deals.js, its Hebrew translation was in no list). Collectible PVC figures are character merchandise almost always,
// so a figure word beside PVC, "collectible" or anime/manga words refuses the title too.
export const CHARACTER_HE = /(שרשרת\s*איש|איש\s*(ה)?מסור|צ'?יינסו|נארוטו|נרוטו|וואן\s*פיס|חתיכה\s*אחת|דרגון\s*בול|כדור\s*(ה)?דרקון|גוקו|לופי|קוטל(י)?\s*(ה)?שדים|מתקפ(ה|ת)\s*(על\s*)?(ה)?טיטאנ(ים|ים)?|ג'וג'וטסו|ג'וג'וצו|גוג'ו|דמון\s*סלייר|האנטר\s*x|ספיי\s*x|ג'נשין|זלדה|סופר\s*מריו|מריו\s*ולואיג'י|סוניק|מיינקראפט|קירבי|טוטורו|ג'יבלי|סיילור\s*מון|אוונגליון|באטמן|סופרמן|ספיידר\s*מן|איירון\s*מן|הענק\s*הירוק|אוונג'רס|מארוול|הארי\s*פוטר|הוגוורטס|מלחמת\s*הכוכבים|יודה|מנדלוריאן|מיניונ(ים|ז)|בובספוג|ספוג\s*בוב|סנופי|גארפילד|פו\s*הדב|צעצוע\s*של\s*סיפור|באז\s*שנות\s*אור|לילו\s*וסטיץ'|סטיץ'|אלזה|מיקי|מיני\s*מאוס|בלואי|קוקומלון|משחק(י)?\s*(ה)?דיונון|ריזה|אטלייה\s*ריזה|פוקימון|פיקאצ'ו|לבובו|פופ\s*מארט|סנריו|הלו\s*קיטי|קורומי|מיי\s*מלודי|סינמורול|פומפומפורין|צ'יקאווה)/;
const FIGURE = /(דמות|פסלון|פסלונים|פיגור(ה|ות)?|figure|figurine|nendoroid|נדורואיד)/i;
const FIGURE_MARK = /(\bpvc\b|אספנות|אספנים|collect|anime|אנימה|מנגה|manga|\bgk\b|action\s*figure)/i;
export function characterRefusal(title = "") {
  const t = String(title || "");
  if (CHARACTER_HE.test(t)) return "licensed_character";
  if (FIGURE.test(t) && FIGURE_MARK.test(t)) return "licensed_character";
  return null;
}

// Brand and trademark names the frozen list in deals.js (pinned until 29.12) does not hold. 7.12: the channel's first
// candidate was "a custom Spotify music player keychain" and an "ipad pro" glass kit; a name here refuses an item the
// same way the frozen list does. Whole words only, so a plain word ("vans" for vans, "coach" for a bus) is never one.
export const MORE_BRANDS = /(?<![\p{L}\d])(spotify|ipad|imac|ipod|apple\s*watch|iwatch|airtags?|magsafe|tesla|bmw|mercedes(?:-?benz)?|porsche|ferrari|lamborghini|maserati|bugatti|coca-?\s*cola|pepsi|netflix|red\s*bull|harley(?:-?davidson)?|air\s*jordan|yeezy|moncler|canada\s*goose|valentino|givenchy|dolce\s*(?:&|and)?\s*gabbana|armani|hugo\s*boss|montblanc|mont\s*blanc|kate\s*spade|marc\s*jacobs|vivienne\s*westwood|golden\s*goose|timberland|dr\.?\s*martens|alexander\s*mcqueen|goyard|bape|chrome\s*hearts|carhartt|patagonia|salomon|swatch|tag\s*heuer|cartier|polo\s*ralph|ספוטיפיי|אייפד|אפל\s*ווטש|טסלה|מרצדס|פורשה|פרארי|למבורגיני|קוקה\s*קולה|פפסי|נטפליקס|רד\s*בול|ג'ורדן|מונקלר|ולנטינו|ארמני|מונבלאן|טימברלנד|ד"ר\s*מרטינס|דוקטור\s*מרטינס)(?![\p{L}\d])/iu;

const BRAND_MODEL = /\b(?:1[1-9]|2[0-9])\s*Pro\s*Max\b|\bS2[0-9]\s*Ultra\b|\bGalaxy\b|\bPixel\s*\d/i;

/**
 * A title with the maker's own label, maker brand and model codes taken out (10.12): the site and the channel show
 * the item by what it is, never by its seller's label. Famous brands are refused before this (identityRefusal).
 */
export function withoutMaker(title = "") {
  let t = String(title || "");
  for (let i = 0; i < 6; i++) {
    const hit = makerBrand(t) || modelCode(t) || makerLabel(t);
    if (!hit) break;
    const esc = String(hit).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const next = t.replace(new RegExp(`(^|[\\s,(/·-])${esc}(?=$|[\\s,)/·-])`, "iu"), "$1");
    if (next === t) break;
    t = next;
  }
  return t.replace(/מבית\s*(?=[+,·–-]|$)/g, "").replace(/\s+([,·])/g, "$1").replace(/\s{2,}/g, " ").replace(/^[\s,·–-]+|[\s,·–-]+$/g, "").trim();
}

/**
 * The strict check of before 10.12 (a maker's label or model code refused as "brand_or_model"), kept where a name is
 * used as is: the hunter's own reading (look only) and the prepared Instagram package.
 */
export function identityRefusalStrict(title = "") {
  const t = String(title || "");
  return identityRefusal(t) || (makerBrand(t) || modelCode(t) || makerLabel(t) ? "brand_or_model" : null);
}

/** A store title safe to print as it is (the radar page, the Wix file): passes identity and carries no maker label. */
export function printableName(title = "") {
  const t = String(title || "");
  return Boolean(t.trim()) && !identityRefusal(t) && !(makerBrand(t) || modelCode(t) || makerLabel(t));
}

export function identityRefusal(title = "") {
  const t = String(title || "");
  if (!t.trim()) return "no_title";
  if (!fashionBrand(t) && (frozenBrandName(t) || MORE_BRANDS.test(t))) return "brand_name";
  // A phone sold by a famous line's own model name ("18 Pro Max", "S25 Ultra") is a look-alike of that brand (10.12).
  if (BRAND_MODEL.test(t)) return "brand_name";
  if (characterRefusal(t)) return "licensed_character";
  if (!fashionBrand(t) && moreBrandName(t)) return "brand_name";
  // 10.12 (the owner: "תפתח את סוג 2"): a maker's own label or a model code is no longer a refusal. Such an item is no
  // counterfeit; every name the site and the channel show goes through `withoutMaker`, so the label is never printed.
  if (notListedKind(t)) return "unlisted_kind";
  if (COPY_CLAIM.test(norm(t))) return "copy_claim";
  return null;
}

/** The item's momentum by the radar's rule, and whether its rise beats counting noise. */
export function riseOf(series = [], { rules = STORE_GATE } = {}) {
  const m = itemMomentum(series);
  if (m.state !== "HOT" || !(m.weekPct >= rules.risingWeek) || !(m.orders >= rules.minOrders)) return { ok: false, momentum: m, reason: m.state === "UNVERIFIED" ? "measured_once" : m.state === "COOLING" ? "cooling" : "not_rising" };
  const ev = growthEvidence({ ordersBefore: m.ordersBefore, orders: m.orders, from: m.from, to: m.to }, { nullWeekPct: 0 });
  if (!ev) return { ok: false, momentum: m, reason: "growth_unmeasured" };
  if (!(ev.p <= rules.noiseP)) return { ok: false, momentum: m, reason: "growth_within_noise", p: ev.p };
  return { ok: true, momentum: m, p: ev.p };
}

/** The market check's verdict for one item: OPEN only when read and under both lines. */
export function marketVerdict({ orders = null, phrase = null, similar = null, suggestions = null } = {}) {
  if (isMass(orders)) return { state: "SATURATED", reason: "saturated_mass", orders: Number(orders) };
  const c = unknownCheck({ phrase, similar, suggestions });
  if (c.reason === "SATURATED") return { state: "SATURATED", reason: "saturated_sellers", phrase: c.phrase, similar: c.similar };
  if (c.reason === "BUZZ") return { state: "BUZZ", reason: "already_buzzing", phrase: c.phrase, similar: c.similar, buzz: c.buzz };
  if (c.reason === "UNKNOWN") return { state: "OPEN", reason: null, phrase: c.phrase, similar: c.similar };
  return { state: "UNMEASURED", reason: "market_unread", phrase: c.phrase, similar: c.similar };
}

/**
 * Everything but the market read, in the order the gate asks it (cheapest first): identity, mass, hot now, noise.
 * Returns { ok, reason, momentum }. Only an `ok` item is worth the two market reads.
 */
export function beforeMarket({ title = "", orders = null, series = [] } = {}, { rules = STORE_GATE } = {}) {
  const id = identityRefusal(title);
  if (id) return { ok: false, reason: id };
  if (isMass(orders)) return { ok: false, reason: "saturated_mass" };
  const r = riseOf(series, { rules });
  return r.ok ? { ok: true, reason: null, momentum: r.momentum, p: r.p } : { ok: false, reason: r.reason, momentum: r.momentum };
}

/**
 * 📈 Rising only (the owner, 23.12: "the point of 'not saturated' is to spot a product before the market fills — so
 * take that rule off and keep only what rises strongly"). The shelf's gate from that day: identity, then hot now and
 * a rise beyond the counting noise. How many sellers list it is still read and kept beside the product as a fact;
 * it refuses nothing here. The call gate, the channel and every sealed test keep their own rules.
 */
export function risingGate({ title = "", series = [] } = {}, { rules = STORE_GATE } = {}) {
  const id = identityRefusal(title);
  if (id) return { ok: false, reason: id };
  const r = riseOf(series, { rules });
  return r.ok ? { ok: true, reason: null, momentum: r.momentum, p: r.p } : { ok: false, reason: r.reason, momentum: r.momentum };
}

/**
 * The kind's own market, by the call gate's rule (callGate.js: a kind is saturated when its matching listings counted
 * today are over SATURATION.maxSimilar; unread is never open). On the shelf the kind is the look, read by its own
 * search words. The audit of 1.12 showed why both are needed: the item's most specific phrase can be an incidental
 * pair ("cold snowy" for a faux-fur bucket hat, 340 listings) while the look itself counts 2,313.
 */
export function kindVerdict(kindListings, { rules = STORE_GATE } = {}) {
  if (kindListings === undefined) return null; // no kind given: the item's own read decides
  if (!Number.isFinite(kindListings)) return { state: "UNMEASURED", reason: "kind_unread" };
  if (kindListings > rules.maxSimilar) return { state: "SATURATED", reason: "kind_saturated", similar: kindListings };
  return null;
}

/** The whole gate: `beforeMarket`, the kind's market, then the item's market. `ok` only for a hot, open, nameless item. */
export function storeVerdict(item = {}, market = {}, { rules = STORE_GATE } = {}) {
  const pre = beforeMarket(item, { rules });
  if (!pre.ok) return pre;
  const kind = kindVerdict(item.kindListings, { rules });
  if (kind) return { ok: false, reason: kind.reason, momentum: pre.momentum, market: kind };
  const mv = marketVerdict({ orders: item.orders, ...market });
  return mv.state === "OPEN" ? { ok: true, reason: null, momentum: pre.momentum, p: pre.p, market: mv } : { ok: false, reason: mv.reason, momentum: pre.momentum, market: mv };
}

/** Counts of refusals by reason (the run's report), never a title. */
export function tally(verdicts = []) {
  const out = {};
  for (const v of verdicts) { const k = v?.ok ? "passed" : v?.reason || "unknown"; out[k] = (out[k] || 0) + 1; }
  return out;
}
