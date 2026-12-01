// 📣 The channel's card (src/lib/growth/channelCard.js; the owner, 1.12: "a luxury, converting brand"). What it pins:
//   · four short lines in order — the Hebrew name, "<price> ₪ · משלוח לישראל", one radar line true by its source,
//     the disclosure — and nothing else in the body (no link, no score, no timestamp);
//   · every word positive: no "לא" / "אין" / "ללא" in any line or button (the owner, 16.11);
//   · the links only as buttons: buy (her link), the compass on the site, joining the channel; one per row;
//   · a card is refused (never sent half-made) without a clear name, the store's price, a checked photo or a link;
//   · the pinned welcome: her text and its two buttons (the radar on the site, sharing the channel);
//   · the photo check's pure parts (scripts/catalog/channel-photos.mjs): words on a photo refuse it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { CARD, NEGATION, channelCard, cleanPhotoOf, compassLink, nameLine, pinnedCard, positive, priceLine, radarLine } from "../src/lib/growth/channelCard.js";
import { MARKETING, brandHit, hasWords, labelWords, photoList, photoVerdict, tsvWords } from "../scripts/catalog/channel-photos.mjs";

const TITLE = "ערכת אריחים מגנטיים ניידת בקופסת פח מתכתית, לבניית STEM, צעצוע מגנטי צבעוני מ-ABS לילדים מגיל 3+ בנים ובנות, מתנה ליום הולדת ולחגים";
const PHOTO = "https://ae-pic-a1.aliexpress-media.com/kf/Sa3c04d863b29419aaa5ab6560feb1dacl.jpg";
const BUY = "https://s.click.aliexpress.com/e/_abc123";
const pick = (o = {}) => ({ source: "radar_listing", itemId: "1005013205500627", title: TITLE, storeTitle: TITLE, evidence: { weekPct: 10.2 }, verified: { price: 28.9, title: TITLE }, ...o });

test("four lines in order: name, price with shipping, the radar line, the disclosure", () => {
  const c = channelCard(pick(), { photo: PHOTO, buy: BUY });
  assert.deepEqual(c.lines, ["ערכת אריחים מגנטיים ניידת בקופסת פח מתכתית", "28.90 ₪ · משלוח לישראל", "נמדד בראדאר · עלייה של 10% בהזמנות בשבוע", "#פרסומת · קישור שותפים"]);
  assert.equal(c.caption, "<b>ערכת אריחים מגנטיים ניידת בקופסת פח מתכתית</b>\n28.90 ₪ · משלוח לישראל\nנמדד בראדאר · עלייה של 10% בהזמנות בשבוע\n<i>#פרסומת · קישור שותפים</i>");
  assert.doesNotMatch(c.caption, /https?:|t\.me|www\./, "no bare link in the body");
  assert.equal(c.photo, PHOTO);
  assert.ok(c.lines[0].length <= CARD.maxName);
  assert.doesNotMatch(c.lines[0], /[,.·:;\-–—]$/, "a name never ends on punctuation");
});

test("the price line: two decimals or a whole number, shekels and shipping to Israel", () => {
  assert.equal(priceLine(28.9), "28.90 ₪ · משלוח לישראל");
  assert.equal(priceLine(35), "35 ₪ · משלוח לישראל");
  assert.equal(priceLine(0), null);
  assert.equal(priceLine("x"), null);
});

test("the radar line is true by its source and its measured number", () => {
  assert.equal(radarLine({ source: "fresh_riser", evidence: { weekPct: 62.4 } }), "ננעל בראדאר · זינוק של 62% בהזמנות בשבוע");
  assert.equal(radarLine({ source: "radar_listing", evidence: { weekPct: 62.4 } }), "נמדד בראדאר · זינוק של 62% בהזמנות בשבוע");
  assert.equal(radarLine({ source: "site_hot", evidence: { weekPct: 12 } }), "נמדד בראדאר · עלייה של 12% בהזמנות בשבוע");
  assert.equal(radarLine({ source: "site_hot", evidence: { weekPct: 4 } }), "נמדד בראדאר");
  assert.equal(radarLine({ source: "site_hot" }), "נמדד בראדאר", "an unmeasured rise is never printed");
});

test("every word positive: a store title's negation is turned into what it is, or cut", () => {
  assert.equal(positive("אוזניות ללא חוטים קלות"), "אוזניות אלחוטי קלות");
  assert.equal(positive("שטיח לא מחליק לאמבטיה"), "שטיח נגד החלקה לאמבטיה");
  assert.equal(positive("כרית שאין כמוה"), "כרית");
  assert.equal(positive("ללא"), null);
  const c = channelCard(pick({ title: "מעיל חורף ללא כפפות תואמות", verified: { price: 99, title: "מעיל חורף ללא כפפות תואמות" } }), { photo: PHOTO, buy: BUY });
  for (const l of [...c.lines, ...c.reply_markup.inline_keyboard.flat().map((b) => b.text)]) assert.doesNotMatch(l, NEGATION, l);
  for (const l of pinnedCard().text.split("\n")) assert.doesNotMatch(l, NEGATION, l);
});

test("a dupe says so in its name; the look's brand is never named", () => {
  const n = nameLine(pick({ source: "brand_look", title: "תיק כתף קטן מעור", verified: { title: "תיק כתף קטן מעור", price: 40 } }));
  assert.match(n, /דיופ ללוק/);
});

test("the links are buttons, one per row: buy, the compass on the site, joining the channel", () => {
  const c = channelCard(pick(), { photo: PHOTO, buy: BUY });
  const rows = c.reply_markup.inline_keyboard;
  assert.deepEqual(rows.map((r) => r.length), [1, 1, 1]);
  assert.deepEqual(rows.map((r) => r[0].text), ["לרכישה במחיר המשתלם ↗", "למצפן העסקה והאימות בראדאר ↗", "להצטרפות לערוץ הראדאר ↗"]);
  assert.equal(rows[0][0].url, BUY);
  assert.equal(rows[1][0].url, compassLink(pick()));
  assert.match(rows[1][0].url, /^https:\/\/likelink2\.vercel\.app\/magic\?u=https%3A%2F%2Fwww\.aliexpress\.com%2Fitem%2F1005013205500627\.html&utm_source=telegram/);
  assert.equal(rows[2][0].url, "https://t.me/likelink_deals");
  assert.match(compassLink({}), /\/radar\?utm_source=telegram/, "no item → the radar page");
});

test("a card is refused, never sent half-made", () => {
  assert.equal(channelCard(pick({ title: "Magnetic tiles", storeTitle: "Magnetic tiles", verified: { price: 9, title: "Magnetic tiles" } }), { photo: PHOTO, buy: BUY }).refused, "name_unclear");
  assert.equal(channelCard(pick({ verified: { title: TITLE } }), { photo: PHOTO, buy: BUY }).refused, "no_store_price");
  assert.equal(channelCard(pick(), { buy: BUY }).refused, "photo_unchecked");
  assert.equal(channelCard(pick(), { photo: PHOTO, buy: "" }).refused, "no_link");
});

test("the pinned welcome: her words and two buttons", () => {
  const p = pinnedCard();
  assert.match(p.text, /^ברוכים הבאים ל־LikeLink Radar/);
  assert.match(p.text, /השאירו את ההתראות פתוחות/);
  assert.match(p.text, /שהראדאר מזהה כשהם רק מתחילים לרוץ/);
  assert.doesNotMatch(p.text, /לפני כולם/, "nothing sealed proves \"before everyone\" yet");
  const rows = p.reply_markup.inline_keyboard;
  assert.deepEqual(rows.map((r) => r[0].text), ["לראדאר ולמצפן העסקה באתר ↗", "שיתוף הערוץ עם חברים ↗"]);
  assert.match(rows[0][0].url, /^https:\/\/likelink2\.vercel\.app\/radar\?utm_source=telegram&utm_medium=pinned/);
  assert.match(rows[1][0].url, /^https:\/\/t\.me\/share\/url\?url=https%3A%2F%2Ft\.me%2Flikelink_deals&text=/);
});

test("the checked photo: fresh within 14 days, https only", () => {
  const now = Date.parse("2026-12-01T09:00:00Z");
  const map = { 1: { url: PHOTO, at: "2026-11-30T09:00:00Z" }, 2: { url: PHOTO, at: "2026-11-01T09:00:00Z" }, 3: { url: null, reason: "words_on_photo", at: "2026-11-30T09:00:00Z" }, 4: { url: "http://x/y.jpg", at: "2026-11-30T09:00:00Z" } };
  assert.equal(cleanPhotoOf(map, 1, { now }), PHOTO);
  assert.equal(cleanPhotoOf(map, 2, { now }), null, "stale");
  assert.equal(cleanPhotoOf(map, 3, { now }), null, "refused");
  assert.equal(cleanPhotoOf(map, 4, { now }), null, "plain http");
  assert.equal(cleanPhotoOf(null, 1, { now }), null);
});

test("the photo check: any word, price or percent on a photo refuses it", () => {
  assert.equal(hasWords([]), false);
  assert.equal(hasWords(["", "|", "3+"]), false);
  for (const w of [["SALE"], ["COUPON"], ["מבצע"], ["包邮"], ["50%"], ["$9.99"], ["₪20"]]) assert.equal(hasWords(w), true, w[0]);
  assert.deepEqual(photoList("//a.alicdn.com/1.jpg", ["https://a.alicdn.com/2.jpg", "https://a.alicdn.com/1.jpg", "ftp://x"]), ["https://a.alicdn.com/1.jpg", "https://a.alicdn.com/2.jpg"]);
});

test("\"מלא\" (full) is a word of its own, never a negation", () => {
  assert.doesNotMatch("ובאימות מלא.", NEGATION);
  assert.equal(positive("סט כלים מלא לבישול"), "סט כלים מלא לבישול");
  assert.match("שלא נגמר", NEGATION);
  assert.match("ואין צורך", NEGATION);
});

// 1.12, the owner: "soften it smartly — allow text printed physically on the product or on its original packaging, but
// keep refusing any photo with marketing text, banners, prices or Chinese text laid over it".
test("the photo rule: small plain words printed on a product or its box pass; overlays, prices, Chinese and names never", () => {
  const dict = new Set(["magnetic", "tiles", "building", "blocks", "kids", "water", "bottle", "power", "mode", "open", "push", "lamp", "moon", "off", "sale", "free", "shipping", "new", "hot", "premium", "design", "portable"]);
  const size = { width: 800, height: 800 };
  const w = (text, o = {}) => ({ text, left: 100, top: 100, width: 60, height: 18, conf: 92, ...o });
  // Printed on the box or the product itself.
  assert.deepEqual(photoVerdict([w("MAGNETIC"), w("TILES"), w("3+")], size, { dict }), { ok: true, printed: ["magnetic", "tiles"] });
  assert.equal(photoVerdict([w("POWER"), w("MODE"), w("USB")], size, { dict }).ok, true);
  assert.equal(photoVerdict([w("500ml")], size, { dict }).ok, true, "a number with a unit");
  assert.equal(photoVerdict([w("ON"), w("OFF")], size, { dict }).ok, true, "a switch prints ON / OFF");
  assert.equal(photoVerdict([], size, { dict }).ok, true, "no text at all");
  assert.equal(photoVerdict([w("garbage", { conf: 30 })], size, { dict }).ok, true, "an unsure read is no word");
  // An edge read as a one-stroke character or a lone Hebrew letter at low confidence is no text (1.12's branch runs).
  assert.equal(photoVerdict([w("一", { conf: 54 }), w("二", { conf: 35 }), w("八", { conf: 83 })], size, { dict }).ok, true, "strokes");
  assert.equal(photoVerdict([w("ו", { conf: 58 }), w("וו", { conf: 44 })], size, { dict }).ok, true, "a lone letter");
  assert.equal(photoVerdict([w("L347", { conf: 41 })], size, { dict }).ok, true, "noise read as a model code at low confidence");
  assert.equal(photoVerdict([w("tiles", { conf: 40, top: 10, height: 45 })], size, { dict }).ok, true, "an unclear word along an edge is no banner");
  assert.equal(photoVerdict([w("HY300", { conf: 92 })], size, { dict }).reason, "brand_or_model", "a model code read with confidence");
  // Laid over the photo to sell.
  for (const [words, reason] of [
    [[w("HOT"), w("SALE")], "marketing_text"],
    [[w("FREE"), w("SHIPPING")], "marketing_text"],
    [[w("Portable"), w("Design")], "marketing_text"],
    [[w("50%")], "price_or_percent"],
    [[w("$9.99")], "price_or_percent"],
    [[w("₪29")], "price_or_percent"],
    [[w("包邮")], "chinese_text"],
    [[w("新款"), w("TILES")], "chinese_text"],
    [[w("מבצע")], "hebrew_text"],
    [[w("Magcubic"), w("HY300")], "brand_or_model"],
    [[w("GUCCI")], "brand_or_model"],
    [[w("ORIGINAL")], "brand_or_model"],
    [[w("Zorblex")], "unknown_word"],
    [Array.from({ length: 9 }, () => w("tiles")), "text_heavy"],
    [[w("MAGNETIC", { width: 600, height: 120 })], "text_heavy"],
    // 1.12, the first softened run: an infographic passed because its banner and selling boxes were read with low
    // confidence. Every refusal now reads every word at confidence ≥ 30, and a banner along an edge is refused.
    [[w("MAGNETIC", { top: 10, height: 45 }), w("TILES", { top: 10, height: 45 })], "banner_text"],
    [[w("TILES", { top: 760, height: 30 })], "banner_text"],
    [[w("MAGNETIC"), w("TILES"), w("DURABLE", { conf: 41 })], "marketing_text"],
    [[w("MAGNETIC"), w("SMOOTH", { conf: 35 }), w("EDGES", { conf: 35 })], "marketing_text"],
    [[w("Magcubic", { conf: 40 })], "brand_or_model"],
    [[w("包邮", { conf: 45 }), w("新款", { conf: 40 })], "chinese_text"],
    [[w("新", { conf: 75 })], "chinese_text"],
    [[w("מבצע", { conf: 65 })], "hebrew_text"],
    [Array.from({ length: 9 }, (_, i) => w(`tiles`, { conf: 35, top: 200 + i * 20 })), "text_heavy"],
  ]) {
    const v = photoVerdict(words, size, { dict });
    assert.equal(v.ok, false, words.map((x) => x.text).join(" "));
    assert.equal(v.reason, reason, words.map((x) => x.text).join(" "));
  }
  // The seller's own label from the item's title is a name on the photo.
  const labels = labelWords("EILIECK 316L Stainless Heart Pendant", dict);
  assert.deepEqual(labels, ["eilieck"]);
  assert.equal(photoVerdict([w("EILIECK")], size, { dict, labels }).reason, "brand_or_model");
  assert.deepEqual(labelWords("Magnetic Tiles Building Set", dict), [], "a plain first word is no label");
  // Without a dictionary the strict rule holds: any word refuses.
  assert.equal(photoVerdict([w("MAGNETIC")], size, { dict: null }).reason, "words_on_photo");
  assert.ok(MARKETING.has("sale") && MARKETING.has("shipping") && MARKETING.has("upgrade"));
  assert.equal(brandHit("noise L347", ""), null);
  assert.equal(brandHit("MAGCUBIC HY300", "MAGCUBIC HY300").startsWith("maker:") || brandHit("MAGCUBIC HY300", "MAGCUBIC HY300").startsWith("model:"), true);
});

test("tesseract's TSV is read as word boxes (level 5 only)", () => {
  const tsv = "level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext\n" +
    "1\t1\t0\t0\t0\t0\t0\t0\t800\t800\t-1\t\n" +
    "5\t1\t1\t1\t1\t1\t120\t40\t90\t22\t95.1\tTILES\n" +
    "5\t1\t1\t1\t1\t2\t220\t40\t30\t22\t88\t \n";
  assert.deepEqual(tsvWords(tsv), [{ text: "TILES", left: 120, top: 40, width: 90, height: 22, conf: 95.1 }]);
});
