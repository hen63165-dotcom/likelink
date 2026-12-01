#!/usr/bin/env node
// 🎬 npm run render:reel [reel-id] — renders one reel to video-studio/out/<id>.mp4 (1080×1920, 30 fps, H.264,
// a silent AAC track so Instagram takes it; the trending sound is added in the app, never made up here),
// then cuts four key frames to out/<id>-frames/ for the eye check. Local / CLI only: no Vercel function, ₪0.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const site = resolve(here, "..");
const id = process.argv[2] || "radar-explainer";
const compositions = { "radar-explainer": "RadarExplainer" };
if (!compositions[id]) { console.error(`unknown reel: ${id}`); process.exit(2); }

// 1. Dependencies (the studio has its own; the site's build never loads them).
if (!existsSync(join(here, "node_modules/.bin/remotion"))) execFileSync("npm", [existsSync(join(here, "package-lock.json")) ? "ci" : "install", "--no-audit", "--no-fund"], { cwd: here, stdio: "inherit" });

// 2. The host image: one source, the site's public/brand.
mkdirSync(join(here, "public/brand"), { recursive: true });
cpSync(join(site, "public/brand/radar-host.jpg"), join(here, "public/brand/radar-host.jpg"));

// 3. A browser: REMOTION_BROWSER, else a local Chrome headless shell, else Remotion downloads its own.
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

// 4. Four key frames for the eye check: the hook, the split-screen, the seal, the call to action.
const { REEL, timeline } = await import("./reels/radar-explainer.mjs");
const t = timeline(REEL).scenes;
const at = (sceneId, k) => { const s = t.find((x) => x.id === sceneId); return s.start + s.seconds * k; };
const frames = join(here, "out", `${id}-frames`);
mkdirSync(frames, { recursive: true });
[["1-hook", at("hook", 0.3)], ["2-split", at("reads", 0.75)], ["3-seal", at("seal", 0.7)], ["4-cta", at("cta", 0.8)]].forEach(([name, sec]) => {
  execFileSync("ffmpeg", ["-y", "-v", "error", "-ss", sec.toFixed(2), "-i", out, "-frames:v", "1", "-q:v", "2", join(frames, `${name}.jpg`)]);
});
console.log(`reel: ${out}\nframes: ${frames}`);
