// 🖼️ A proof card to share (the owner, 29.11: "כרטיס הוכחה ויראלי בקליק"): a dark 1080×1350 picture drawn in the
// visitor's own browser from a published V2 post — its first line, the day, the SHA-256 commitment the post itself
// names, its result lines and the proof page's address. Nothing else: never a pick before its reveal, never a
// source or how a pick is made. Shared with the phone's own share sheet when it takes files, else downloaded.
const W = 1080;
const H = 1350;

/** What the card says, from a feed post ({ id, text, at }). Pure. */
export function cardOf(post) {
  const lines = String(post?.text || "").split("\n").map((l) => l.trim()).filter(Boolean);
  const hashLine = lines.find((l) => /[0-9a-f]{8}…[0-9a-f]{8}/.test(l));
  const hash = hashLine ? /([0-9a-f]{8}…[0-9a-f]{8})/.exec(hashLine)[1] : null;
  const body = lines.slice(1).filter((l) => l !== hashLine && !/https?:\/\//.test(l)).slice(0, 5);
  return { title: lines[0] || "LikeLink · רדאר V2", hash, body, url: `likelink2.vercel.app/proof/${String(post?.id || "")}` };
}

function wrap(ctx, text, max) {
  const words = String(text).split(/\s+/);
  const out = [];
  let line = "";
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (ctx.measureText(t).width > max && line) { out.push(line); line = w; } else line = t;
  }
  if (line) out.push(line);
  return out;
}

/** Draws the card on a canvas (1080×1350). */
export function drawCard(canvas, card) {
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#0b1420"; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#13263a"; ctx.fillRect(60, 300, W - 120, 330);
  ctx.direction = "rtl"; ctx.textAlign = "right";
  const x = W - 90;
  ctx.fillStyle = "#a8d4ff"; ctx.font = "600 38px Heebo, Arial, sans-serif"; ctx.fillText("LikeLink · רדאר V2", x, 130);
  ctx.fillStyle = "#eef3f8"; ctx.font = "700 54px 'Frank Ruhl Libre', Georgia, serif";
  let y = 215;
  for (const l of wrap(ctx, card.title, W - 180).slice(0, 2)) { ctx.fillText(l, x, y); y += 64; }
  ctx.font = "500 32px Heebo, Arial, sans-serif"; ctx.fillStyle = "#a9b6c5"; ctx.fillText("טביעת האצבע שננעלה מראש (SHA-256)", x, 370);
  ctx.direction = "ltr"; ctx.textAlign = "left";
  ctx.font = "500 50px ui-monospace, Menlo, Consolas, monospace"; ctx.fillStyle = "#7ddfa8";
  ctx.fillText(card.hash || "—", 110, 470);
  ctx.direction = "rtl"; ctx.textAlign = "right";
  ctx.font = "500 30px Heebo, Arial, sans-serif"; ctx.fillStyle = "#a9b6c5"; ctx.fillText("ננעל לפני שהשוק זז — ללא אפשרות עריכה בדיעבד", x, 570);
  ctx.font = "500 38px Heebo, Arial, sans-serif"; ctx.fillStyle = "#eef3f8";
  y = 720;
  for (const b of card.body) for (const l of wrap(ctx, b, W - 180)) { if (y > H - 220) break; ctx.fillText(l, x, y); y += 54; }
  ctx.fillStyle = "#1d64b8"; ctx.fillRect(0, H - 150, W, 150);
  ctx.fillStyle = "#ffffff"; ctx.font = "600 36px Heebo, Arial, sans-serif"; ctx.fillText("בודקים בעצמכם:", x, H - 88);
  ctx.direction = "ltr"; ctx.textAlign = "left"; ctx.font = "500 34px ui-monospace, Menlo, monospace"; ctx.fillText(card.url, 90, H - 40);
  return canvas;
}

/** Shares (or downloads) the card of one post. Returns "shared" | "downloaded" | "failed". */
export async function shareCard(post) {
  try {
    const canvas = drawCard(document.createElement("canvas"), cardOf(post));
    const blob = await new Promise((r) => canvas.toBlob(r, "image/png"));
    if (!blob) return "failed";
    const name = `likelink-proof-${String(post.id || "card")}.png`;
    const file = new File([blob], name, { type: "image/png" });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: "LikeLink · רדאר V2", text: `https://${cardOf(post).url}` });
      return "shared";
    }
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    return "downloaded";
  } catch { return "failed"; }
}
