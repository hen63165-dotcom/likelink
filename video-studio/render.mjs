#!/usr/bin/env node
// 🎬 npm run render:reel [reel-id] — renders one reel to video-studio/out/<id>.mp4 (1080×1920, 30 fps, H.264), then
// cuts its key frames to out/<id>-frames/ for the eye check. Local / CLI only: no Vercel function, ₪0.
//   radar-explainer — the still host and a silent AAC track (the trending sound is added in the app).
//   radar-podcast   — her presenter clip (prep-host.mjs) and her narration (the `reels-voice` pre-release, made by
//                     .github/workflows/radar-v2-narration.yml), laid on one track; then check-faces.py checks on the
//                     rendered file that no caption touches her face.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const site = resolve(here, "..");
const id = process.argv[2] || "radar-explainer";
const compositions = { "radar-explainer": "RadarExplainer", "radar-podcast": "RadarPodcast" };
if (!compositions[id]) { console.error(`unknown reel: ${id}`); process.exit(2); }
const REPO = "hen63165-dotcom/likelink";

// 1. Dependencies (the studio has its own; the site's build never loads them).
if (!existsSync(join(here, "node_modules/.bin/remotion"))) execFileSync("npm", [existsSync(join(here, "package-lock.json")) ? "ci" : "install", "--no-audit", "--no-fund"], { cwd: here, stdio: "inherit" });

// 2. The host image: one source, the site's public/brand.
mkdirSync(join(here, "public/brand"), { recursive: true });
cpSync(join(site, "public/brand/radar-host.jpg"), join(here, "public/brand/radar-host.jpg"));

// 3. The podcast reel's own inputs: the presenter loop, the narration's report and lines, one mixed track.
let podcast = null;
if (id === "radar-podcast") {
  const { PODCAST, podcastTimeline, mixArgs, LAYOUT } = await import("./reels/radar-podcast.mjs");
  if (!existsSync(join(here, "public", PODCAST.host.video))) { console.error("the presenter loop is missing: node video-studio/prep-host.mjs <her clip.mp4>"); process.exit(2); }
  const voiceDir = join(here, "public/voice");
  mkdirSync(voiceDir, { recursive: true });
  const reportFile = join(here, PODCAST.voice.report);
  if (!existsSync(reportFile)) { console.error(`the narration report is missing: ${PODCAST.voice.report} (the "${PODCAST.voice.release}" pre-release)`); process.exit(2); }
  cpSync(reportFile, join(here, "public", PODCAST.voice.report));
  const report = JSON.parse(readFileSync(reportFile, "utf8"));
  const t = podcastTimeline(PODCAST, report);
  const missing = t.lines.filter((l) => !existsSync(join(voiceDir, l.file)));
  if (missing.length) {
    const assets = JSON.parse(execFileSync("gh", ["api", `repos/${REPO}/releases/tags/${PODCAST.voice.release}`]).toString()).assets;
    for (const l of missing) {
      const a = assets.find((x) => x.name === l.file);
      if (!a) { console.error(`narration line missing on the release: ${l.file}`); process.exit(2); }
      writeFileSync(join(voiceDir, l.file), execFileSync("gh", ["api", "-H", "Accept: application/octet-stream", `repos/${REPO}/releases/assets/${a.id}`], { maxBuffer: 64 << 20 }));
    }
  }
  execFileSync("ffmpeg", mixArgs(t, voiceDir, join(here, "public", PODCAST.voice.mix)));
  podcast = { PODCAST, t, LAYOUT };
}

// 4. A browser: REMOTION_BROWSER, else a local Chrome headless shell, else Remotion downloads its own.
const shell = (() => {
  if (process.env.REMOTION_BROWSER) return process.env.REMOTION_BROWSER;
  const base = "/opt/pw-browsers";
  if (!existsSync(base)) return null;
  for (const d of readdirSync(base).filter((x) => x.startsWith("chromium_headless_shell-"))) {
    const p = join(base, d, "chrome-headless-shell-linux64/chrome-headless-shell");
    if (existsSync(p)) return p;
  }
  return null;
})();

mkdirSync(join(here, "out"), { recursive: true });
const out = join(here, "out", `${id}.mp4`);
const args = ["remotion", "render", compositions[id], out, "--codec=h264", "--crf=18", "--enforce-audio-track", "--pixel-format=yuv420p", "--concurrency=4", ...(shell ? [`--browser-executable=${shell}`] : [])];
execFileSync("npx", args, { cwd: here, stdio: "inherit" });

// 5. Key frames for the eye check.
const frames = join(here, "out", `${id}-frames`);
mkdirSync(frames, { recursive: true });
const grab = (name, sec) => execFileSync("ffmpeg", ["-y", "-v", "error", "-ss", sec.toFixed(2), "-i", out, "-frames:v", "1", "-q:v", "2", join(frames, `${name}.jpg`)]);
if (podcast) {
  const { t, LAYOUT } = podcast;
  const sc = (sid, k) => { const s = t.scenes.find((x) => x.id === sid); return s.start + s.seconds * k; };
  const lastRole = Math.max(...t.roles.map((r) => r.at || 0));
  const cta = t.lines.find((l) => l.cta);
  [["1-hook", sc("hook", 0.5)], ["2-glide", t.scenes.find((s) => s.id === "chart").start + 0.2], ["3-chart", sc("chart", 0.75)], ["4-compass", lastRole + 0.4],
    ["5-lock", sc("lock", 0.8)], ["6-punch", t.lines.find((l) => l.scene === "punch").start + 0.5], ["7-cta", (cta.start + cta.end) / 2]].forEach(([n, s]) => grab(n, s));
  // The timeline the face check reads: every caption with its band on the frame.
  const tl = join(here, "out", `${id}-timeline.json`);
  writeFileSync(tl, JSON.stringify({ seconds: t.seconds, scenes: t.scenes.map(({ id: s, kind, start, end }) => ({ id: s, kind, start, end })), captions: t.captions.map(({ text, kind, from, to }) => ({ text, kind, from, to })),
    bands: { host: [LAYOUT.hostCaption.top, LAYOUT.hostCaption.top + LAYOUT.hostCaption.maxHeight], split: LAYOUT.split.caption } }, null, 1));
  const model = join(here, "out/.cache/yunet.onnx");
  if (!existsSync(model)) {
    mkdirSync(dirname(model), { recursive: true });
    try { execFileSync("curl", ["-sfL", "-o", model, "https://media.githubusercontent.com/media/opencv/opencv_zoo/main/models/face_detection_yunet/face_detection_yunet_2023mar.onnx"]); } catch { /* the check says it could not run */ }
  }
  try { execFileSync("python3", [join(here, "check-faces.py"), out, tl, model], { stdio: "inherit" }); }
  catch (e) { console.error(`face check: ${e.status === 1 ? "a caption touches her face" : "could not run"}`); process.exitCode = 1; }
} else {
  const { REEL, timeline } = await import("./reels/radar-explainer.mjs");
  const t = timeline(REEL).scenes;
  const at = (sceneId, k) => { const s = t.find((x) => x.id === sceneId); return s.start + s.seconds * k; };
  [["1-hook", at("hook", 0.3)], ["2-split", at("reads", 0.75)], ["3-seal", at("seal", 0.7)], ["4-cta", at("cta", 0.8)]].forEach(([n, s]) => grab(n, s));
}
console.log(`reel: ${out}\nframes: ${frames}`);
