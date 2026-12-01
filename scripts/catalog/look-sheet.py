#!/usr/bin/env python3
"""A contact sheet of the look candidates (numbered, 6 across) for the owner to choose from by eye."""
import io, json, sys, urllib.request
from PIL import Image, ImageDraw, ImageFont

data = json.load(open(sys.argv[1], encoding="utf-8"))
picks = data["picks"]
T = 300
cols = 6
rows = (len(picks) + cols - 1) // cols
sheet = Image.new("RGB", (cols * (T + 8) + 8, rows * (T + 44) + 8), "white")
d = ImageDraw.Draw(sheet)
try:
    font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 22)
except Exception:
    font = ImageFont.load_default()
for i, p in enumerate(picks):
    x, y = 8 + (i % cols) * (T + 8), 8 + (i // cols) * (T + 44)
    try:
        with urllib.request.urlopen(urllib.request.Request(p["image"], headers={"User-Agent": "LikeLink2-look-sheet/1"}), timeout=20) as r:
            im = Image.open(io.BytesIO(r.read())).convert("RGB")
        im = im.resize((T, T)) if im.width == im.height else im.crop(((im.width - min(im.size)) // 2, (im.height - min(im.size)) // 2, (im.width + min(im.size)) // 2, (im.height + min(im.size)) // 2)).resize((T, T))
        sheet.paste(im, (x, y))
    except Exception:
        d.rectangle([x, y, x + T, y + T], outline="red")
    d.text((x + 4, y + T + 6), f"#{i + 1}  {p['price']:.0f} ILS  {p['orders']}+", fill=(15, 23, 42), font=font)
sheet.save(sys.argv[2], quality=85)
print(f"sheet: {len(picks)} candidates")
