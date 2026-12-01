// "הראדאר של לייקלינק" — the podcast reel (the owner, 1.12): her animated presenter (her own clip, its sound removed,
// a ping-pong loop: prep-host.mjs) speaking in the owner's own voice, disguised (video-studio/voice/radar-podcast.json,
// spoken by .github/workflows/radar-v2-narration.yml). Every cut and caption is timed to that voice: each line's start
// and length come from the narration's own report, and a caption's change inside a line from the word times the
// speech recognition heard (`chunkTimes`). Hook on the full frame → split screen (the rising curve, the scenario
// machine, the real Bitcoin lock) with the presenter in a rounded window → a hard cut back to the full frame for the
// punch and the call to action.
// No on-screen tag (the owner, 1.12: "בלי שום תגית 'דמות AI' על המסך"); the post's caption says the presenter is
// animated and the voice cloned. Words follow her rules: what IS, never "לא"/"אין"/"ללא", no promise, no brand.
export const PODCAST = {
  id: "radar-podcast",
  title: "הראדאר של לייקלינק",
  fps: 30,
  width: 1080,
  height: 1920,
  asOf: "2026-12-01",
  host: { video: "host/presenter-loop.mp4", label: false },
  voice: { spec: "voice/radar-podcast.json", report: "voice/radar-podcast-lines.json", release: "reels-voice", mix: "voice/radar-podcast-mix.wav" },
  // The radar's public record of 1.12.2026: the open envelope sealed on 25.11 (the hottest by its measured change),
  // the day's ledger root and the Bitcoin block that holds it (otsUpgrade anchors, checked against mempool.space).
  facts: { sealed: "2026-11-25", root: "e9f6280afc1d", block: 977538, change: 77.8, dayN: 6, due: "2026-12-09" },
  lead: 0.15, // silence before the first word (s)
  gap: 0.22, // between lines (s)
  tail: 1.5, // after the last word, so the call to action can be read (s)
  release: 0.2, // a line ends this long after its last heard word: the clip's quiet tail (a breath) is cut (s)
  cutLead: 0.07, // a cut lands this much before the line it belongs to (s)
  glide: 0.4, // the presenter's glide from the full frame into her window (s): it runs in the pause before the line,
  //             right after the hook's last word, and no caption shows while she moves
  lines: [
    { scene: "hook", kind: "host", captions: [
      { text: "רוצים לדעת מה מתחיל לרוץ,", em: ["לרוץ"] },
      { text: "עוד לפני שכולם מכירים?", em: ["לפני", "שכולם"] },
    ] },
    { scene: "chart", kind: "split", top: "chart", captions: [
      { text: "הראדאר של לייקלינק", em: ["הראדאר"] },
      { text: "קורא כל בוקר את העולם,", em: ["העולם"] },
      { text: "ומסמן מוצרים בתחילת העלייה.", em: ["בתחילת", "העלייה"] },
    ] },
    { scene: "compass", kind: "split", top: "compass", captions: [
      { text: "מכונת התרחישים", em: ["התרחישים"] },
      { text: "מראה את הצעד הבא:", em: ["הצעד", "הבא"] },
      { text: "לסוחרים, למשפיענים ולקונים.", em: [] },
    ] },
    { scene: "lock", kind: "split", top: "lock", captions: [
      { text: "וכל קביעה ננעלת מראש בביטקוין,", em: ["מראש", "בביטקוין"] },
      { text: "ומקבלת ציון בפומבי.", em: ["בפומבי"] },
      { text: "גם הטעויות.", em: ["הטעויות"] },
    ] },
    { scene: "punch", kind: "host", captions: [
      { text: "רוצים לראות מה ננעל השבוע?", em: ["ננעל", "השבוע"] },
    ] },
    { scene: "punch", kind: "host", cta: true, captions: [
      { text: "כתבו \"ראדאר\" בתגובות", em: ["ראדאר"] },
    ] },
  ],
  // The scenario machine's three roles light up as the voice names them (letters into the line's spoken text).
  roles: [
    { id: "seller", word: "לסוחרים", short: "סוחרים", move: "הצעה וחבילה" },
    { id: "creator", word: "למשפיענים", short: "משפיענים", move: "זווית ויראלית" },
    { id: "shopper", word: "ולקונים", short: "קונים", move: "צ'קליסט קנייה חכמה" },
  ],
};

// Where things sit on the 1080×1920 frame (px). The presenter's face, measured on every 10th frame of her loop with
// YuNet (video-studio/check-faces.py): box 420–942 down, mouth 756–842. On the full frame the captions start well
// under her chin; on the split screen they sit on the seam between the card and her window.
export const LAYOUT = {
  face: { top: 420, bottom: 942, left: 432, right: 840, cx: 636, cy: 681 },
  hostCaption: { top: 1215, maxHeight: 210 },
  split: { card: [205, 865], caption: [880, 1010], window: { x: 40, y: 1030, w: 1000, h: 850, r: 40 } },
  instagram: { top: 200, bottom: 1500 },
};

const LETTERS = /[א-תa-z0-9]/gi;
const letters = (s) => (String(s || "").match(LETTERS) || []).length;

/** A word list split for display: each word, and whether it is a key word (shown in yellow). Pure. */
export function podcastWords(c) {
  const bare = (w) => w.replace(/[?.,!:;"״“”]/g, "");
  const em = new Set((c.em || []).map(bare));
  return String(c.text).split(/\s+/).filter(Boolean).map((w) => ({ w, em: em.has(bare(w)) }));
}

/**
 * The time (s, from the line's own start) at which `frac` of the line's letters has been spoken, snapped to the gap
 * between two heard words; linear over the clip when the narration kept no word times. Pure.
 */
export function letterTime(clip, frac) {
  const words = (clip.words || []).filter((w) => letters(w.w) > 0 && Number.isFinite(w.s) && Number.isFinite(w.e));
  if (!words.length) return clip.seconds * frac;
  const total = words.reduce((n, w) => n + letters(w.w), 0);
  const target = frac * total;
  let cum = 0, best = 0, bestD = Infinity;
  for (let j = 0; j < words.length; j++) {
    cum += letters(words[j].w);
    const d = Math.abs(cum - target);
    if (d < bestD) { bestD = d; best = j; }
  }
  const next = words[best + 1];
  return next ? (words[best].e + next.s) / 2 : words[best].e;
}

/** Each caption's start and end inside its line (s from the line's start), by its share of the displayed letters. */
export function chunkTimes(clip, captions) {
  const all = captions.reduce((n, c) => n + letters(c.text), 0) || 1;
  let done = 0;
  const cuts = [0];
  for (let k = 0; k < captions.length - 1; k++) { done += letters(captions[k].text); cuts.push(letterTime(clip, done / all)); }
  cuts.push(clip.seconds);
  return captions.map((c, k) => ({ ...c, at: cuts[k], until: cuts[k + 1] }));
}

/**
 * The whole reel from the narration's report: every line placed one after the other (lead, the gaps, the tail),
 * the scenes (consecutive lines of one scene merged; a cut just before its line), every caption on the absolute
 * clock, and the moments the scenario machine's roles are named. Pure.
 */
export function podcastTimeline(reel, report) {
  const variant = (report?.variants || [])[0];
  const clips = variant?.clips || [];
  if (clips.length !== reel.lines.length) throw new Error(`the narration has ${clips.length} lines, the reel ${reel.lines.length}`);
  let t = reel.lead;
  const lines = reel.lines.map((l, i) => {
    const raw = clips[i];
    const last = (raw.words || []).at(-1);
    const seconds = last && Number.isFinite(last.e) ? Math.min(raw.seconds, last.e + reel.release) : raw.seconds;
    const c = { ...raw, seconds };
    const out = { ...l, i, file: c.file, start: t, end: t + seconds, seconds, clip: c };
    t = out.end + reel.gap;
    return out;
  });
  const seconds = lines.at(-1).end + reel.tail;
  const scenes = [];
  for (const l of lines) {
    const last = scenes.at(-1);
    if (last && last.id === l.scene) { last.lines.push(l.i); continue; }
    const prev = lines[l.i - 1];
    const glides = last && last.kind === "host" && l.kind === "split";
    // a cut lands just before its line; the glide into her window starts as soon as the line before has been said
    const start = !scenes.length ? 0 : glides ? Math.max(prev.end - reel.release, l.start - reel.glide) : Math.max(0, l.start - reel.cutLead);
    scenes.push({ id: l.scene, kind: l.kind, top: l.top || null, start, lines: [l.i] });
  }
  scenes.forEach((s, k) => { s.end = k < scenes.length - 1 ? scenes[k + 1].start : seconds; s.seconds = s.end - s.start; });
  const captions = lines.flatMap((l, li) => {
    const next = lines[li + 1];
    return chunkTimes(l.clip, l.captions).map((c, k, arr) => ({
      text: c.text, em: c.em, scene: l.scene, kind: l.kind, cta: Boolean(l.cta), line: l.i,
      from: l.start + c.at - (k === 0 ? 0.04 : 0),
      // the last caption of a line stays up through the pause, and the very last one to the end
      to: k === arr.length - 1 ? (next ? next.start - 0.04 : seconds) : l.start + c.until,
    }));
  });
  // A caption lives inside its own scene: a cut to another layout never carries it over.
  for (const c of captions) {
    const s = scenes.find((x) => x.lines.includes(c.line));
    c.from = Math.max(c.from, s.start);
    c.to = Math.min(c.to, s.end);
  }
  // While she glides from the full frame into her window her face crosses both caption bands: no caption then.
  for (const s of scenes) {
    const before = scenes[scenes.indexOf(s) - 1];
    if (s.kind !== "split" || !before || before.kind !== "host") continue;
    const clear = s.start + reel.glide;
    for (const c of captions) {
      if (c.kind === "host" && c.from < s.start && c.to > s.start) c.to = s.start;
      if (c.kind === "split" && c.from < clear && c.to > s.start) c.from = Math.max(c.from, clear);
    }
  }
  const roleLine = lines.find((l) => l.scene === "compass");
  const roles = (reel.roles || []).map((r) => {
    if (!roleLine) return { ...r, at: null };
    const say = String(roleLine.clip.say || "");
    const pos = say.indexOf(r.word.replace(/^ו/, ""));
    const frac = pos < 0 ? null : letters(say.slice(0, pos)) / Math.max(1, letters(say));
    return { ...r, at: frac === null ? null : roleLine.start + letterTime(roleLine.clip, frac) };
  });
  return { lines, scenes, captions, roles, seconds, frames: Math.round(seconds * reel.fps) };
}

/** The ffmpeg inputs and filter that lay the narration's lines on one track at their places, loudness-normalised. */
export function mixArgs(timeline, dir, out) {
  const inputs = timeline.lines.flatMap((l) => ["-i", `${dir}/${l.file}`]);
  // each line cut at its own end (the quiet tail after the last word goes) with a 60 ms fade, then put in its place
  const parts = timeline.lines.map((l, k) => `[${k}:a]aresample=48000,atrim=0:${l.seconds.toFixed(3)},afade=t=out:st=${Math.max(0, l.seconds - 0.06).toFixed(3)}:d=0.06,adelay=${Math.round(l.start * 1000)}:all=1[a${k}]`);
  const mix = `${timeline.lines.map((_, k) => `[a${k}]`).join("")}amix=inputs=${timeline.lines.length}:normalize=0,apad,atrim=0:${timeline.seconds.toFixed(3)},loudnorm=I=-14:TP=-1.5:LRA=9[out]`;
  return ["-y", "-v", "error", ...inputs, "-filter_complex", `${parts.join(";")};${mix}`, "-map", "[out]", "-ac", "2", "-ar", "48000", out];
}
