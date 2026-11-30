# LikeLink reels studio

9:16 reels (1080×1920, 30 fps) made in code with Remotion, on the same patterns as `marketing/remotion`
(timed captions, a presenter window, motion graphics). Local / CLI only: nothing here runs on Vercel, and the
site's build never loads it (its own `package.json`).

```bash
npm run render:reel                 # from the repository root: video-studio/out/radar-explainer.mp4
                                    # + four key frames in video-studio/out/radar-explainer-frames/
cd video-studio && npm run studio   # the Remotion studio, to edit a reel by eye
```

- **The host** is `public/brand/radar-host.jpg` (the site's public folder, the one source), an original
  animated character: "דמות AI" is on every frame she is in. A talking-head clip can replace the still: set
  `host.video` in the reel's data to a file under `video-studio/public/`.
- **Scenes** (`src/components`): `HostScene` (the host over the whole frame, a slow camera move), `SplitScene`
  (the radar's card on warm ivory on top, the caption on the seam, the host in a framed podcast window below;
  fixed bands so nothing overlaps), cards `TrendChart` (a drawing, labelled "איור להמחשה"), `ProofCard`
  (a sealed call from the public record: seal day, Bitcoin block, change since the seal, "ננעל לפני כולם"),
  `GradeCard`, `ProductCard`.
- **Captions** (`Captions.tsx`): RTL Hebrew, Heebo 900, one short line at a time, key words in gold `#FACC15`
  (gold letters on the host's dark frame, a gold marker under ink letters on ivory).
- **A reel is data** (`reels/<id>.mjs`): scenes, timed captions and the facts the frames print, each from the
  radar's public record of a stated day. Words follow the owner's rules: what IS, never "לא"/"אין"/"ללא",
  no promise of a hit, no brand name (`tests/videoStudio.test.mjs`).
- **Sound**: a silent AAC track only (Instagram takes it); the trending sound is chosen in the app. No music
  is made or added here.

Nothing here posts anything.
