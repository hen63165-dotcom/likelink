#!/usr/bin/env node
// Candidates for the shop's trend shelf (the owner, 30.11: "the products are old, socks from the past; replace them with
// the dupes of what is the most trendy now — UGG, Adidas, Miu Miu, Gucci — like the pictures I sent"). Her own rule
// from 27.11 stands: the LOOK people want from the big brands, never the brand's name, logo, "1:1", "replica" or
// "original" (that is a counterfeit: illegal in Israel, against AliExpress's affiliate terms and Instagram's and
// Telegram's rules). So every search below names the look in plain words, and every result with a brand word or a
// counterfeit claim in its title is dropped (deals.js hasBrandName, isNotListedKind, storeGate.js COPY_CLAIM).
//
// 1.12 (the owner: "only hot trends, never a product the market is saturated with, in any form"): this file only
// reads. It keeps every listing of a look that passes the quality floor (≥ 95% satisfaction, ≥ 300 orders), not the
// best sellers alone; the best seller of a look is the saturated one. Which of them reaches the shelf is decided
// by shelf-pick.mjs through the store's gate (storeGate.js: hot now, a rise beyond the noise, under 5,000 orders,
// ≤ 2,000 listings for its own name, no buzz, no brand or model).
//
// Read only, on a runner, through the owner's affiliate account (product.query sorted by recent orders, ship to
// Israel, shekels). The candidates, their store numbers and a contact sheet go to the `look-candidates` pre-release
// for her eye (Actions → "Look candidates"); the daily shelf reads them in its own run.
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { aeCall } from "../../api/_utils/aliexpressAffiliate.mjs";
import { hasBrandName, isNotListedKind, orderCount, positivePct } from "../../src/lib/growth/deals.js";
import { COPY_CLAIM } from "../../src/lib/growth/storeGate.js";
import { isMass } from "../../src/lib/growth/saturation.js";
import { shekelPrice } from "../../src/lib/growth/shekelPrice.js";

const SEARCH = "aliexpress.affiliate.product.query";
const productsOf = (res) => {
  const r = res?.aliexpress_affiliate_product_query_response?.resp_result;
  if (!r || Number(r.resp_code) !== 200) throw new Error(`aliexpress_resp_${r?.resp_code ?? "none"}`);
  return r.result?.products?.product || [];
};
const OUT = process.env.LOOK_OUT || join(process.env.RUNNER_TEMP || ".", "look-candidates");
mkdirSync(OUT, { recursive: true });

// The looks, in plain words (never a brand). `he` is how the shelf names the look; `look` says whose look it is,
// for her eyes only: it stays in this script and is never written to any output, the site or a post.
export const LOOKS = Object.freeze([
  { id: "mini-boots", q: "suede platform mini boots women", he: "מגפוני זמש פלטפורמה", look: "UGG Ultra Mini" },
  { id: "platform-slippers", q: "platform suede slippers women fur", he: "כפכפי זמש פלטפורמה", look: "UGG Tasman" },
  { id: "gum-sneakers", q: "retro low top sneakers women gum sole suede", he: "סניקרס רטרו סוליית גומי", look: "Adidas Samba / Gazelle" },
  { id: "ballet-flats", q: "mesh ballet flats women", he: "בלרינות רשת", look: "Miu Miu / Alaïa" },
  { id: "bow-flats", q: "satin ballet flats women bow", he: "בלרינות סאטן עם פפיון", look: "Miu Miu" },
  { id: "chain-loafers", q: "women chunky loafers metal chain", he: "מוקסינים עם שרשרת", look: "Gucci horsebit" },
  { id: "half-moon-bag", q: "half moon shoulder bag women", he: "תיק חצי ירח", look: "Gucci Jackie" },
  { id: "woven-bag", q: "woven leather tote bag women", he: "תיק קלוע", look: "Bottega Veneta" },
  { id: "quilted-bag", q: "quilted chain shoulder bag women", he: "תיק מרופד עם שרשרת", look: "Chanel" },
  { id: "oval-sunglasses", q: "oval sunglasses women retro", he: "משקפי שמש אובאליים", look: "Miu Miu / Bottega" },
  { id: "cat-eye", q: "cat eye sunglasses women", he: "משקפי חתול", look: "Celine" },
  { id: "fur-bucket-hat", q: "faux fur bucket hat women", he: "כובע באקט פרווה", look: "Prada" },
  { id: "hair-claw", q: "large hair claw clip women", he: "קליפס שיער גדול", look: "Jennifer Behr" },
  { id: "tennis-bracelet", q: "moissanite tennis bracelet", he: "צמיד טניס מואסנייט", look: "Tiffany" },
  { id: "gold-hoops", q: "chunky gold hoop earrings", he: "חישוקי זהב עבים", look: "Bottega drop" },
  { id: "pearl-studs", q: "pearl stud earrings set women", he: "עגילי פנינה", look: "Mikimoto" },
  { id: "heart-necklace", q: "gold heart pendant necklace women", he: "שרשרת לב זהב", look: "Tiffany Return to" },
  { id: "knit-set", q: "women knit two piece lounge set", he: "סט סריג", look: "Skims / Alo" },
  // The owner, 30.11 evening: "Alo Yoga, Lululemon, Adidas, New Balance, the newest models of every trend".
  { id: "seamless-set", q: "seamless yoga set women leggings bra", he: "סט יוגה חלק", look: "Alo Yoga" },
  { id: "flare-leggings", q: "flare leggings women high waist", he: "טייץ מתרחב", look: "Alo / Lululemon" },
  { id: "buttery-leggings", q: "buttery soft leggings women high waist no front seam", he: "טייץ רך במיוחד", look: "Lululemon Align" },
  { id: "zip-jacket", q: "women fitted zip up yoga jacket thumb holes", he: "ז׳קט ספורט צמוד", look: "Lululemon Define" },
  { id: "wide-sweatpants", q: "wide leg sweatpants women high waist", he: "מכנסי טרנינג רחבים", look: "Alo" },
  { id: "dad-sneakers", q: "retro chunky running sneakers women mesh silver grey", he: "סניקרס ריצה רטרו", look: "New Balance 530 / 9060" },
  { id: "slim-sneakers", q: "low profile slim sneakers women suede", he: "סניקרס דקות נמוכות", look: "Puma Speedcat / Adidas Taekwondo" },
  { id: "sneakerina", q: "ballet sneakers women mesh", he: "סניקרינה", look: "sneakerina trend" },
  { id: "trail-sneakers", q: "trail running shoes women gorpcore", he: "נעלי שטח אופנתיות", look: "Salomon XT-6" },
  { id: "track-jacket", q: "women retro track jacket zip", he: "ז׳קט טרנינג רטרו", look: "Adidas Firebird" },
  { id: "barrel-jeans", q: "barrel leg jeans women", he: "ג׳ינס חבית", look: "Agolde" },
  { id: "mary-janes", q: "mary jane shoes women buckle", he: "נעלי מרי ג׳יין", look: "Miu Miu" },
  // Sneakers in plainer words (30.11: the first words returned nothing without a logo and enough orders).
  { id: "retro-sneakers", q: "women retro sneakers", he: "סניקרס רטרו", look: "New Balance 530 / 327" },
  { id: "chunky-sneakers", q: "women chunky sneakers", he: "סניקרס עבות", look: "New Balance 9060" },
  { id: "suede-sneakers", q: "women suede sneakers low top", he: "סניקרס זמש נמוכות", look: "Adidas Samba / Gazelle" },
  { id: "platform-sneakers", q: "women platform sneakers white", he: "סניקרס פלטפורמה", look: "Veja / Alexander McQueen" },
  { id: "kids-sneakers", q: "kids sneakers light up", he: "סניקרס לילדים", look: "kids trend" },
  { id: "kids-set", q: "kids tracksuit set", he: "חליפת טרנינג לילדים", look: "kids athleisure" },
  { id: "home-throw", q: "boucle throw pillow cover", he: "כרית בוקלה", look: "home trend" },
  { id: "home-lamp", q: "mushroom table lamp", he: "מנורת פטרייה", look: "home trend" },
  { id: "home-vase", q: "bubble candle aesthetic", he: "נר בועות", look: "home trend" },
  // The owner, 6.12: "trends and dupes from every category: fashion, jewellery, kids' clothes, make-up, accessories,
  // every kind of product". Wider searches only: every listing still passes the same gate in shelf-pick.mjs (hot by
  // two of its own readings 3+ days apart, under 5,000 orders, ≤ 2,000 listings for its name, no buzz, no brand).
  { id: "kids-knit-set", q: "toddler knit sweater set girls", he: "סט סריג לפעוטות", look: "kids trend" },
  { id: "kids-puffer", q: "kids puffer vest winter", he: "וסט פוך לילדים", look: "kids trend" },
  { id: "kids-pajama", q: "kids matching pajama set cotton", he: "פיג׳מה לילדים", look: "kids trend" },
  { id: "kids-tutu", q: "girls tulle tutu dress party", he: "שמלת טוטו לבנות", look: "kids trend" },
  { id: "baby-romper", q: "baby ribbed romper long sleeve", he: "אוברול ריב לתינוקות", look: "kids trend" },
  { id: "lip-oil", q: "tinted lip oil gloss", he: "שמן שפתיים", look: "Dior lip glow oil" },
  { id: "blush-stick", q: "cream blush stick", he: "סומק סטיק", look: "Rare Beauty / Glossier" },
  { id: "lip-liner", q: "lip liner pencil set nude", he: "עפרונות שפתיים", look: "Charlotte Tilbury" },
  { id: "brush-set", q: "makeup brush set soft", he: "סט מברשות איפור", look: "beauty trend" },
  { id: "gua-sha", q: "gua sha facial tool", he: "גואשה לפנים", look: "beauty trend" },
  { id: "heatless-curls", q: "heatless curling rod headband", he: "רולר לתלתלים בלי חום", look: "beauty trend" },
  { id: "satin-scrunchie", q: "satin scrunchies set", he: "גומיות סאטן", look: "Slip" },
  { id: "pearl-clips", q: "pearl hair clips set women", he: "סיכות פנינה לשיער", look: "hair trend" },
  { id: "bow-clip", q: "large ribbon hair bow clip", he: "סרט פפיון לשיער", look: "coquette trend" },
  { id: "ear-cuff", q: "ear cuff no piercing gold", he: "עגיל קאף", look: "jewellery trend" },
  { id: "stack-rings", q: "stackable rings set gold women", he: "סט טבעות לשילוב", look: "jewellery trend" },
  { id: "charm-bracelet", q: "charm bracelet women gold", he: "צמיד צ׳ארמס", look: "jewellery trend" },
  { id: "layered-necklace", q: "layered necklace gold women", he: "שרשרת שכבות", look: "jewellery trend" },
  { id: "phone-charm", q: "beaded phone charm strap", he: "תליון חרוזים לטלפון", look: "accessory trend" },
  { id: "bag-charm", q: "beaded bag charm keychain women", he: "תליון לתיק", look: "accessory trend" },
  { id: "silk-scarf", q: "silk square scarf women", he: "צעיף משי מרובע", look: "Hermès twilly look" },
  { id: "leg-warmers", q: "knit leg warmers women", he: "מחממי רגליים סרוגים", look: "fashion trend" },
  { id: "balaclava", q: "knitted balaclava women", he: "כובע גרב סרוג", look: "fashion trend" },
  { id: "maxi-skirt", q: "satin maxi skirt women", he: "חצאית סאטן מקסי", look: "fashion trend" },
  { id: "wide-trousers", q: "wide leg trousers women high waist tailored", he: "מכנסיים מחויטים רחבים", look: "The Row look" },
  { id: "faux-fur-coat", q: "faux fur coat women short", he: "מעיל פרווה מלאכותית", look: "fashion trend" },
  { id: "ripple-glass", q: "ripple glass cup", he: "כוס זכוכית גלית", look: "home trend" },
  { id: "wave-mirror", q: "irregular wavy wall mirror", he: "מראה גלית", look: "home trend" },
  { id: "cloud-pillow", q: "cloud shaped pillow plush", he: "כרית ענן", look: "home trend" },
]);

const env = process.env;
const now = Date.now();
const picks = [];
// Every title read (kept or not): the pool the market check names a product against (storeGate.js marketPhrase).
const poolTitles = [];
// 🧼 The plain version of every look (the owner, 7.12: "find a smart way so the dupes are not refused"): sellers often
// list the same design without any logo on the item itself; a second search, the look's words with "no logo plain",
// brings those listings in. A logo is never hidden on a photo: an item that carries a brand's mark is a counterfeit
// whatever its photo shows, so the photo screen (logo-check.mjs) still refuses one where a mark is seen.
// 7.12, run 47886018094: "<look> no logo plain" answered empty (405) for all 38 looks, so each shorter word is asked.
const PLAINS = [" no logo", " plain"];
for (const L of LOOKS) {
  let list = [];
  let total = null;
  try {
    const res = await aeCall(SEARCH, { keywords: L.q, tracking_id: env.ALIEXPRESS_TRACKING_ID, target_currency: "ILS", target_language: "EN", ship_to_country: "IL", page_size: "50", sort: "LAST_VOLUME_DESC" }, { env, now });
    const r = res?.aliexpress_affiliate_product_query_response?.resp_result?.result;
    total = Number(r?.total_record_count) || null;
    list = productsOf(res);
  } catch (e) {
    console.log(`${L.id}: ${String(e.message || e).slice(0, 80)}`);
    continue;
  }
  for (const PLAIN of PLAINS) {
    try {
      const plain = productsOf(await aeCall(SEARCH, { keywords: `${L.q}${PLAIN}`, tracking_id: env.ALIEXPRESS_TRACKING_ID, target_currency: "ILS", target_language: "EN", ship_to_country: "IL", page_size: "50", sort: "LAST_VOLUME_DESC" }, { env, now }));
      const seen = new Set(list.map((x) => String(x?.product_id)));
      const added = plain.filter((x) => x?.product_id && !seen.has(String(x.product_id)));
      list = [...list, ...added];
      console.log(`${L.id}: the search "${PLAIN.trim()}" added ${added.length}`);
    } catch (e) {
      console.log(`${L.id}: the search "${PLAIN.trim()}" ${String(e.message || e).slice(0, 60)}`);
    }
  }
  for (const x of list) if (x?.product_title) poolTitles.push(String(x.product_title).slice(0, 200));
  const kept = list
    .filter((x) => x?.product_id && x.product_main_image_url && shekelPrice(x).price > 0)
    .filter((x) => !hasBrandName(x.product_title) && !isNotListedKind(x.product_title) && !COPY_CLAIM.test(String(x.product_title || "")))
    .filter((x) => (positivePct(x) ?? 0) >= 95 && (orderCount(x) ?? 0) >= 300);
  console.log(`${L.id}: ${list.length} read, ${kept.length} kept (${kept.filter((x) => isMass(orderCount(x))).length} sell 5,000+ a month) · ${total ?? "?"} listings for the words`);
  if (!kept.length) continue;
  for (const x of kept) picks.push({ look: L.id, he: L.he, id: String(x.product_id), mass: isMass(orderCount(x)), title: String(x.product_title).slice(0, 120), ...shekelPrice(x), orders: orderCount(x), positive: positivePct(x), listings: total, image: x.product_main_image_url, images: (x.product_small_image_urls?.string || []).slice(0, 5), page: `https://www.aliexpress.com/item/${x.product_id}.html` });
}
writeFileSync(join(OUT, "candidates.json"), JSON.stringify({ at: new Date(now).toISOString(), picks, pool: poolTitles }, null, 1));
console.log(`candidates: ${picks.length} from ${new Set(picks.map((p) => p.look)).size} looks`);
