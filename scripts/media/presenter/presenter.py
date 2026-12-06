#!/usr/bin/env python3
"""The radar's presenter says a new line, on a free CPU (the owner, 6.12: "the video is with you; each time only the
explanation changes, his voice and his talk follow it, so we build a world with this one guy").

The presenter is the owner's own AI character: a clip she made in Gemini (a young man at his desk holding a phone that
shows a mock of the radar's app). Nothing of the clip is redrawn but his mouth and jaw:

  - the clip's clean opening (scripts/media/presenter/source/base.mp4, its first 128 frames: no claim on the phone screen yet) is
    played forward, then back, for as long as the new line lasts (musetalk.base_index: a gesture reversed is still a
    gesture; a loop would jump);
  - his mouth and jaw are redrawn to the line frame by frame with the studio's free lip-sync (musetalk.py: MuseTalk
    1.5, MIT; Whisper-tiny, MIT; the SD VAE ft-mse, MIT; YuNet, MIT), laid back with the same soft oval, at the
    clip's own size (his face is smaller than the model's 256-px crop, so nothing is enlarged);
  - the line is spoken by scripts/media/voice/speak.py from the clip's own voice (an AI voice the owner made for this
    character, cloned at her request; never a real person's voice), read back and scored like every line.

Everything this makes is synthetic, and every reel built from it carries "וידאו AI" on every frame.

    python scripts/media/presenter/presenter.py --base base.mp4 --audio line.m4a --out talk.mp4
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
import tempfile
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "scripts" / "media" / "talking"))

import musetalk as mt  # noqa: E402  (the studio's lip-sync, used as it is)


def frame_rate(path: Path) -> float:
    rate = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=r_frame_rate",
                           "-of", "csv=p=0", str(path)], capture_output=True, text=True, check=True).stdout.strip()
    num, _, den = rate.partition("/")
    return float(num) / float(den or 1)


def plan(n_out: int, n_base: int, base_fps: float, fps: int = mt.FPS) -> list[int]:
    """The base frame under every output frame: the whole clean opening, forward then back (pure)."""
    span = (n_base - 1) / base_fps if n_base > 1 else 0.0
    return [mt.base_index(i, n_base, base_fps, fps=fps, keep=span) for i in range(n_out)]


def make(base: Path, audio: Path, out: Path) -> dict:
    import numpy as np
    from PIL import Image
    t0 = time.time()
    work = Path(tempfile.mkdtemp(prefix="presenter-"))
    wav = mt._voice(audio, work)
    secs = len(wav) / 16000
    n = mt.frames_for(secs)
    src = work / "base"
    src.mkdir()
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(base), str(src / "f%05d.png")], check=True)
    files = sorted(src.glob("f*.png"))
    if not files:
        raise SystemExit(f"{base}: no frames")
    idx = plan(n, len(files), frame_rate(base))
    used = sorted(set(idx))
    cache = {j: np.asarray(Image.open(files[j]).convert("RGB")) for j in used}
    det = mt._yunet(work)
    found = dict(zip(used, mt._faces([cache[j] for j in used], det)))
    faces = mt.fill_gaps([found[j] for j in idx])
    if not faces:
        raise SystemExit(f"{base.name}: no face found")
    faces = mt.smooth(faces)
    h, w = cache[used[0]].shape[:2]
    boxes = [mt.muse_box(f, w, h) for f in faces]
    crops = [np.asarray(Image.fromarray(cache[j][y1:y2, x1:x2]).resize((mt.CROP, mt.CROP), Image.LANCZOS))
             for j, (x1, y1, x2, y2) in zip(idx, boxes)]
    lips = mt.Lips()
    feats = lips.audio(wav, n)
    t1 = time.time()
    mouths = lips.mouths(crops, feats)
    t2 = time.time()
    out.parent.mkdir(parents=True, exist_ok=True)
    enc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{w}x{h}",
                            "-r", str(mt.FPS), "-i", "-", "-i", str(audio), "-map", "0:v", "-map", "1:a",
                            "-c:v", "libx264", "-crf", "15", "-preset", "slow", "-pix_fmt", "yuv420p",
                            "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-shortest", "-movflags", "+faststart", str(out)],
                           stdin=subprocess.PIPE)
    for j, (x1, y1, x2, y2), face, m in zip(idx, boxes, faces, mouths):
        bw, bh = x2 - x1, y2 - y1
        small = np.asarray(Image.fromarray(m).resize((bw, bh), Image.LANCZOS)).astype(np.float32)
        corners = ((face[10] - x1) / bw, (face[12] - x1) / bw)
        mask = mt.mouth_oval(bw, bh, (face[9] - y1) / bh, corners)[..., None]
        frame = cache[j].astype(np.float32).copy()
        frame[y1:y2, x1:x2] = frame[y1:y2, x1:x2] * (1 - mask) + small * mask
        enc.stdin.write(frame.clip(0, 255).astype(np.uint8).tobytes())
    enc.stdin.close()
    if enc.wait() != 0:
        raise SystemExit("ffmpeg failed")
    row = {"presenter": out.name, "engine": "musetalk-1.5", "frames": n, "seconds": round(secs, 3),
           "base_frames": len(files), "face_box": [boxes[0][2] - boxes[0][0], boxes[0][3] - boxes[0][1]],
           "model_s": round(t2 - t1), "s": round(time.time() - t0)}
    print(json.dumps(row), flush=True)
    return row


def main(argv=None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", required=True, help="the clip's clean opening (scripts/media/presenter/source/base.mp4)")
    ap.add_argument("--audio", required=True, help="the new line, spoken (speak.py's full track)")
    ap.add_argument("--out", required=True)
    a = ap.parse_args(argv)
    make(Path(a.base), Path(a.audio), Path(a.out))
    return 0


if __name__ == "__main__":
    sys.exit(main())
