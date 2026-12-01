// "מה זה הראדאר של לייקלינק" — the first reel of the video studio (the owner, 30.11). Data only: the scenes,
// the timed captions and the facts the frames print. Every fact is the radar's public record of 30.11.2026
// (the locked board's envelope sealed on 25.11, its day's Bitcoin block, the change in orders since the seal,
// the listings read before their first sale that morning); the chart is drawn and labelled "איור להמחשה".
// The words follow the owner's rules: what IS, no "לא"/"אין"/"ללא", no promise of a hit, no brand name.
export const REEL = {
  id: "radar-explainer",
  title: "מה זה הראדאר של לייקלינק",
  fps: 30,
  width: 1080,
  height: 1920,
  asOf: "2026-11-30",
  host: { image: "brand/radar-host.jpg", video: null },
  facts: {
    sealed: "2026-11-25",
    block: 977538,
    change: 77.8,
    dayN: 5,
    due: "2026-12-09",
    firstListings: 1590,
  },
  scenes: [
    {
      id: "hook", kind: "host", seconds: 3.8,
      captions: [
        { text: "מה זה הראדאר של לייקלינק?", em: ["הראדאר"], at: 0.2, until: 2.0 },
        { text: "הוא מחפש מוצרים בתחילת העלייה", em: ["בתחילת", "העלייה"], at: 2.0, until: 3.8 },
      ],
    },
    {
      id: "reads", kind: "split", top: "chart", seconds: 5.0,
      captions: [
        { text: "כל בוקר הוא קורא אלפי מוצרים חדשים", em: ["אלפי"], at: 0.2, until: 2.6 },
        { text: "ומסמן את מה שמתחיל לעלות", em: ["לעלות"], at: 2.6, until: 5.0 },
      ],
    },
    {
      id: "seal", kind: "split", top: "proof", seconds: 5.4,
      captions: [
        { text: "כל בחירה ננעלת מראש", em: ["מראש"], at: 0.2, until: 2.6 },
        { text: "עם חותמת זמן בביטקוין", em: ["בביטקוין"], at: 2.6, until: 5.4 },
      ],
    },
    {
      id: "grade", kind: "split", top: "grade", seconds: 5.0,
      captions: [
        { text: "ביום הציון כולם רואים את התוצאה", em: ["כולם", "רואים"], at: 0.2, until: 2.7 },
        { text: "פגיעה או החטאה, הכל נשאר בספר", em: ["הכל", "נשאר"], at: 2.7, until: 5.0 },
      ],
    },
    {
      id: "cta", kind: "host", seconds: 4.4, cta: true,
      captions: [
        { text: "רוצים לראות מה הוא נעל השבוע?", em: ["השבוע"], at: 0.2, until: 2.0 },
        { text: "כתבו \"ראדאר\" בתגובות", em: ["\"ראדאר\""], at: 2.0, until: 4.4 },
      ],
    },
  ],
};

export const FADE = 0.3; // seconds of cross-fade between scenes

/** Where each scene starts (seconds) and the whole reel's length. Pure. */
export function timeline(reel = REEL) {
  let t = 0;
  const scenes = reel.scenes.map((s) => { const out = { ...s, start: t }; t += s.seconds; return out; });
  return { scenes, seconds: t, frames: Math.round(t * reel.fps) };
}

/** Every caption with its absolute time (seconds). Pure. */
export function captionTrack(reel = REEL) {
  return timeline(reel).scenes.flatMap((s) => s.captions.map((c) => ({ ...c, scene: s.id, from: s.start + c.at, to: s.start + c.until })));
}

/** A caption split into words, each marked when it is a key word (shown in gold). Pure. */
export function captionWords(c) {
  const em = new Set((c.em || []).map((w) => w.replace(/[?.,!]/g, "")));
  return String(c.text).split(/\s+/).filter(Boolean).map((w) => ({ w, em: em.has(w.replace(/[?.,!]/g, "")) }));
}

/** Hebrew day "d.m.yyyy". */
export const dmy = (d) => `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}.${d.slice(0, 4)}`;
export const dm = (d) => `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}`;
