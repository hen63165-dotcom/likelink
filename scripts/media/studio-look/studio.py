#!/usr/bin/env python3
"""LikeLink2's studio look (the owner, 30.11, with an example: a tennis bracelet on a warm stone sweep, soft light,
a gentle shadow — "this is how every picture should look").

For every listed product: choose the cleanest of the store's own photos, cut the product out of it with an open
model (rembg, CPU, no account, no key, no credits) and set it on one warm seamless backdrop with a soft contact
shadow. The product's own pixels are never repainted (no colour change, nothing drawn on it); only the background
and the shadow are ours, and every surface that shows one says so ("תמונת המוכר · רקע: LikeLink2").

Choosing the photo (each candidate measured, none guessed):
  - text burned into the photo (OCR, English + Hebrew, confident words): banners, logos, "12PCS", claims;
  - the cut-out: how much of the frame the product fills, how many separate pieces it is (a collage of 30 rings is
    a collage, a pair of earrings is two pieces), and text left on the cut-out itself;
  - the photo's own size.
A product with no candidate that passes keeps the photo it shows today (`kept`, with the reason).

  python studio.py PRODUCTS.json OUT_DIR [--size 1200] [--limit N]
Writes OUT_DIR/<id>.webp, OUT_DIR/pairs/<id>.jpg (the photo shown today beside the new one) and OUT_DIR/index.json.
"""
from __future__ import annotations

import argparse
import io
import json
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter, ImageOps
from scipy import ndimage

LABEL = "תמונת המוכר"
# Thin, long or worn things whose cut-out came out broken in the pilot (30.11: tennis bracelets with gaps and skin,
# folded tops, torsos cut at the neck): only the re-tone path, never a cut-out.
NO_CUTOUT = {"Bracelets", "Necklaces", "Clothing", "Men", "Fitness", "Hair"}
# The owner, 30.11, after the pilot: "too drawn, not natural; natural, normal, clear, like everyone uploads". The
# default is now the seller's real photo, chosen and cropped (natural); the backdrop paths stay for reference only.
MODE = __import__("os").environ.get("STUDIO_MODE", "natural")
# The owner's example (30.11): a warm stone sweep, lighter towards the top, a soft window light from the upper left.
TOP, FLOOR, LIGHT = (236, 231, 224), (226, 219, 209), (255, 252, 247)
UA = {"User-Agent": "LikeLink2-studio-look/1 (+https://likelink2.vercel.app)"}


def fetch(url: str) -> Image.Image | None:
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=20) as r:
            img = Image.open(io.BytesIO(r.read()))
            img = ImageOps.exif_transpose(img).convert("RGB")
            img.thumbnail((1400, 1400), Image.LANCZOS)
            return img
    except Exception:
        return None


def ocr_words(img: Image.Image) -> list[str]:
    """Confident words tesseract reads in the picture (≥ 3 letters or digits, confidence ≥ 75)."""
    with tempfile.NamedTemporaryFile(suffix=".png") as f:
        img.save(f.name)
        try:
            tsv = subprocess.run(["tesseract", f.name, "-", "-l", "eng+heb", "--psm", "11", "tsv"], capture_output=True, text=True, timeout=40).stdout
        except Exception:
            return []
    out = []
    for line in tsv.splitlines()[1:]:
        c = line.split("\t")
        if len(c) >= 12 and c[10] not in ("", "-1") and float(c[10]) >= 75:
            w = c[11].strip()
            if sum(ch.isalnum() for ch in w) >= 3:
                out.append(w)
    return out


_SESSION = None


def cutout(img: Image.Image) -> Image.Image:
    global _SESSION
    from rembg import new_session, remove  # noqa: PLC0415

    if _SESSION is None:
        _SESSION = new_session("isnet-general-use")
    out = remove(img, session=_SESSION, post_process_mask=True)
    a = out.split()[-1].point(lambda v: 0 if v < 20 else min(255, int(v * 1.06)))
    out.putalpha(a)
    return defringe(out)


def defringe(cut: Image.Image) -> Image.Image:
    """The old background's colour leaks into the soft edge (a dark halo off black velvet). Edge pixels only (alpha
    under 90%) take the colour of the product just inside them; the product's own opaque pixels are untouched."""
    arr = np.array(cut).astype(np.float32)
    a = arr[..., 3:4] / 255.0
    num = np.stack([ndimage.gaussian_filter(arr[..., c] * a[..., 0], 2.0) for c in range(3)], -1)
    den = ndimage.gaussian_filter(a[..., 0], 2.0)[..., None]
    est = num / np.maximum(den, 1e-4)
    edge = (a > 0) & (a < 0.9)
    arr[..., :3] = np.where(edge, est, arr[..., :3])
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGBA")


def pieces(alpha: np.ndarray) -> tuple[int, float]:
    """How many separate pieces the cut-out is (each ≥ 3% of it), and the share the largest holds."""
    mask = alpha > 128
    total = mask.sum()
    if not total:
        return 0, 0.0
    lab, n = ndimage.label(mask)
    sizes = np.bincount(lab.ravel())[1:]
    big = sizes[sizes >= 0.03 * total]
    return int(len(big)), float(sizes.max() / total)


def touches_frame(alpha: np.ndarray) -> list[str]:
    """The sides where the product runs off the photo's edge (a torso cut at the neck, an arm from outside the frame):
    cut out, it would float with a straight edge, so such a photo is never used."""
    m = alpha > 128
    sides = {"top": m[:3].any(0), "bottom": m[-3:].any(0), "left": m[:, :3].any(1), "right": m[:, -3:].any(1)}
    return [k for k, v in sides.items() if v.mean() > 0.02]


def collage_tiles(alpha: np.ndarray, rgb: np.ndarray) -> int:
    """Pieces that are rectangles filling their own box (photos pasted into a collage), and small separate pieces
    that carry text (a "18K" badge, a label tag)."""
    mask = alpha > 128
    lab, n = ndimage.label(mask)
    total = mask.sum() or 1
    tiles = 0
    for k, sl in enumerate(ndimage.find_objects(lab), start=1):
        if sl is None:
            continue
        area = (lab[sl] == k).sum()
        if area < 0.02 * total:
            continue
        box = (sl[0].stop - sl[0].start) * (sl[1].stop - sl[1].start)
        if area / max(box, 1) > 0.9 and area < 0.8 * total:
            tiles += 1
        elif area < 0.12 * total:
            crop = Image.fromarray(rgb[sl].astype(np.uint8))
            if crop.width >= 24 and crop.height >= 24 and len(ocr_words(crop.resize((crop.width * 2, crop.height * 2)))) >= 1:
                tiles += 1
    return tiles


def measure(img: Image.Image) -> dict:
    words = ocr_words(img)
    cut = cutout(img)
    a = np.array(cut.split()[-1])
    cover = float((a > 128).mean())
    n, main = pieces(a)
    box = cut.split()[-1].getbbox()
    # Text left on the cut-out itself (on white): a banner the background removal kept.
    flat = Image.new("RGB", cut.size, (255, 255, 255))
    flat.paste(cut, mask=cut.split()[-1])
    on_product = ocr_words(flat.crop(box)) if box else []
    # How dark the old background was (a thin product cut off black keeps a rougher edge): a preference, never a refusal.
    rgb = np.array(img).astype(np.float32)
    bgmask = a < 20
    bg_lum = float((rgb[bgmask] @ np.array([0.299, 0.587, 0.114])).mean()) if bgmask.any() else 255.0
    reasons = []
    edges = touches_frame(a)
    if edges:
        reasons.append("cut_by_frame_" + "_".join(edges))
    tiles = collage_tiles(a, rgb)
    if tiles:
        reasons.append(f"collage_or_badge_{tiles}")
    if cover < 0.03:
        reasons.append("product_too_small")
    if cover < 0.02:
        reasons.append("product_not_found")
    if cover > 0.82:
        reasons.append("background_kept")
    if n > 4 or (n > 2 and main < 0.35):
        reasons.append(f"collage_{n}_pieces")
    if len(on_product) >= 2:
        reasons.append("text_on_product: " + " ".join(on_product[:5]))
    if bg_lum < 70 and cover < 0.2:
        reasons.append("thin_product_cut_from_dark")  # black blobs and a rough edge; the photo stays as it is
    fg = rgb[a > 200]
    if len(fg) and float(((fg @ np.array([0.299, 0.587, 0.114])) < 30).mean()) > 0.3:
        reasons.append("dark_patches_kept")
    if min(img.size) < 380:
        reasons.append(f"small_{min(img.size)}px")
    score = (len(words) * 0.6 + len(on_product) * 2.0 + (0 if 0.08 <= cover <= 0.65 else 1.5) + max(0, n - 2) * 0.8
             + (1.5 if bg_lum < 70 else 0) - min(img.size) / 2000)
    # The re-tone path: a photo shot on a plain light background keeps every pixel of its own, its real shadow and
    # reflections; only the background's colour turns to the warm stone. Asked: a light, even background over a good
    # part of the frame, no text anywhere, no collage, the photo large enough.
    bg_px = rgb[bgmask] @ np.array([0.299, 0.587, 0.114]) if bgmask.any() else np.array([0.0])
    bg_share = float(bgmask.mean())
    tone_why = []
    if not (bg_share >= 0.3 and float(np.median(bg_px)) >= 200 and float(np.std(bg_px)) <= 22):
        tone_why.append("background_not_plain_light")
    if len(words) >= 1:
        tone_why.append("text_in_photo")
    if tiles or n > 4:
        tone_why.append("collage")
    if min(img.size) < 380:
        tone_why.append("small")
    return {"cut": cut, "box": box, "img": img, "alpha": a, "cover": round(cover, 3), "pieces": n, "words": words[:8], "onProduct": on_product[:8],
            "bgLum": round(bg_lum), "bgRef": float(np.median(bg_px)), "edges": edges, "reasons": reasons, "toneWhy": tone_why, "score": round(score, 3)}


def backdrop(size: int) -> Image.Image:
    """A warm seamless sweep: the wall eases into the floor, a soft light from the upper left, a gentle vignette."""
    w = h = size
    y = np.linspace(0, 1, h)[:, None]
    x = np.linspace(0, 1, w)[None, :]
    t = np.clip((y - 0.42) / 0.36, 0, 1)
    t = t * t * (3 - 2 * t)  # smoothstep: no horizon line
    base = np.array(TOP, np.float32) * (1 - t[..., None]) + np.array(FLOOR, np.float32) * t[..., None]
    base = np.repeat(base, w, axis=1)
    d = ((x - 0.22) / 0.75) ** 2 + ((y - 0.05) / 0.65) ** 2
    light = np.exp(-d * 1.8)[..., None] * 0.55
    base = base * (1 - light) + np.array(LIGHT, np.float32) * light
    v = ((x - 0.5) / 0.85) ** 2 + ((y - 0.55) / 0.85) ** 2
    base *= (1 - np.clip(v - 0.25, 0, 1) * 0.10)[..., None]
    rng = np.random.default_rng(11)
    base += rng.normal(0, 1.2, (h, w, 1))
    return Image.fromarray(np.clip(base, 0, 255).astype(np.uint8), "RGB").convert("RGBA")


def compose(cut: Image.Image, box, size: int = 1200, fill: float = 0.66) -> Image.Image:
    """The product, centred and resting on the floor, with a contact shadow and a soft cast shadow."""
    p = cut.crop(box)
    s = min(size * fill / p.width, size * fill / p.height)
    p = p.resize((max(1, round(p.width * s)), max(1, round(p.height * s))), Image.LANCZOS)
    bg = backdrop(size)
    x = (size - p.width) // 2
    base_y = int(size * 0.80)
    y = min(base_y - p.height, (size - p.height) // 2 + int(size * 0.04))
    a = p.split()[-1]
    # Soft cast shadow: the product's own shape, flattened onto the floor below it, far out of focus.
    flat_h = max(2, int(p.height * 0.14))
    cast = Image.new("L", (p.width, flat_h), 0)
    cast.paste(a.resize((p.width, flat_h), Image.LANCZOS), (0, 0))
    layer = Image.new("L", (size, size), 0)
    layer.paste(cast.point(lambda v: int(v * 0.30)), (x + int(p.width * 0.02), y + p.height - flat_h // 2))
    # Contact shadow: a tight dark line where the product meets the floor.
    cols = np.array(a)
    ys, xs = np.nonzero(cols > 128)
    if len(xs):
        left, right = xs.min(), xs.max()
        ell = Image.new("L", (size, size), 0)
        from PIL import ImageDraw  # noqa: PLC0415

        ImageDraw.Draw(ell).ellipse([x + left + (right - left) * 0.08, y + ys.max() - 6, x + right - (right - left) * 0.08, y + ys.max() + 10], fill=90)
        layer = Image.fromarray(np.maximum(np.array(layer.filter(ImageFilter.GaussianBlur(size * 0.022))), np.array(ell.filter(ImageFilter.GaussianBlur(size * 0.008)))))
    else:
        layer = layer.filter(ImageFilter.GaussianBlur(size * 0.022))
    shade = Image.new("RGBA", (size, size), (70, 56, 44, 0))
    shade.putalpha(layer)
    bg.alpha_composite(shade)
    bg.alpha_composite(p, (x, y))
    return bg.convert("RGB")


def retone(img: Image.Image, alpha: np.ndarray, bg_ref: float, edges: list[str], size: int = 1200) -> Image.Image:
    """The seller's own photo, its plain light background turned to the warm stone. Every background pixel keeps its
    own light (the real shadow under the product stays, scaled from the background's median), the product's pixels
    are kept as they are, and the edge between them is a soft blend of the two."""
    w, h = img.size
    if edges:  # the product runs off the photo: the photo fills the square (a crop), never a frame inside it
        s = size / min(w, h)
    else:
        s = min(size * 0.92 / w, size * 0.92 / h)
    nw, nh = max(1, round(w * s)), max(1, round(h * s))
    photo = np.array(img.resize((nw, nh), Image.LANCZOS)).astype(np.float32)
    a = np.array(Image.fromarray(alpha).resize((nw, nh), Image.LANCZOS)).astype(np.float32) / 255.0
    a = np.clip(ndimage.gaussian_filter(a, 1.2) * 1.15, 0, 1)[..., None]
    canvas = np.array(backdrop(size).convert("RGB")).astype(np.float32)
    x0, y0 = (size - nw) // 2, (size - nh) // 2
    # The square's window onto the photo (a crop when the photo is larger than the square).
    sx, sy = max(0, -x0), max(0, -y0)
    cx, cy = max(0, x0), max(0, y0)
    cw, ch = min(nw - sx, size - cx), min(nh - sy, size - cy)
    ph = photo[sy:sy + ch, sx:sx + cw]
    al = a[sy:sy + ch, sx:sx + cw]
    tone = canvas[cy:cy + ch, cx:cx + cw]
    lum = ph @ np.array([0.299, 0.587, 0.114], np.float32)
    ratio = np.clip(lum / max(bg_ref, 1.0), 0.35, 1.06)[..., None]
    out = ph * al + tone * ratio * (1 - al)
    if not edges:  # feather the photo's own border into the canvas where it is background
        fy = np.minimum(np.arange(ch), np.arange(ch)[::-1])[:, None]
        fx = np.minimum(np.arange(cw), np.arange(cw)[::-1])[None, :]
        f = np.clip(np.minimum(fy, fx) / (size * 0.04), 0, 1)[..., None]
        out = out * np.maximum(f, al) + tone * (1 - np.maximum(f, al))
    canvas[cy:cy + ch, cx:cx + cw] = out
    return Image.fromarray(np.clip(canvas, 0, 255).astype(np.uint8), "RGB")


def sharpness(img: Image.Image) -> float:
    g = np.array(img.convert("L").resize((512, round(512 * img.height / img.width))), np.float32)
    return float(ndimage.laplace(g).var())


def photo_grid(img: Image.Image) -> int:
    """Straight seams that run across most of the picture (the edges between photos pasted into a collage): the count of
    such rows and columns, 0 for one photo. A grid (a seam both ways) or three seams one way is a collage."""
    g = np.array(img.convert("L").resize((480, 480)), np.float32)
    def seams(a):
        d = np.abs(np.diff(a, axis=0)) > 20            # a sharp step between neighbouring rows
        share = d.mean(axis=1)                          # how much of the row's width steps at once
        rows = np.where(share > 0.45)[0]
        rows = rows[(rows > 12) & (rows < a.shape[0] - 13)]  # never the picture's own border
        return len({int(r) // 6 for r in rows})         # neighbouring rows are one seam
    h, v = seams(g), seams(g.T)
    return h + v if (h and v) or h >= 3 or v >= 3 else 0


def natural_crop(img: Image.Image, alpha: np.ndarray, fill: float = 0.68, max_side: int = 1200) -> Image.Image:
    """The owner, 30.11: "natural, normal, clear photos, like everyone uploads; not drawn". The seller's own photo,
    every pixel as it was: only a square crop around the product (found by the background-removal mask, used for
    the crop alone) so the product is large and in the centre. Nothing is painted, recoloured or added."""
    box = Image.fromarray(alpha).getbbox()
    w, h = img.size
    if not box:
        side = min(w, h)
        x, y = (w - side) // 2, (h - side) // 2
    else:
        bw, bh = box[2] - box[0], box[3] - box[1]
        side = int(min(min(w, h), max(max(bw, bh) / fill, max(bw, bh) * 1.04)))
        cx, cy = (box[0] + box[2]) / 2, (box[1] + box[3]) / 2
        x = int(min(max(cx - side / 2, 0), w - side))
        y = int(min(max(cy - side / 2, 0), h - side))
    crop = img.crop((x, y, x + side, y + side))
    if side > max_side:
        crop = crop.resize((max_side, max_side), Image.LANCZOS)
    return crop


def pair(before: Image.Image | None, after: Image.Image, size: int = 560) -> Image.Image:
    out = Image.new("RGB", (size * 2 + 12, size), (250, 249, 247))
    if before is not None:
        b = ImageOps.fit(before, (size, size), Image.LANCZOS)
        out.paste(b, (size + 12, 0))  # right: today (Hebrew reads right to left)
    out.paste(after.resize((size, size), Image.LANCZOS), (0, 0))
    return out


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("products")
    ap.add_argument("out")
    ap.add_argument("--size", type=int, default=1200)
    ap.add_argument("--limit", type=int, default=0)
    a = ap.parse_args()
    out = Path(a.out)
    (out / "pairs").mkdir(parents=True, exist_ok=True)
    products = json.loads(Path(a.products).read_text(encoding="utf-8"))
    if a.limit:
        products = products[: a.limit]
    index = {"about": __doc__.split("\n\n")[1].replace("\n", " "), "label": LABEL, "made": time.strftime("%Y-%m-%d"), "looks": {}, "kept": {}}
    for i, p in enumerate(products):
        t0 = time.time()
        tried = []
        best = None
        tone = None
        cutting = p.get("kind") not in NO_CUTOUT
        if MODE == "natural":
            pick = None
            for url in p["photos"][:6]:
                img = fetch(url)
                if img is None:
                    tried.append({"url": url, "reasons": ["unreadable"]})
                    continue
                m = measure(img)
                why = [r for r in m["reasons"] if not r.startswith(("cut_by_frame", "thin_product", "dark_patches", "background_kept"))]
                # Text the seller laid over the photo (a logo, "12PCS", sizes, a slogan): words read in the photo that
                # are not printed on the product itself (a watch's dial name is the product's own and stays).
                own = {w.lower() for w in m["onProduct"]}
                overlay = [w for w in m["words"] if w.lower() not in own]
                if overlay:
                    why.append("text_over_photo: " + " ".join(overlay[:4]))
                grid = photo_grid(m["img"])
                if grid:
                    why.append(f"collage_grid_{grid}")
                sharp = sharpness(img)
                if sharp < 40:
                    why.append(f"soft_{round(sharp)}")
                tried.append({"url": url, "reasons": why, "cover": m["cover"], "sharp": round(sharp)})
                score = -min(sharp, 900) / 300 - min(img.size) / 1500 + abs(m["cover"] - 0.3) * 2 + len(m["words"])
                if not why and (pick is None or score < pick[2]):
                    pick = (url, m, score)
            if pick is None:
                index["kept"][p["id"]] = {"why": [t["reasons"] for t in tried]}
                print(f"{i + 1}/{len(products)} {p['id']} kept: {[t['reasons'] for t in tried]}", flush=True)
                continue
            url, m, _ = pick
            img = natural_crop(m["img"], m["alpha"])
            name = f"{p['id']}.webp"
            img.save(out / name, "WEBP", quality=88, method=6)
            shown = fetch(p["shown"]) if p.get("shown") else None
            pair(shown, img).save(out / "pairs" / f"{p['id']}.jpg", quality=84)
            index["looks"][p["id"]] = {"file": name, "from": url, "path": "natural", "cover": m["cover"], "size": img.size[0], "kind": p.get("kind")}
            print(f"{i + 1}/{len(products)} {p['id']} natural ← {url.rsplit('/', 1)[-1]} cover {m['cover']} {img.size[0]}px ({time.time() - t0:.0f}s)", flush=True)
            continue
        for url in p["photos"][:6]:
            img = fetch(url)
            if img is None:
                tried.append({"url": url, "reasons": ["unreadable"]})
                continue
            m = measure(img)
            tried.append({"url": url, "reasons": m["reasons"], "tone": m["toneWhy"], "score": m["score"], "cover": m["cover"], "pieces": m["pieces"], "words": m["words"]})
            if not m["toneWhy"] and m["cover"] >= 0.03 and (tone is None or m["score"] < tone[1]["score"]):
                tone = (url, m)
            if cutting and not m["reasons"] and (best is None or m["score"] < best[1]["score"]):
                best = (url, m)
        if tone is None and best is None:
            index["kept"][p["id"]] = {"why": [t["reasons"] + [f"tone:{x}" for x in t.get("tone", [])] for t in tried]}
            print(f"{i + 1}/{len(products)} {p['id']} kept: {[t['reasons'] + t.get('tone', []) for t in tried]}", flush=True)
            continue
        url, m = tone or best
        path = "retone" if tone else "cutout"
        img = retone(m["img"], m["alpha"], m["bgRef"], m["edges"], a.size) if tone else compose(m["cut"], m["box"], a.size)
        name = f"{p['id']}.webp"
        img.save(out / name, "WEBP", quality=86, method=6)
        shown = fetch(p["shown"]) if p.get("shown") else None
        pair(shown, img).save(out / "pairs" / f"{p['id']}.jpg", quality=84)
        index["looks"][p["id"]] = {"file": name, "from": url, "path": path, "cover": m["cover"], "pieces": m["pieces"], "textInPhoto": m["words"][:5], "kind": p.get("kind")}
        print(f"{i + 1}/{len(products)} {p['id']} {path} ← {url.rsplit('/', 1)[-1]} cover {m['cover']} pieces {m['pieces']} text {m['words'][:3]} ({time.time() - t0:.0f}s)", flush=True)
    (out / "index.json").write_text(json.dumps(index, ensure_ascii=False, indent=1), encoding="utf-8")
    # One sheet for review: every pair (new on the left, today on the right), two pairs a row.
    files = sorted((out / "pairs").glob("*.jpg"))
    if files:
        w, h, gap = 1124, 560, 24
        rows = (len(files) + 1) // 2
        sheet = Image.new("RGB", (w * 2 + gap * 3, rows * (h + gap) + gap), (255, 255, 255))
        for k, f in enumerate(files):
            sheet.paste(Image.open(f), (gap + (k % 2) * (w + gap), gap + (k // 2) * (h + gap)))
        sheet.save(out / "sheet.jpg", quality=80)
    print(f"studio look: {len(index['looks'])} made, {len(index['kept'])} kept as they are")
    return 0


if __name__ == "__main__":
    sys.exit(main())
