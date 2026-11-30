// 🖼️ LikeLink's social frames (the owner, 30.11: "bright warm ivory, a full-bleed studio product photo as the
// hero, minimal bold scannable type, the proof as one quiet luxury stamp"). Pure: an HTML page per frame for
// Chromium to render (scripts/social/render-post.mjs). Two sizes — the Reels cover (1080×1920) and the feed
// post (1080×1350) — and two layouts per kind:
//   frame   — the photo full-bleed over ≥70% of the frame, the words on an ivory band;
//   overlay — the photo over the whole frame, the words on an ivory card laid over it.
// Reels keep their words inside Instagram's safe area (under the top bar, above the caption and buttons).
// Every string printed comes from the post (postGate.js); nothing is added here but the brand mark.
export const SIZES = Object.freeze({
  reel: { w: 1080, h: 1920, safeTop: 250, safeBottom: 1500 },
  feed: { w: 1080, h: 1350, safeTop: 0, safeBottom: 1350 },
});

export const PALETTE = Object.freeze({ ivory: "#FAF9F7", ink: "#151311", taupe: "#6F6A62", hair: "#DDD7CE", stamp: "#8A847A", espresso: "#2B2621" });

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** Where the photo and the words sit (px: left, top, width, height); the renderer's QA reads them back. */
export function geometry(size = "feed", layout = "frame") {
  const S = SIZES[size] || SIZES.feed;
  if (size === "reel") return layout === "overlay" ? { photo: [0, 0, S.w, S.h], card: [40, 270, S.w - 80, 400] } : { photo: [0, 560, S.w, S.h - 560], band: [0, 0, S.w, 560] };
  return layout === "overlay" ? { photo: [0, 0, S.w, S.h], card: [40, S.h - 40 - 330, S.w - 80, 330] } : { photo: [0, 0, S.w, 960], band: [0, 960, S.w, S.h - 960] };
}

/** The page for one frame. `image` is a data URL (or https URL) of the verified store photo. */
export function frameHtml(post, { size = "feed", fontCss = "", image = post?.image } = {}) {
  const S = SIZES[size] || SIZES.feed;
  const P = PALETTE;
  const overlay = post.layout === "overlay";
  const reel = size === "reel";
  const g = geometry(size, overlay ? "overlay" : "frame");
  const box = (r) => `left:${r[0]}px;top:${r[1]}px;width:${r[2]}px;height:${r[3]}px;`;
  const words = g.card || g.band;
  const stampTop = reel ? 1430 : null;
  // The overlay card is as tall as its words: anchored under the Reels top bar, or above the feed's bottom edge.
  const wordsBox = !g.card ? box(words) : reel ? `left:${g.card[0]}px;top:${g.card[1]}px;width:${g.card[2]}px;max-height:${g.card[3]}px;` : `left:${g.card[0]}px;bottom:40px;width:${g.card[2]}px;max-height:${g.card[3]}px;`;
  const css = `${fontCss}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${S.w}px;height:${S.h}px;overflow:hidden;background:${P.ivory};color:${P.ink};font-family:Heebo,"Noto Sans Hebrew",sans-serif;-webkit-font-smoothing:antialiased}
.photo{position:absolute;${box(g.photo)}overflow:hidden;background:#efece7}
.photo img{width:100%;height:100%;object-fit:cover;object-position:center;display:block}
.words{position:absolute;${wordsBox}display:flex;flex-direction:column;justify-content:${reel && !overlay ? "flex-start" : "center"};padding:${reel && !overlay ? "262px 72px 26px" : overlay ? "40px 56px" : "40px 64px 34px"};${g.card ? `background:rgba(250,249,247,.94);border-radius:28px;box-shadow:0 18px 50px rgba(21,19,17,.18);` : `background:${P.ivory};`}}
.brand{font-weight:700;font-size:${reel ? 26 : 24}px;letter-spacing:.32em;color:${P.taupe};direction:ltr;text-align:right;margin-bottom:${reel ? 12 : 16}px}
.head{font-family:Frank,"Frank Ruhl Libre",Georgia,serif;font-weight:700;font-size:${reel ? 76 : 62}px;line-height:1.08;letter-spacing:-.005em;text-wrap:balance}
.row{display:flex;flex-wrap:wrap;align-items:center;gap:14px 18px;margin-top:${reel ? 16 : 18}px}
.sub{font-weight:500;font-size:${reel ? 34 : 30}px;color:${P.espresso}}
.chip{font-weight:700;font-size:${reel ? 32 : 28}px;padding:8px 20px;border:1.5px solid ${P.ink};border-radius:999px;direction:rtl;unicode-bidi:isolate}
.cta{font-weight:700;font-size:${reel ? 30 : 26}px;color:${P.ink};border-bottom:2px solid ${P.ink};padding-bottom:2px}
.stamp{font-weight:400;font-size:${reel ? 24 : 21}px;color:${P.stamp};letter-spacing:.01em;display:flex;align-items:center;gap:10px}
.stamp i{display:inline-block;width:9px;height:9px;border-radius:50%;background:${P.stamp}}
.inband .stamp{margin-top:auto;padding-top:18px;border-top:1px solid ${P.hair}}
.foot{margin-top:auto;display:flex;align-items:center;justify-content:space-between;gap:16px;padding-top:14px;border-top:1px solid ${P.hair}}
.foot .stamp{margin:0;padding:0;border:0}
.pill{position:absolute;background:rgba(250,249,247,.9);border-radius:999px;padding:9px 18px}
.disc{font-weight:500;font-size:${reel ? 22 : 20}px;color:${P.espresso}}`;
  const stampHtml = `<div class="stamp"><i></i><span>${esc(post.stamp)}</span></div>`;
  // The feed and the Reels "frame" keep the stamp under their words; the Reels "overlay" lays it on the photo, above the caption zone.
  const inBandStamp = !reel || !overlay;
  const bandDisclosure = reel && !overlay; // the Reels band carries the disclosure too, so the photo stays whole
  const discTop = reel ? 700 : 28;
  return `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><style>${css}</style></head><body>
<div class="photo" data-role="hero"><img src="${esc(image)}" alt=""></div>
<div class="words ${inBandStamp ? "inband" : ""}" data-role="words">
  <div class="brand">LIKELINK</div>
  <div class="head" data-role="head" data-fit="${reel && !overlay ? 1 : 2}">${esc(post.head)}</div>
  <div class="row">${post.sub ? `<span class="sub" data-role="sub">${esc(post.sub)}</span>` : ""}${post.chip ? `<span class="chip" data-role="chip">${esc(post.chip)}</span>` : ""}${post.cta ? `<span class="cta" data-role="cta">${esc(post.cta)}</span>` : ""}</div>
  ${inBandStamp ? (bandDisclosure ? `<div class="foot">${stampHtml}<span class="disc" data-role="disclosure">${esc(post.disclosure)}</span></div>` : stampHtml) : ""}
</div>
${reel && overlay ? `<div class="pill" data-role="stamp" style="right:50%;transform:translateX(50%);top:${stampTop}px">${stampHtml}</div>` : ""}
${post.preview ? `<div class="pill" style="left:28px;top:${bandDisclosure ? 590 : discTop}px;background:#b42318;color:#fff;font-weight:700;font-size:22px">${post.preview === "real" ? "תצוגה מקדימה" : "דוגמה לתבנית · נתוני דוגמה"}</div>` : ""}
${bandDisclosure ? "" : `<div class="pill disc" data-role="disclosure" style="right:28px;top:${discTop}px">${esc(post.disclosure)}</div>`}
</body></html>`;
}
