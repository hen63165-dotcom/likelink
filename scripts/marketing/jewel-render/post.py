# Rendered frames -> the reel: 1080x1920, star glints on the stones' own highlights, the blur-out end card,
# a silent AAC track (the trending sound is added in the app), H.264 for Instagram.
import sys, os, glob, subprocess, math
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as ndi

SRC, OUT = sys.argv[1], sys.argv[2]
END = sys.argv[3] if len(sys.argv) > 3 else os.path.join(os.path.dirname(__file__), "endcard.png")
CUTS = {85, 169, 253, 313}                     # first frame of each shot
WIDE = lambda f: f < 85 or f >= 313            # wide shots get smaller, fewer glints
FPS, W, H = 24, 1080, 1920
HOLD = 12                                      # the logo stays on for half a second more

files = sorted(glob.glob(os.path.join(SRC, "f*.png")) + glob.glob(os.path.join(SRC, "f*.jpg")))
frames = [int(os.path.basename(f)[1:5]) for f in files]
last = max(frames)
end = np.asarray(Image.open(END).convert("RGBA").resize((W, H), Image.LANCZOS)).astype(np.float32) / 255

_sprites = {}


def sprite(s):
    s = int(round(s))
    if s in _sprites:
        return _sprites[s]
    R = int(2.4 * s)
    y, x = np.mgrid[-R:R + 1, -R:R + 1].astype(np.float32)
    w = 0.9 + s / 60
    long = np.exp(-np.abs(x) / (0.32 * s)) * np.exp(-(y / w) ** 2) + np.exp(-np.abs(y) / (0.32 * s)) * np.exp(-(x / w) ** 2)
    u, v = (x + y) / math.sqrt(2), (x - y) / math.sqrt(2)
    diag = 0.38 * (np.exp(-np.abs(u) / (0.16 * s)) * np.exp(-(v / w) ** 2) + np.exp(-np.abs(v) / (0.16 * s)) * np.exp(-(u / w) ** 2))
    core = np.exp(-(x * x + y * y) / (0.09 * s * s)) * 0.9
    sp = np.clip(long + diag + core, 0, 1.6)
    _sprites[s] = sp
    return sp


def glints(img, f):
    L = img @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    bg = ndi.gaussian_filter(L, 14)
    m1 = ndi.uniform_filter(L, 15); m2 = ndi.uniform_filter(L * L, 15)
    tex = np.sqrt(np.maximum(m2 - m1 * m1, 0))      # facets are busy; the studio is smooth
    mask = (L > 0.90) & (L - bg > 0.10) & (tex > 0.07)
    lab, n = ndi.label(mask)
    layer = np.zeros(L.shape, np.float32)
    if n == 0:
        return layer
    idx = np.arange(1, n + 1)
    area = ndi.sum(mask, lab, idx)
    peak = ndi.maximum(L, lab, idx)
    cont = ndi.maximum(L - bg, lab, idx)
    cy, cx = np.array(ndi.center_of_mass(mask, lab, idx)).T
    ok = (area >= 2) & (area <= 1800)
    score = np.where(ok, cont * np.sqrt(area) * peak, 0)
    order = np.argsort(-score)
    picked = []
    N, k = (3, 0.55) if WIDE(f) else (6, 1.0)
    for i in order:
        if score[i] <= 0 or len(picked) >= N:
            break
        if any((cx[i] - cx[j]) ** 2 + (cy[i] - cy[j]) ** 2 < 70 ** 2 for j in picked):
            continue
        picked.append(i)
    top = score[picked[0]] if picked else 1
    for i in picked:
        s = np.clip(12 + 8 * math.sqrt(area[i]), 16, 64) * k
        a = 0.55 + 0.45 * (score[i] / top)
        sp = sprite(s) * a
        R = sp.shape[0] // 2
        x0, y0 = int(round(cx[i])), int(round(cy[i]))
        ys, xs = slice(max(0, y0 - R), min(H, y0 + R + 1)), slice(max(0, x0 - R), min(W, x0 + R + 1))
        sy, sx = slice(ys.start - (y0 - R), ys.stop - (y0 - R)), slice(xs.start - (x0 - R), xs.stop - (x0 - R))
        layer[ys, xs] = np.maximum(layer[ys, xs], sp[sy, sx])
    return layer


def smooth(t):
    t = min(max(t, 0.0), 1.0)
    return t * t * (3 - 2 * t)


ff = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                       "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo", "-shortest",
                       "-c:v", "libx264", "-preset", "slow", "-crf", "15", "-pix_fmt", "yuv420p", "-profile:v", "high",
                       "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", OUT], stdin=subprocess.PIPE)
prev = None
prev_f = None
tint = np.array([1.0, 0.97, 0.98], np.float32)
logo_from = last - 30
out_frames = list(zip(frames, files)) + [(last + i + 1, files[-1]) for i in range(HOLD)]
for f, path in out_frames:
    im = Image.open(path).convert("RGB")
    if im.size != (W, H):
        im = im.resize((W, H), Image.LANCZOS)
    img = np.asarray(im).astype(np.float32) / 255
    fr = min(f, last)
    g = glints(img, fr)
    if prev is not None and fr not in CUTS and prev_f is not None and fr - prev_f <= 1:
        g = np.maximum(g, prev * 0.55)
    prev, prev_f = g, fr
    gl = np.clip(g, 0, 1)[..., None] * tint
    img = 1 - (1 - img) * (1 - gl)
    if f >= logo_from:
        t = (f - logo_from) / 30
        im = Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8))
        r = 26 * smooth(t)
        if r > 0.3:
            im = im.filter(ImageFilter.GaussianBlur(r))
        img = np.asarray(im).astype(np.float32) / 255
        img = img * (1 - 0.10 * smooth(t))
        a = end[..., 3:4] * smooth((t - 0.2) / 0.6)
        img = img * (1 - a) + end[..., :3] * a
    ff.stdin.write((np.clip(img, 0, 1) * 255 + 0.5).astype(np.uint8).tobytes())
ff.stdin.close()
ff.wait()
print("reel", OUT, len(out_frames), "frames")
