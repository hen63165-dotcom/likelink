// 🎙️ The podcast reel of the reels studio (video-studio/reels/radar-podcast.mjs; the owner, 1.12). What it pins, with
// no rendering and no network:
//   · the structure she asked for: the hook on the full frame → the split screen (the rising curve, the scenario
//     machine, the real Bitcoin lock) with the presenter in a rounded window → a hard cut back to the full frame for
//     the punch and `כתבו "ראדאר" בתגובות`;
//   · every cut and caption timed to the narration (its own line lengths and word times), captions never overlapping,
//     never outside their scene, and none while she glides into her window;
//   · the captions never reach her face: under her chin on the full frame (her face measured with YuNet on her loop),
//     on the seam on the split screen, above her window;
//   · every word on screen free of "לא"/"אין"/"ללא", no exclamation mark, no promise, no brand name; no on-screen tag
//     (her request), and the lock's facts are the radar's public record (the 25.11 root in Bitcoin block 977,538).
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { LAYOUT, PODCAST, chunkTimes, letterTime, mixArgs, podcastTimeline, podcastWords } from "../video-studio/reels/radar-podcast.mjs";
import { hasBrandName } from "../src/lib/growth/deals.js";

const root = new URL("..", import.meta.url).pathname;
const read = (p) => readFileSync(join(root, p), "utf8");
const NEGATION = /(^|[^֐-׿])(?:ו|ש|וש|כש|ה|מ)?(?:לא|אין|ללא)(?=[^֐-׿]|$)/;
const spec = JSON.parse(read("video-studio/voice/radar-podcast.json"));

// A narration report shaped like speak.py's (LIKELINK_WORD_TIMES=1): each line ~10 letters a second, words evenly.
function fakeReport() {
  const clips = spec.lines.map((l, i) => {
    const words = l.say.split(/\s+/);
    const seconds = Math.round((l.say.replace(/\s/g, "").length / 10) * 100) / 100;
    const per = seconds / words.length;
    return { line: i + 1, file: `radar-podcast-v-0${i + 1}.m4a`, seconds, say: l.say, cer: 0, pass: true, words: words.map((w, k) => ({ w, s: +(k * per).toFixed(2), e: +(k * per + per * 0.85).toFixed(2) })) };
  });
  return { variants: [{ id: "v", clips }] };
}

test("the structure she asked for: hook full → split (curve, scenario machine, Bitcoin lock) → punch full", () => {
  assert.deepEqual([PODCAST.width, PODCAST.height, PODCAST.fps], [1080, 1920, 30]);
  const t = podcastTimeline(PODCAST, fakeReport());
  assert.deepEqual(t.scenes.map((s) => `${s.id}:${s.kind}`), ["hook:host", "chart:split", "compass:split", "lock:split", "punch:host"]);
  assert.ok(t.seconds >= 15 && t.seconds <= 45, `${t.seconds} s`);
  assert.equal(t.frames, Math.round(t.seconds * 30));
  assert.equal(t.captions.at(-1).text, "כתבו \"ראדאר\" בתגובות");
  assert.ok(t.captions.at(-1).cta);
  assert.equal(spec.lines.length, PODCAST.lines.length, "one narration line per reel line");
  assert.equal(PODCAST.host.label, false, "no on-screen tag (the owner, 1.12)");
  assert.match(PODCAST.host.video, /^host\//);
});

test("every cut and caption follows the voice: in order, inside its scene, none while she glides", () => {
  const t = podcastTimeline(PODCAST, fakeReport());
  for (let i = 1; i < t.lines.length; i++) assert.ok(t.lines[i].start >= t.lines[i - 1].end + PODCAST.gap - 1e-9);
  t.scenes.slice(1).forEach((s, k) => {
    const first = t.lines[s.lines[0]], prev = t.lines[s.lines[0] - 1];
    const glides = t.scenes[k].kind === "host" && s.kind === "split";
    const want = glides ? Math.max(prev.end - PODCAST.release, first.start - PODCAST.glide) : first.start - PODCAST.cutLead;
    assert.ok(Math.abs(s.start - want) < 1e-9, `${s.id} cuts just before its line`);
    assert.ok(s.start >= prev.end - PODCAST.release - 1e-9, `${s.id}: never before the last word of the line before`);
  });
  const caps = [...t.captions].sort((a, b) => a.from - b.from);
  for (let i = 1; i < caps.length; i++) assert.ok(caps[i].from >= caps[i - 1].to - 1e-9, `${caps[i - 1].text} / ${caps[i].text}`);
  for (const c of caps) {
    const s = t.scenes.find((x) => x.lines.includes(c.line));
    assert.ok(c.from >= s.start - 1e-9 && c.to <= s.end + 1e-9 && c.to > c.from, c.text);
    const l = t.lines[c.line];
    assert.ok(c.from <= l.end && c.to >= l.start, `${c.text} is up while its words are said`);
  }
  const glide = t.scenes.find((s) => s.id === "chart");
  assert.ok(!caps.some((c) => c.from < glide.start + PODCAST.glide && c.to > glide.start), "no caption while she glides into her window");
  // The scenario machine's roles light up in the order the voice names them, inside its scene.
  const compass = t.scenes.find((s) => s.id === "compass");
  const at = t.roles.map((r) => r.at);
  assert.ok(at.every((x) => x !== null && x >= compass.start && x <= compass.end), JSON.stringify(at));
  assert.ok(at[0] < at[1] && at[1] < at[2]);
});

test("a caption changes where the voice reaches its words (word times, snapped between words)", () => {
  const clip = { seconds: 3, words: [{ w: "אחת", s: 0, e: 0.8 }, { w: "שתיים", s: 1.0, e: 1.8 }, { w: "שלוש", s: 2.0, e: 2.9 }] };
  assert.equal(letterTime(clip, 3 / 11), 0.9, "after the first word, between it and the next");
  assert.equal(letterTime({ seconds: 4, words: [] }, 0.5), 2, "linear with no word times");
  const ch = chunkTimes(clip, [{ text: "אחת" }, { text: "שתיים שלוש" }]);
  assert.deepEqual(ch.map((c) => [c.at, c.until]), [[0, 0.9], [0.9, 3]]);
  assert.deepEqual(podcastWords({ text: "מראה את הצעד הבא:", em: ["הצעד", "הבא"] }).map((w) => w.em), [false, false, true, true]);
  assert.deepEqual(podcastWords({ text: "כתבו \"ראדאר\" בתגובות", em: ["ראדאר"] }).map((w) => w.em), [false, true, false]);
});

test("the captions never reach her face", () => {
  const F = LAYOUT.face;
  // The full frame zooms at most ×1.1 (the snap at the cut) × 1.06 (the call to action) × 1.035 (the drift) about her face.
  const zoom = 1.1 * 1.06 * 1.035;
  const chin = F.cy + (F.bottom - F.cy) * zoom;
  assert.ok(LAYOUT.hostCaption.top - chin >= 120, `full frame: ${Math.round(LAYOUT.hostCaption.top - chin)} px under her chin`);
  assert.ok(LAYOUT.hostCaption.top + LAYOUT.hostCaption.maxHeight <= LAYOUT.instagram.bottom, "above Instagram's caption zone");
  const [cardTop, cardBottom] = LAYOUT.split.card, [capTop, capBottom] = LAYOUT.split.caption, win = LAYOUT.split.window;
  assert.ok(cardTop >= LAYOUT.instagram.top && cardBottom <= capTop && capBottom <= win.y, "card, caption, window: fixed bands");
  // In her window (scale 1, her face's centre 440 px down) her forehead is well under the caption band.
  const faceTopInWindow = win.y + 440 + (F.top - F.cy);
  assert.ok(faceTopInWindow - capBottom >= 120, `split: her face starts ${faceTopInWindow - capBottom} px under the caption`);
  assert.ok(win.x >= 0 && win.x + win.w <= 1080 && win.y + win.h <= 1920);
  assert.match(read("video-studio/src/PodcastReel.tsx"), /place\(WIN\.w, WIN\.h, 1\.0, WIN\.w \/ 2, 440\)/, "the window frames her as measured here");
  assert.ok(existsSync(join(root, "video-studio/check-faces.py")), "the rendered file is checked too");
});

test("every word on screen and in the voice: no לא / אין / ללא, no exclamation, no promise, no brand, no tag", () => {
  const texts = [...PODCAST.lines.flatMap((l) => l.captions.map((c) => c.text)), ...spec.lines.map((l) => l.say), ...PODCAST.roles.flatMap((r) => [r.short, r.move])];
  for (const f of ["video-studio/src/components/PodcastCards.tsx", "video-studio/src/PodcastReel.tsx"]) {
    const src = read(f).replace(/^\s*\/\/.*$/gm, "").replace(/\{\/\*[\s\S]*?\*\/\}/g, "");
    texts.push(...[...src.matchAll(/[֐-׿][^<>"`{}]*/g)].map((m) => m[0]));
  }
  assert.ok(texts.length > 30);
  for (const t of texts) {
    assert.ok(!NEGATION.test(t), `negation: ${t}`);
    assert.ok(!/!/.test(t), `exclamation: ${t}`);
    assert.ok(!hasBrandName(t), `brand: ${t}`);
    assert.ok(!/עומד להתפוצץ|מובטח|הכי טוב|היחיד|100%/.test(t), `promise: ${t}`);
  }
  assert.doesNotMatch(read("video-studio/src/PodcastReel.tsx"), /דמות AI|AiLabel/, "no on-screen tag");
  for (const l of PODCAST.lines) for (const c of l.captions) for (const w of c.em) assert.ok(podcastWords(c).some((x) => x.em), `${w} in ${c.text}`);
});

test("the lock prints the radar's public record: the 25.11 root, in Bitcoin block 977,538", () => {
  const a = JSON.parse(read("public/ledger/anchors.json")).list.find((x) => x.d === PODCAST.facts.sealed);
  assert.ok(a, "the seal day is in the anchors archive");
  assert.equal(a.height, PODCAST.facts.block);
  assert.ok(a.sha256.startsWith(PODCAST.facts.root));
  assert.deepEqual(PODCAST.facts, { sealed: "2026-11-25", root: "e9f6280afc1d", block: 977538, change: 77.8, dayN: 6, due: "2026-12-09" });
  assert.equal(PODCAST.asOf, "2026-12-01");
  assert.match(read("video-studio/src/components/PodcastCards.tsx"), /איור להמחשה/, "the curve is a drawing and says so");
});

test("the narration lies on one track at its places; her voice is a disguised clone, made on the runner", () => {
  const t = podcastTimeline(PODCAST, fakeReport());
  const args = mixArgs(t, "/v", "/o.wav").join(" ");
  for (const l of t.lines) assert.match(args, new RegExp(`adelay=${Math.round(l.start * 1000)}:all=1`));
  assert.match(args, /loudnorm=I=-14/);
  const wf = read(".github/workflows/radar-v2-narration.yml");
  assert.match(wf, /disguiseFilter/, "pitch and formants moved before the model hears her");
  assert.match(wf, /--ref "\$RUNNER_TEMP\/moved\.wav"/);
  assert.doesNotMatch(wf, /--ref "?\$RUNNER_TEMP\/ref\.wav/, "never her unchanged sample");
  assert.match(wf, /rm -f "\$ref"/);
  const report = join(root, "video-studio/voice/radar-podcast-lines.json");
  if (existsSync(report)) {
    const r = JSON.parse(readFileSync(report, "utf8"));
    assert.equal(r.variants[0].clips.length, PODCAST.lines.length);
    for (const c of r.variants[0].clips) assert.ok(c.seconds > 0.5 && Array.isArray(c.words) && c.words.length > 0, `line ${c.line}`);
  }
});
