#!/usr/bin/env node
// Comment → private message: "comment רוצה and I'll send you the link".
// Runs on GitHub Actions every 15 minutes (.github/workflows/instagram-comment-bot.yml).
//
// For the account's recent posts it reads the caption, finds which public
// product the post is about (the caption carries the product's exact title),
// reads the comments, and to each comment that asks for the link (KEYWORDS)
// sends ONE private reply through Instagram's official private-reply API
// (allowed only as an answer to the person's own comment, within 7 days),
// then a short public reply on the comment ("sent you a DM"). That public
// reply is also the record that the comment was handled, so no state is kept.
//
// Only people who commented are messaged. The message carries the ad
// disclosure. Without IG_ACCESS_TOKEN + IG_USER_ID it sends nothing and says
// what is missing. Tokens never reach logs (Authorization header only).
import { appendFileSync, readFileSync } from "node:fs";
import { GUIDE_KEYWORD, guideMessage } from "../../src/lib/guide.js";
// The address people see (likelink.ai, src/lib/siteHosts.js; the owner, 6.12).
import { SITE_ORIGIN as PRODUCTION_ORIGIN } from "../../src/lib/siteHosts.js";

export const KEYWORDS = ["רוצה", "לינק", "קישור", "link"];
export const WINDOW_DAYS = 7; // Instagram's private-reply window
export const MAX_PER_RUN = 40;
export const PUBLIC_REPLY = "שלחתי לך בפרטי 📩";

const summary = (l) => { console.log(l); if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, l + "\n"); };

/** Does this comment ask for the link? (whole word, any punctuation / repeated last letter) */
export function asksForLink(text, keywords = KEYWORDS) {
  const t = String(text || "").toLowerCase().normalize("NFC");
  if (/(^|[^\p{L}])לא\s+(רוצה|צריכה|צריך)/u.test(t)) return false; // "לא רוצה" is not a request
  return keywords.some((k) => new RegExp(`(^|[^\\p{L}])${k}+([^\\p{L}]|$)`, "u").test(t));
}

/** The public product a post is about: the caption contains its exact title. */
export function productForCaption(caption, products) {
  const c = String(caption || "");
  return products.filter((p) => p.title && c.includes(p.title)).sort((a, b) => b.title.length - a.title.length)[0] || null;
}

/** A guide post: its caption asks for the comment "מדריך" (Luna's guide reel). */
export function isGuidePost(caption) {
  const c = String(caption || "");
  return [`"${GUIDE_KEYWORD}"`, `״${GUIDE_KEYWORD}״`, `“${GUIDE_KEYWORD}”`].some((k) => c.includes(k));
}

/** The private message: the link and the disclosure, nothing invented. */
export function privateMessage(product) {
  return [
    `היי! הנה הקישור ל${product.title}:`,
    product.affiliateUrl,
    "",
    "#פרסומת · קישור שותפים: אם תקנו דרכו ייתכן שאקבל עמלה, בלי עלות נוספת לכם. המחיר והמלאי הסופיים נקבעים בחנות.",
  ].join("\n");
}

/** Which comments to answer now (pure: the decision, not the sending). */
export function plan({ media = [], products = [], ownUsername = "", now = Date.now(), origin = PRODUCTION_ORIGIN }) {
  const out = [];
  const seen = new Set();
  const cutoff = now - WINDOW_DAYS * 86_400_000;
  for (const m of media) {
    // A guide post answers "מדריך" with the site's free guide; a product post
    // answers "רוצה" with that product's own link.
    const guide = isGuidePost(m.caption);
    const product = guide ? null : productForCaption(m.caption, products);
    if (!guide && (!product || !product.affiliateUrl)) continue;
    for (const c of m.comments || []) {
      if (out.length >= MAX_PER_RUN) return out;
      const at = Date.parse(c.timestamp);
      if (!c.id || seen.has(c.id) || !Number.isFinite(at) || at < cutoff || at > now) continue;
      if (String(c.username || "").toLowerCase() === ownUsername.toLowerCase()) continue;
      if (!asksForLink(c.text, guide ? [GUIDE_KEYWORD, ...KEYWORDS] : KEYWORDS)) continue;
      if ((c.replies || []).some((r) => String(r.username || "").toLowerCase() === ownUsername.toLowerCase())) continue; // handled
      seen.add(c.id);
      out.push({ mediaId: m.id, commentId: c.id, productId: guide ? "guide" : product.id, message: guide ? guideMessage(origin) : privateMessage(product) });
    }
  }
  return out;
}

function graph(token) {
  const host = process.env.GRAPH_HOST || (String(token).startsWith("IG") ? "graph.instagram.com" : "graph.facebook.com");
  const version = process.env.GRAPH_API_VERSION || "v23.0";
  return async (path, { method = "GET", body } = {}) => {
    const res = await fetch(`https://${host}/${version}/${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, ...(body ? { "content-type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(30_000),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json || json.error) throw new Error(`graph ${res.status} request failed or unreadable`);
    return json;
  };
}

const receipt = value => (typeof value === "string" && !!value.trim()) || (Number.isSafeInteger(value) && value > 0);
export async function replyStatus(api, userId, t) {
  let accepted = false;
  try {
    const dm = await api(`${userId}/messages`, { method: "POST", body: { recipient: { comment_id: t.commentId }, message: { text: t.message } } });
    if (!receipt(dm?.message_id)) return "PRIVATE_UNCONFIRMED";
    accepted = true;
    const reply = await api(`${t.commentId}/replies`, { method: "POST", body: { message: PUBLIC_REPLY } });
    return receipt(reply?.id) ? "BOTH_ACCEPTED" : "PUBLIC_UNCONFIRMED";
  } catch {
    return accepted ? "PUBLIC_UNCONFIRMED" : "PRIVATE_UNCONFIRMED";
  }
}

function rows(page) {
  if (!Array.isArray(page?.data)) throw new Error("Instagram list unreadable");
  return page.data;
}

async function main() {
  const token = process.env.IG_ACCESS_TOKEN || "";
  const userId = process.env.IG_USER_ID || "";
  const dry = process.argv.includes("--dry-run");
  summary(`## Instagram comment → DM · ${new Date().toISOString()}${dry ? " (dry run)" : ""}`);
  if (!token.trim() || !userId.trim()) {
    const missing = [!token.trim() && "IG_ACCESS_TOKEN", !userId.trim() && "IG_USER_ID"].filter(Boolean);
    summary("REQUIRES_CONNECTION: " + missing.join(", ") + ". Nothing was sent.");
    if (!dry) process.exitCode = 1;
    return;
  }
  const products = JSON.parse(readFileSync(new URL("../../public/snapshot/kv.json", import.meta.url), "utf8")).keys["marketplace:products"] || [];
  const api = graph(token);
  const me = await api(`${userId}?fields=username`);
  if (!me?.username) throw new Error("Instagram account not confirmed");
  const recent = await api(`${userId}/media?fields=id,caption,timestamp,permalink&limit=12`);
  const cutoff = Date.now() - WINDOW_DAYS * 86_400_000;
  const media = [];
  for (const m of rows(recent)) {
    if (Date.parse(m.timestamp) < cutoff || !productForCaption(m.caption, products)) continue;
    const comments = rows(await api(`${m.id}/comments?fields=id,text,timestamp,username&limit=50`));
    for (const c of comments) {
      if (asksForLink(c.text, isGuidePost(m.caption) ? [GUIDE_KEYWORD, ...KEYWORDS] : KEYWORDS)) {
        const replies = await api(`${c.id}/replies?fields=id,username`);
        if (replies.paging?.next) throw new Error("Incomplete reply history");
        c.replies = rows(replies);
      }
    }
    media.push({ ...m, comments });
  }
  const todo = plan({ media, products, ownUsername: me.username || "" });
  summary(`Posts about a product (last ${WINDOW_DAYS} days): ${media.length} · comments asking for the link, not yet answered: ${todo.length}`);
  if (dry) { summary("Dry run. Nothing was sent."); return; }
  const counts = { BOTH_ACCEPTED: 0, PUBLIC_UNCONFIRMED: 0, PRIVATE_UNCONFIRMED: 0 };
  for (const t of todo) {
    const state = await replyStatus(api, userId, t);
    counts[state]++;
    if (state !== "BOTH_ACCEPTED") { process.exitCode = 1; break; }
  }
  summary(`Both accepted ${counts.BOTH_ACCEPTED} · private accepted, public uncertain ${counts.PUBLIC_UNCONFIRMED} · private uncertain ${counts.PRIVATE_UNCONFIRMED} · planned ${todo.length}`);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(String(e?.message || e)); process.exitCode = 1; });
