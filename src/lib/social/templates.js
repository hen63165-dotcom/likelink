// 🖼️ LikeLink's social frames (the owner, 30.11: "bright warm ivory, a full-bleed studio product photo as the
// hero, minimal bold scannable type, the proof as one quiet luxury stamp"). Pure: an HTML page per frame for
// Chromium to render (scripts/social/render-post.mjs). Two sizes — the Reels cover (1080×1920) and the feed
// post (1080×1350) — and two layouts per kind (`geometry`): `editorial` (the photo 4:5) and `gallery` (square),
// both after the owner's three designs of 30.11: a centred kicker and bold headline, the photo framed on ivory,
// a thin warm rule, one quiet line at the foot. The Reels headline sits under Instagram's top bar.
// Every string printed comes from the post (postGate.js); nothing is added here but the kicker.
export const SIZES = Object.freeze({
  reel: { w: 1080, h: 1920, safeTop: 250, safeBottom: 1860 },
  feed: { w: 1080, h: 1350, safeTop: 0, safeBottom: 1350 },
});

export const PALETTE = Object.freeze({ ivory: "#FAF9F7", ink: "#151311", taupe: "#6F6A62", hair: "#DDD7CE", stamp: "#8A847A", espresso: "#2B2621" });

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/**
 * Where the photo and the words sit (px: left, top, width, height); the renderer's QA reads them back.
 * The owner's three designs (30.11): a centred kicker and a bold centred headline at the top, the product
 * photo framed with wide ivory margins, a thin warm rule under it and one quiet line at the foot.
 *   editorial — the photo 4:5, as tall as the frame allows;
 *   gallery   — the photo square, the headline a step larger.
 */
export function geometry(size = "feed", layout = "editorial") {
  const S = SIZES[size] || SIZES.feed;
  if (size === "reel") return layout === "gallery"
    ? { head: [80, 270, S.w - 160, 330], photo: [70, 640, S.w - 140, S.w - 140], rule: 1600, foot: 1640 }
    : { head: [80, 260, S.w - 160, 300], photo: [100, 590, S.w - 200, Math.round((S.w - 200) * 1.25)], rule: 1730, foot: 1762 };
  return layout === "gallery"
    ? { head: [70, 56, S.w - 140, 196], photo: [140, 262, S.w - 280, S.w - 280], rule: 1086, foot: 1112 }
    : { head: [70, 56, S.w - 140, 190], photo: [130, 262, S.w - 260, Math.round((S.w - 260) * 0.98)], rule: 1086, foot: 1112 };
}

/** The kicker over the headline, per kind (the owner's designs: "LIKELINK RADAR", "בדיקת הראדאר היומית"). */
export const KICKER = Object.freeze({ reveal: "LIKELINK RADAR", find: "נעילת היום · LIKELINK", deal: "בדיקת הראדאר היומית" });

/** The page for one frame. `image` is a data URL (or https URL) of the verified store photo. */
export function frameHtml(post, { size = "feed", fontCss = "", image = post?.image } = {}) {
  const S = SIZES[size] || SIZES.feed;
  const P = PALETTE;
  const reel = size === "reel";
  const g = geometry(size, post.layout === "gallery" ? "gallery" : "editorial");
  const box = (r) => `left:${r[0]}px;top:${r[1]}px;width:${r[2]}px;height:${r[3]}px;`;
  const big = post.layout === "gallery";
  const css = `${fontCss}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${S.w}px;height:${S.h}px;overflow:hidden;background:${P.ivory};color:${P.ink};font-family:Heebo,"Noto Sans Hebrew",sans-serif;-webkit-font-smoothing:antialiased}
.top{position:absolute;${box(g.head)}display:flex;flex-direction:column;align-items:center;justify-content:flex-end;text-align:center}
.kicker{font-weight:500;font-size:${reel ? 30 : 22}px;letter-spacing:.22em;color:${P.espresso};margin-bottom:${reel ? 30 : 14}px;unicode-bidi:isolate}
.head{font-weight:800;font-size:${reel ? (big ? 88 : 80) : big ? 62 : 56}px;line-height:1.16;letter-spacing:-.01em;color:#2a2622;text-wrap:balance}
.sub{margin-top:${reel ? 18 : 10}px;font-weight:500;font-size:${reel ? 36 : 26}px;color:${P.taupe}}
.sub b{font-weight:700;color:${P.ink};padding:0 6px}
.photo{position:absolute;${box(g.photo)}overflow:hidden;background:#efece7}
.photo img{width:100%;height:100%;object-fit:cover;object-position:center;display:block}
.rule{position:absolute;left:${g.photo[0]}px;width:${g.photo[2]}px;top:${g.rule}px;height:2px;background:linear-gradient(90deg,rgba(201,184,163,0),#C9B8A3 18%,#C9B8A3 82%,rgba(201,184,163,0))}
.foot{position:absolute;left:60px;right:60px;top:${g.foot}px;display:flex;flex-direction:column;align-items:center;gap:${reel ? 12 : 8}px;text-align:center}
.stamp{font-weight:500;font-size:${reel ? 30 : 22}px;color:${P.espresso};letter-spacing:.01em}
.disc{font-weight:400;font-size:${reel ? 22 : 17}px;color:${P.stamp}}`;
  const kicker = KICKER[post.kind] || "LIKELINK RADAR";
  const subLine = [post.sub ? esc(post.sub) : "", post.chip ? `<b data-role="chip">${esc(post.chip)}</b>` : ""].filter(Boolean).join(" · ");
  const foot = [post.stamp, post.cta].filter(Boolean).map(esc).join(" · ");
  return `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><style>${css}</style></head><body>
<div class="top" data-role="words">
  <div class="kicker">${esc(kicker)}</div>
  <div class="head" data-role="head" data-fit="${reel ? 3 : 2}">${esc(post.head)}</div>
  ${subLine ? `<div class="sub" data-role="sub">${subLine}</div>` : ""}
</div>
<div class="photo" data-role="hero"><img src="${esc(image)}" alt=""></div>
<div class="rule"></div>
<div class="foot"><div class="stamp" data-role="stamp">${foot}</div><div class="disc" data-role="disclosure">${esc(post.disclosure)}</div></div>
${post.preview ? `<div style="position:absolute;left:24px;top:${reel ? 200 : 14}px;background:#b42318;color:#fff;border-radius:999px;padding:6px 14px;font-weight:700;font-size:${reel ? 22 : 16}px">${post.preview === "real" ? "תצוגה מקדימה" : "דוגמה לתבנית · נתוני דוגמה"}</div>` : ""}
</body></html>`;
}
