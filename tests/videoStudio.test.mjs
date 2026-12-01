// 🎬 The reels studio (video-studio/, the owner, 30.11). What it pins, with no rendering and no network:
//   · the demo reel's data: 1080×1920 at 30 fps, 9–30 s, every caption inside its scene, captions never
//     overlapping, the call to action exactly `כתבו "ראדאר" בתגובות`, the key words really in their captions;
//   · every word on screen free of "לא"/"אין"/"ללא", no exclamation mark, no promise, no brand name;
//   · the facts the frames print are the radar's public record of 30.11.2026 (envelope sealed 25.11, its day
//     anchored in Bitcoin block 977,538, +77.8% in orders since the seal on day 5 of 14, graded 9.12);
//   · the host image is in the site's public/brand, the AI label is on her frames, the chart says it is a
//     drawing; the studio stays outside the site (its own package, no import from src/, 12 Vercel functions).
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { REEL, captionTrack, captionWords, timeline } from "../video-studio/reels/radar-explainer.mjs";
import { hasBrandName } from "../src/lib/growth/deals.js";

const root = new URL("..", import.meta.url).pathname;
const read = (p) => readFileSync(join(root, p), "utf8");
const NEGATION = /(^|[^֐-׿])(?:ו|ש|וש|כש|ה|מ)?(?:לא|אין|ללא)(?=[^֐-׿]|$)/;

test("the demo reel's timeline: 9:16 at 30 fps, captions inside their scenes and never overlapping", () => {
  assert.deepEqual([REEL.width, REEL.height, REEL.fps], [1080, 1920, 30]);
  const t = timeline(REEL);
  assert.ok(t.seconds >= 9 && t.seconds <= 30, `${t.seconds} s`);
  assert.equal(t.frames, Math.round(t.seconds * 30));
  for (const s of REEL.scenes) for (const c of s.captions) assert.ok(c.at >= 0 && c.until <= s.seconds + 1e-9 && c.until > c.at, `${s.id}: ${c.text}`);
  const track = captionTrack(REEL).sort((a, b) => a.from - b.from);
  for (let i = 1; i < track.length; i++) assert.ok(track[i].from >= track[i - 1].to - 1e-9, `${track[i - 1].text} / ${track[i].text}`);
  assert.equal(REEL.scenes.at(-1).captions.at(-1).text, "כתבו \"ראדאר\" בתגובות");
  assert.equal(REEL.scenes[0].captions[0].text, "מה זה הראדאר של לייקלינק?");
  assert.ok(REEL.scenes.some((s) => s.kind === "split") && REEL.scenes.some((s) => s.kind === "host"));
  for (const c of track) for (const w of c.em || []) assert.ok(captionWords(c).some((x) => x.em && x.w.replace(/[?.,!]/g, "") === w.replace(/[?.,!]/g, "")), `${w} in ${c.text}`);
});

test("every word on screen: no לא / אין / ללא, no exclamation, no promise, no brand name", () => {
  const texts = captionTrack(REEL).map((c) => c.text);
  // The cards' and the host's own Hebrew (literals in the components).
  for (const f of readdirSync(join(root, "video-studio/src/components"))) {
    const src = read(`video-studio/src/components/${f}`).replace(/^\s*\/\/.*$/gm, "").replace(/\{\/\*[\s\S]*?\*\/\}/g, "");
    texts.push(...[...src.matchAll(/[֐-׿][^<>"`{}]*/g)].map((m) => m[0]));
  }
  assert.ok(texts.length > 20);
  for (const t of texts) {
    assert.ok(!NEGATION.test(t), `negation: ${t}`);
    assert.ok(!/!/.test(t), `exclamation: ${t}`);
    assert.ok(!hasBrandName(t), `brand: ${t}`);
    assert.ok(!/עומד להתפוצץ|מובטח|הכי טוב|היחיד|100%/.test(t), `promise: ${t}`);
  }
});

test("the facts on the frames are the radar's public record of 30.11.2026", () => {
  assert.deepEqual(REEL.facts, { sealed: "2026-11-25", block: 977538, change: 77.8, dayN: 5, due: "2026-12-09", firstListings: 1590 });
  assert.equal(REEL.asOf, "2026-11-30");
  const cards = read("video-studio/src/components/Cards.tsx");
  assert.match(cards, /איור להמחשה/, "the chart is a drawing and says so");
  assert.match(cards, /נכון ל־/, "the proof card says the day it is true for");
  assert.match(read("video-studio/src/components/Host.tsx"), /דמות AI/, "the host is labelled as an AI character");
});

test("the host lives in the site's public/brand; the studio stays outside the site", () => {
  const host = join(root, "public/brand/radar-host.jpg");
  assert.ok(existsSync(host) && statSync(host).size > 50_000);
  assert.equal(readFileSync(host).subarray(0, 3).toString("hex"), "ffd8ff", "a JPEG");
  assert.equal(JSON.parse(read("package.json")).scripts["render:reel"], "node video-studio/render.mjs");
  const studio = JSON.parse(read("video-studio/package.json"));
  assert.ok(studio.dependencies.remotion && !JSON.parse(read("package.json")).dependencies?.remotion, "Remotion only in the studio");
  const walk = (dir) => readdirSync(dir).flatMap((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
  for (const f of walk(join(root, "src")).filter((p) => /\.(jsx?|mjs|tsx?)$/.test(p))) assert.ok(!/video-studio/.test(readFileSync(f, "utf8")), `${f} loads the studio`);
  const fns = (dir) => readdirSync(dir).reduce((n, f) => { const p = join(dir, f); return statSync(p).isDirectory() ? (f.startsWith("_") ? n : n + fns(p)) : /\.(mjs|js)$/.test(f) ? n + 1 : n; }, 0);
  assert.equal(fns(join(root, "api")), 12);
});

test("a quiet day makes no post: the old quiet picture refuses to render", async () => {
  const { spawnSync } = await import("node:child_process");
  const r = spawnSync(process.execPath, [join(root, "scripts/marketing/bip-post.mjs"), "quiet", "8", "1", "1", "1", "/tmp/never"], { encoding: "utf8" });
  assert.equal(r.status, 3);
});
