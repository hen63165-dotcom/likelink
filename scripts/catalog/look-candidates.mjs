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
]);

const env = process.env;
const now = Date.now();
const picks = [];
// Every title read (kept or not): the pool the market check names a product against (storeGate.js marketPhrase).
const poolTitles = [];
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
  for (const x of list) if (x?.product_title) poolTitles.push(String(x.product_title).slice(0, 200));
  const kept = list
    .filter((x) => x?.product_id && x.product_main_image_url && Number(x.target_sale_price || x.sale_price) > 0)
    .filter((x) => !hasBrandName(x.product_title) && !isNotListedKind(x.product_title) && !COPY_CLAIM.test(String(x.product_title || "")))
    .filter((x) => (positivePct(x) ?? 0) >= 95 && (orderCount(x) ?? 0) >= 300);
  console.log(`${L.id}: ${list.length} read, ${kept.length} kept (${kept.filter((x) => isMass(orderCount(x))).length} sell 5,000+ a month) · ${total ?? "?"} listings for the words`);
  if (!kept.length) continue;
  for (const x of kept) picks.push({ look: L.id, he: L.he, id: String(x.product_id), mass: isMass(orderCount(x)), title: String(x.product_title).slice(0, 120), price: Number(x.target_sale_price || x.sale_price), orders: orderCount(x), positive: positivePct(x), listings: total, image: x.product_main_image_url, images: (x.product_small_image_urls?.string || []).slice(0, 5), page: `https://www.aliexpress.com/item/${x.product_id}.html` });
}
writeFileSync(join(OUT, "candidates.json"), JSON.stringify({ at: new Date(now).toISOString(), picks, pool: poolTitles }, null, 1));
console.log(`candidates: ${picks.length} from ${new Set(picks.map((p) => p.look)).size} looks`);
