#!/usr/bin/env node
// 🎥 node video-studio/prep-host.mjs <clip.mp4> [seconds] — turns a talking-presenter clip into the studio's host
// video: its own sound removed, 1080×1920 at 30 fps, and played forward then backward (a ping-pong loop: the last
// frame of each pass is the first of the next, so the loop has no jump) until it lasts `seconds` (default 40).
// The result is video-studio/public/host/presenter-loop.mp4 (kept out of the repository, like public/brand).
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const [clip, secs = "40"] = process.argv.slice(2);
if (!clip) { console.error("usage: prep-host.mjs <clip.mp4> [seconds]"); process.exit(2); }
const work = mkdtempSync(join(tmpdir(), "host-"));
try {
  // 1. Every frame at 30 fps, 1080×1920 (lanczos), no sound.
  execFileSync("ffmpeg", ["-y", "-v", "error", "-i", clip, "-an", "-vf", "fps=30,scale=1080:1920:flags=lanczos", "-q:v", "1", join(work, "f%04d.jpg")]);
  const frames = readdirSync(work).filter((f) => /^f\d+\.jpg$/.test(f)).sort();
  // 2. Forward, then backward without repeating the turning frames: 0…n-1, n-2…1, and again.
  const cycle = [...frames, ...frames.slice(1, -1).reverse()];
  const need = Math.ceil(Number(secs) * 30);
  const list = [];
  while (list.length < need) list.push(...cycle);
  writeFileSync(join(work, "list.txt"), list.slice(0, need).map((f) => `file '${join(work, f)}'\nduration ${1 / 30}`).join("\n"));
  mkdirSync(join(here, "public/host"), { recursive: true });
  const out = join(here, "public/host/presenter-loop.mp4");
  execFileSync("ffmpeg", ["-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", join(work, "list.txt"), "-r", "30", "-c:v", "libx264", "-crf", "15", "-preset", "slow", "-pix_fmt", "yuv420p", "-an", "-movflags", "+faststart", out]);
  console.log(`host: ${out} (${frames.length} frames a pass, ${cycle.length} a cycle, ${need} in all)`);
} finally { rmSync(work, { recursive: true, force: true }); }
