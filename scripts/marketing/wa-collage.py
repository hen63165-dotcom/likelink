"""Single-listing contact sheet for the WhatsApp and Telegram kits."""
import sys
from PIL import Image, ImageOps

WIDTH = 1080
GAP = 4


def tiles(photos):
    n = len(photos)
    # Keep full-length clothes intact. Put two square source photos side
    # by side without losing half of each photo to a centre crop.
    if n == 2:
        return [(2, max(540, min(940, round(540 * max(im.height / im.width for im in photos)))))]
    return {1: [(1, 1080)], 3: [(1, 720), (2, 540)],
            4: [(2, 602), (2, 602)], 5: [(1, 560), (2, 405), (2, 405)]}[n]


def main(out, paths):
    photos = []
    seen = set()
    for path in paths[:5]:
        try:
            with Image.open(path) as source:
                if min(source.size) < 180 or source.width * source.height > 24000000:
                    continue
                img = ImageOps.exif_transpose(source).convert("RGB")
                signature = img.resize((16, 16)).tobytes()
                if signature in seen:
                    continue
                seen.add(signature)
                img.thumbnail((1600, 1600), Image.Resampling.LANCZOS)
                photos.append(img)
        except (ValueError, OSError, Image.DecompressionBombError):
            continue
    if not photos:
        raise SystemExit("no usable product photos")
    rows = tiles(photos)
    sheet = Image.new("RGB", (WIDTH, sum(h for _, h in rows) + GAP * (len(rows)-1)), "white")
    y = 0
    for count, height in rows:
        width = (WIDTH - GAP*(count-1)) // count
        for i in range(count):
            photo = photos.pop(0)
            ratio = (photo.width / photo.height) / (width / height)
            render = ImageOps.fit if .85 <= ratio <= 1.17 else ImageOps.contain
            block = render(photo, (width, height), method=Image.Resampling.LANCZOS)
            sheet.paste(block, (WIDTH - width - i*(width+GAP) + (width-block.width)//2, y+(height-block.height)//2))
        y += height+GAP
    sheet.save(out, "JPEG", quality=91, optimize=True)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2:])
