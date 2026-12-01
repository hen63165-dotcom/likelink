#!/usr/bin/env python3
"""The captions never cover the presenter's face: a check on the rendered reel itself.

    python3 video-studio/check-faces.py <reel.mp4> <timeline.json> <yunet.onnx>

For every caption on the timeline (render.mjs writes it next to the reel), three frames of the rendered MP4 (start,
middle, end) go through YuNet (OpenCV's face detector); the face found there — its box from forehead to chin, and
its mouth — must sit clear of the caption's band with a margin. Prints one line per caption and a JSON summary;
exits 1 when any caption touches the face, or when a frame with a caption shows no face at all.
"""
import json
import sys

import cv2

MARGIN = 40  # px between the face box and the caption band

def main():
    video, tl_path, model = sys.argv[1:4]
    tl = json.load(open(tl_path, encoding="utf-8"))
    cap = cv2.VideoCapture(video)
    fps = cap.get(cv2.CAP_PROP_FPS) or 30
    w, h = int(cap.get(3)), int(cap.get(4))
    det = cv2.FaceDetectorYN.create(model, "", (w, h), 0.6, 0.3, 5000)
    bad, rows = 0, []
    for c in tl["captions"]:
        band = tl["bands"]["split" if c["kind"] == "split" else "host"]
        for at in (c["from"] + 0.08, (c["from"] + c["to"]) / 2, c["to"] - 0.08):
            cap.set(cv2.CAP_PROP_POS_FRAMES, int(round(at * fps)))
            ok, fr = cap.read()
            if not ok:
                continue
            _, faces = det.detect(fr)
            if faces is None or not len(faces):
                rows.append({"at": round(at, 2), "text": c["text"], "face": None, "ok": False})
                bad += 1
                continue
            f = max(faces, key=lambda r: r[14])
            x, y, fw, fh = [int(v) for v in f[:4]]
            mouth = int(max(f[11], f[13]))
            top, bottom = band
            clear = (y + fh + MARGIN <= top) or (y >= bottom + MARGIN)
            rows.append({"at": round(at, 2), "text": c["text"], "face": [x, y, fw, fh], "mouth": mouth, "band": band, "gap": (top - (y + fh)) if y < top else (y - bottom), "ok": bool(clear)})
            bad += 0 if clear else 1
    for r in rows:
        print(f"{'ok ' if r['ok'] else 'BAD'} {r['at']:6.2f}s face={r['face']} band={r.get('band')} gap={r.get('gap')} | {r['text']}")
    print(json.dumps({"checked": len(rows), "overlaps": bad, "minGap": min((r["gap"] for r in rows if r.get("gap") is not None), default=None)}))
    return 1 if bad else 0

if __name__ == "__main__":
    sys.exit(main())
