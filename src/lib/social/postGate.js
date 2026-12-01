// 📣 What LikeLink may publish on Instagram, and when (the owner, 30.11: "stop the dark 'עוד שקט' slides;
// silence is 100x better than filler; only visual-first luxury editorial posts"). Pure: the gate in front of
// every automated social post.
//   · A post exists only for a verified, visual thing: a graded hit revealed on its grading day (`reveal`),
//     a new find sealed today when the radar's calls are open to everyone (`find`), or a real deal measured
//     today on a product the radar keeps HOT (`deal`). Each needs a real store photo. A quiet day → nothing.
//   · Never the same template, the same headline or the same product back to back (`pickPost`, `history`).
//   · Human words first (what the viewer gets), the proof as one quiet stamp line; every line true (the
//     radar's own records), no promise, no brand name, never "לא"/"אין"/"ללא" (the owner's rule of 16.11).
import { hasBrandName } from "../growth/deals.js";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const ITEM = /^\d{6,20}$/;
const day = (x) => (DAY.test(String(x || "")) ? String(x) : null);
const num = (x) => (typeof x === "number" && Number.isFinite(x) ? x : null);
const dms = (d) => Date.parse(`${d}T00:00:00Z`);
const daysBetween = (a, b) => Math.round((dms(b) - dms(a)) / 86_400_000);
const addDays = (d, n) => new Date(dms(d) + n * 86_400_000).toISOString().slice(0, 10);
export const dm = (d) => (day(d) ? `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}` : "");
const nf = new Intl.NumberFormat("he-IL");
const ils = (n) => `₪${Number(n).toFixed(2).replace(/\.00$/, "")}`;
// A signed percent kept left-to-right inside Hebrew.
const pctLtr = (n) => `⁦${n > 0 ? "+" : ""}${Math.round(n)}%⁩`;

export const SOCIAL = Object.freeze({
  maxWords: 12, // headline + sub line + chip + call to action, on the frame
  stampWords: 12, // the proof stamp, one quiet line
  heroShare: 0.42, // the framed product photo is the largest thing on every frame (the owner's designs, 30.11)
  revealWithinDays: 2, // a graded hit is revealed on its grading day or the next
  sameProductDays: 14,
  minDealPct: 5, // a real deal is at least 5% under the usual price the radar recorded
});

// The owner's designs (30.11): the photo framed on ivory, 4:5 (`editorial`) or square (`gallery`).
export const LAYOUTS = Object.freeze(["editorial", "gallery"]);
export const KINDS = Object.freeze(["reveal", "find", "deal"]);
export const TEMPLATES = Object.freeze(KINDS.flatMap((k) => LAYOUTS.map((l) => `${k}.${l}`)));

/** The hooks, per kind: what the viewer gets in one second. {x} fields come from the record only. */
export const HOOKS = Object.freeze({
  reveal: [
    { head: "ננעל {lead} לפני הזינוק", sub: "{growth} בהזמנות", cta: "הקישור בביו" },
    { head: "הרדאר נעל אותו {lead} לפני הזינוק", sub: "{growth} בהזמנות", cta: "הקישור בביו" },
  ],
  find: [
    { head: "תפסנו אותו כשהעולם עוד שקט", sub: "{pace} הזמנות בשבוע", cta: "הקישור בביו", needs: "world" },
    { head: "המוצר שמתחיל לרוץ עכשיו", sub: "{pace} הזמנות בשבוע", cta: "הקישור בביו" },
  ],
  deal: [
    { head: "המציאה האמיתית של היום", sub: "{raised} „הנחות” היום אחרי העלאה", needs: "raised" },
    { head: "מבצע אמיתי, בדקנו", sub: "המחיר הכי נמוך מאז {since}", needs: "low" },
    { head: "מבצע אמיתי, בדקנו", sub: "{off} מתחת למחיר הרגיל" },
  ],
});

export const DISCLOSURE = "#פרסומת · קישור שותפים";

/** Words a viewer reads (a lone dot or arrow is no word). */
export const words = (s) => String(s || "").replace(/[⁦-⁩]/g, "").split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));

const fill = (t, f) => String(t || "").replace(/\{(\w+)\}/g, (_, k) => (f[k] === undefined || f[k] === null ? `{${k}}` : String(f[k])));
const leadHe = (n) => (n === 1 ? "יום אחד" : n === 2 ? "יומיים" : `${n} ימים`);

/** A store photo the post may use as its hero: https, on AliExpress's own image hosts. */
export function heroOk(url) {
  try {
    const u = new URL(String(url || ""));
    return u.protocol === "https:" && /(^|\.)(alicdn\.com|aliexpress-media\.com|aliexpress\.com)$/.test(u.hostname);
  } catch { return false; }
}

/** The day a graded hit's store orders first reached its hit line, counted from its seal day. */
export function surgeDays(call, hitPct = 50) {
  if (call?.result !== "HIT" || !(Number(call.base) > 0) || !day(call.at)) return null;
  const line = Number(call.base) * (1 + hitPct / 100);
  const hit = (Array.isArray(call.readings) ? call.readings : []).filter((r) => Array.isArray(r) && day(r[0]) && r[0] > call.at).sort((a, b) => (a[0] < b[0] ? -1 : 1)).find((r) => Number(r[1]) >= line);
  return hit ? daysBetween(call.at, hit[0]) : null;
}

/**
 * Every post the records allow today, strongest first. Inputs: the board (full when the publisher reads
 * radar:board), whether the radar's calls are locked, the open evidence (graded new products with their
 * readings), the day's honest-sale tally (realDeal.js honestTally), the day's measured deals on the shop's
 * products (each { product, verdict } from realDeal.js dealVerdict), the ids the radar keeps HOT, verified
 * photos by item id, and the anchored days. Nothing here is estimated: a field the records lack drops the post.
 */
export function candidates({ board = null, locked = true, evidence = null, tally = null, deals = [], hot = [], photos = {}, anchors = [], today, allowOpenFinds = false } = {}) {
  const out = [];
  const hitPct = Number(evidence?.rule?.hitPct) || 50;
  const anchorOf = (d) => (Array.isArray(anchors) ? anchors : []).find((a) => a?.d === d && Number.isInteger(a.height)) || null;
  // 1. Reveal: a new-product call graded HIT on its day (or yesterday), with its measured surge and a photo.
  for (const c of Array.isArray(evidence?.calls) ? evidence.calls : []) {
    if (c?.result !== "HIT" || !ITEM.test(String(c.id || "")) || !day(c.gradedAt) || daysBetween(c.gradedAt, today) > SOCIAL.revealWithinDays || c.gradedAt > today) continue;
    const lead = surgeDays(c, hitPct);
    const photo = photos[c.id];
    if (!lead || !heroOk(photo) || hasBrandName(c.title)) continue;
    const a = anchorOf(c.at);
    out.push({ kind: "reveal", id: String(c.id), title: String(c.title || "").slice(0, 80), image: photo, score: 3000 + Number(c.growth || 0),
      fields: { lead: leadHe(lead), growth: pctLtr(Number(c.growth)) },
      stamp: a ? `נחתם ${dm(c.at)} · בלוק ביטקוין ${nf.format(a.height)}` : `נחתם ${dm(c.at)} · חתום בביטקוין`,
      facts: { sealed: c.at, graded: c.gradedAt, lead, growth: c.growth, base: c.base, block: a?.height ?? null } });
  }
  // 2. Find: a new product sealed today, only while the radar's calls are open to everyone (behind the
  //    lock a call stays a sealed envelope until its grading day, radarGate.js).
  if (!locked || allowOpenFinds) {
    for (const r of Array.isArray(board?.fresh?.risers) ? board.fresh.risers : []) {
      if (!ITEM.test(String(r?.id || "")) || r.called !== today || !heroOk(r.image) || !(num(r.weekPct) > 0) || hasBrandName(r.title)) continue;
      out.push({ kind: "find", id: String(r.id), title: String(r.title || "").slice(0, 80), image: r.image, score: 2000 + Number(r.weekPct),
        fields: { pace: pctLtr(r.weekPct), world: r.known?.world?.before === true ? 1 : null },
        stamp: `נחתם היום בביטקוין · הציון בפומבי ב־${dm(r.due)}`,
        facts: { sealed: today, due: r.due, weekPct: r.weekPct, similar: num(r.known?.similar) } });
    }
  }
  // 3. Deal: a shop product the radar keeps HOT, measured today under its usual price.
  const hotSet = new Set((Array.isArray(hot) ? hot : []).map(String));
  for (const { product: p, verdict: v } of Array.isArray(deals) ? deals : []) {
    const id = String(p?.id || "");
    if (!hotSet.has(id) || !(v?.state === "REAL_LOW" || v?.state === "LOWER") || !(num(v.now) > 0) || !(num(v.usual) > 0)) continue;
    const off = Math.round((1 - v.now / v.usual) * 100);
    const image = (p.images || []).concat(p.image || []).find(heroOk) || null;
    if (off < SOCIAL.minDealPct || !image || hasBrandName(p.title)) continue;
    // A photo a person or the studio-look runner already checked (no words on it, no collage) comes first.
    out.push({ kind: "deal", id, title: String(p.title || "").slice(0, 80), image: p.heroImage && heroOk(p.heroImage) ? p.heroImage : image, score: 1000 + off + (p.photoPicked ? 500 : 0),
      fields: { raised: num(tally?.raised) > 0 && tally?.d === today ? nf.format(tally.raised) : null, since: dm(v.since), low: v.state === "REAL_LOW" ? 1 : null, off: `${off}%` },
      chip: `${ils(v.now)} במקום ${ils(v.usual)}`,
      stamp: `המחיר נרשם כל בוקר מ־${dm(v.since)} · חתום בביטקוין`,
      facts: { now: v.now, usual: v.usual, since: v.since, state: v.state, off } });
  }
  return out.sort((a, b) => b.score - a.score);
}

/** The hook variants a candidate can use (a hook that needs a field the record lacks is skipped). */
export function hooksFor(c) {
  return (HOOKS[c.kind] || []).map((h, i) => ({ ...h, i })).filter((h) => !h.needs || (c.fields[h.needs] !== null && c.fields[h.needs] !== undefined)).map((h) => ({
    i: h.i, head: fill(h.head, c.fields), sub: fill(h.sub, c.fields), cta: h.cta || null,
  })).filter((h) => !/\{\w+\}/.test(h.head + h.sub));
}

/**
 * The one post to publish today, or none. Never the template, the headline or the product of the post
 * before; never the same product twice within SOCIAL.sameProductDays; never a frame over the word caps.
 */
export function pickPost(list = [], history = [], today) {
  const hist = (Array.isArray(history) ? history : []).filter((h) => h && day(h.at)).sort((a, b) => (a.at < b.at ? -1 : 1));
  const last = hist.at(-1) || null;
  const recentIds = new Set(hist.filter((h) => daysBetween(h.at, today) < SOCIAL.sameProductDays).map((h) => String(h.id)));
  for (const c of list) {
    if (recentIds.has(c.id)) continue;
    for (const layout of LAYOUTS) {
      const template = `${c.kind}.${layout}`;
      if (last && template === last.template) continue;
      for (const h of hooksFor(c)) {
        if (last && h.head === last.head) continue;
        const frameWords = words(h.head).length + words(h.sub).length + words(c.chip).length + words(h.cta).length;
        if (frameWords > SOCIAL.maxWords || words(c.stamp).length > SOCIAL.stampWords) continue;
        return { ...c, template, layout, hook: h.i, head: h.head, sub: h.sub, cta: h.cta, chip: c.chip || null, disclosure: DISCLOSURE, frameWords };
      }
    }
  }
  return null;
}

/** The caption: the disclosure first, the hook, what was measured, the trigger word last. No link in the body. */
export function captionOf(post) {
  if (!post) return "";
  const lines = [DISCLOSURE, "", `${post.head.replace(/[⁦-⁩]/g, "")}.`];
  if (post.kind === "reveal") lines.push(`הרדאר של LikeLink נעל את המוצר הזה ב־${dm(post.facts.sealed)}, ובקריאה של יום הציון ההזמנות שלו בחנות היו גבוהות ב־${Math.round(post.facts.growth)}% מיום החתימה.`);
  if (post.kind === "find") lines.push(`הרדאר נעל אותו היום, כשההזמנות שלו עלו ב־${Math.round(post.facts.weekPct)}% בשבוע. הציון בפומבי ב־${dm(post.facts.due)}.`);
  if (post.kind === "deal") lines.push(`היום ${ils(post.facts.now)}. המחיר הרגיל שהרדאר רשם מאז ${dm(post.facts.since)}: ${ils(post.facts.usual)}.`);
  lines.push("", post.stamp, "", "כתבו \"אני\" ואשלח לכם את הקישור בפרטי 📩", "", "#מציאות #אליאקספרס #טרנדים #LikeLink");
  return lines.join("\n");
}

/** The whole decision (pure): a post, or a quiet day with the reason. A quiet day publishes nothing. */
export function planPost(input = {}) {
  const today = day(input.today);
  if (!today) return { publish: false, reason: "no_day" };
  const list = candidates({ ...input, today });
  if (!list.length) return { publish: false, reason: "quiet" };
  const post = pickPost(list, input.history, today);
  if (!post) return { publish: false, reason: "variety_cap" };
  return { publish: true, post: { ...post, caption: captionOf(post) } };
}

/** The history line the publisher appends after a post is live (read back), for the variety cap. */
export const historyLine = (post, at, permalink = null) => ({ at, template: post.template, head: post.head, id: post.id, kind: post.kind, ...(permalink ? { permalink } : {}) });

export { addDays };
