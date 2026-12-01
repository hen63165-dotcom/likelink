// The podcast reel (reels/radar-podcast.mjs): one continuous presenter video under the whole reel, moved between the
// full frame (hook, punch) and a rounded window (the split screen) — it glides into the window at the first split
// and cuts straight back to the full frame for the punch. Above her: the ivory top half with its card, the
// narration (one mixed track), and the captions — Hebrew, RTL, bold white on a dark rounded field, key words in
// yellow, always in their band: under her chin on the full frame, on the seam on the split screen.
import { AbsoluteFill, Audio, OffthreadVideo, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { LAYOUT, podcastTimeline, podcastWords } from "../reels/radar-podcast.mjs";
import { C, CLAMP, FONT } from "./theme";
import { ChartCard, CompassCard, LockCard } from "./components/PodcastCards";

export type PodcastProps = { reel: any; report: any };

const W = 1080, H = 1920;
const F = LAYOUT.face;
const WIN = LAYOUT.split.window;

/** The video's scale and offset that put her face at (fx, fy) inside a box of w×h, always covering the box. */
function place(w: number, h: number, s: number, fx: number, fy: number) {
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  return { s, x: clamp(fx - F.cx * s, w - W * s, 0), y: clamp(fy - F.cy * s, h - H * s, 0) };
}

const HostLayer: React.FC<{ reel: any; t: any }> = ({ reel, t }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const now = frame / fps;
  const k = Math.max(0, t.scenes.findIndex((s: any) => now >= s.start && now < s.end));
  const scene = t.scenes[k] || t.scenes[0];
  const prev = t.scenes[k - 1];
  const local = now - scene.start;
  // into the window: a 0.45 s glide from the full frame; back to the full frame: a hard cut with a quick snap-zoom
  let p = 0;
  if (scene.kind === "split") p = prev && prev.kind === "host" ? spring({ frame: Math.round(local * fps), fps, config: { damping: 20, stiffness: 150 } }) : 1;
  const snap = scene.kind === "host" && k > 0 ? interpolate(local, [0, 0.3], [1.1, 1], CLAMP) : 1;
  const cta = t.lines.find((l: any) => l.cta);
  const push = cta ? interpolate(now, [cta.start, cta.end], [1, 1.06], CLAMP) : 1;
  const drift = interpolate(local, [0, Math.max(0.1, scene.seconds)], [1, 1.035], CLAMP);
  const full = place(W, H, snap * push * drift, F.cx, F.cy);
  const win = place(WIN.w, WIN.h, 1.0, WIN.w / 2, 440); // her whole head, the microphone and her hands' first gestures
  const lerp = (a: number, b: number) => a + (b - a) * p;
  const box = { x: lerp(0, WIN.x), y: lerp(0, WIN.y), w: lerp(W, WIN.w), h: lerp(H, WIN.h), r: lerp(0, WIN.r) };
  const v = { s: lerp(full.s, win.s), x: lerp(full.x, win.x), y: lerp(full.y, win.y) };
  return (
    <div style={{ position: "absolute", left: box.x, top: box.y, width: box.w, height: box.h, borderRadius: box.r, overflow: "hidden", background: C.ink, boxShadow: p > 0 ? `0 24px 60px rgba(21,19,17,${0.3 * p})` : undefined }}>
      <OffthreadVideo muted src={staticFile(reel.host.video)} style={{ position: "absolute", left: v.x, top: v.y, width: W * v.s, height: H * v.s }} />
      {p > 0 ? <div style={{ position: "absolute", inset: 0, borderRadius: box.r, boxShadow: `inset 0 0 0 ${5 * p}px ${C.ink}` }} /> : null}
    </div>
  );
};

const PillCaption: React.FC<{ t: any }> = ({ t }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const now = frame / fps;
  const c = t.captions.find((x: any) => now >= x.from && now < x.to);
  if (!c) return null;
  const pop = spring({ frame: frame - Math.round(c.from * fps), fps, config: { damping: 14, stiffness: 170, mass: 0.6 } });
  const split = c.kind === "split";
  const size = split ? 54 : c.cta ? 80 : 66;
  const band = split ? { top: LAYOUT.split.caption[0], height: LAYOUT.split.caption[1] - LAYOUT.split.caption[0] } : { top: LAYOUT.hostCaption.top, height: LAYOUT.hostCaption.maxHeight };
  return (
    <div style={{ position: "absolute", top: band.top, height: band.height, left: 60, right: 60, display: "flex", alignItems: split ? "center" : "flex-start", justifyContent: "center" }}>
      <div dir="rtl" style={{
        maxWidth: split ? 960 : 860, padding: split ? "12px 30px 14px" : "14px 34px 18px", borderRadius: 30,
        background: "rgba(17,16,15,.86)", boxShadow: "0 10px 30px rgba(0,0,0,.28)",
        fontFamily: FONT, fontWeight: 900, fontSize: size, lineHeight: 1.18, color: "#ffffff", textAlign: "center", direction: "rtl",
        transform: `scale(${0.9 + 0.1 * pop}) translateY(${(1 - pop) * 12}px)`, opacity: Math.min(1, pop * 1.6),
        textWrap: "balance" as never,
      }}>
        {podcastWords(c).map((x: any, i: number, all: any[]) => <span key={i}><span style={x.em ? { color: C.gold } : undefined}>{x.w}</span>{i < all.length - 1 ? " " : ""}</span>)}
      </div>
    </div>
  );
};

export const PodcastReel: React.FC<PodcastProps> = ({ reel, report }) => {
  const { fps } = useVideoConfig();
  const t = podcastTimeline(reel, report);
  const facts = { ...reel.facts, asOf: reel.asOf };
  return (
    <AbsoluteFill style={{ backgroundColor: C.ivory, fontFamily: FONT }}>
      {t.scenes.filter((s: any) => s.kind === "split").map((s: any) => {
        const from = Math.round(s.start * fps);
        const roles = t.roles.map((r: any) => ({ ...r, at: r.at === null ? null : r.at - s.start }));
        const card = s.top === "chart" ? <ChartCard /> : s.top === "compass" ? <CompassCard roles={roles} /> : <LockCard facts={facts} />;
        return (
          <Sequence key={s.id} from={from} durationInFrames={Math.max(1, Math.round(s.seconds * fps))} name={s.id}>
            <AbsoluteFill style={{ backgroundColor: C.ivory }}>
              <div style={{ position: "absolute", left: 0, right: 0, top: LAYOUT.split.card[0], height: LAYOUT.split.card[1] - LAYOUT.split.card[0] }}>{card}</div>
            </AbsoluteFill>
          </Sequence>
        );
      })}
      <HostLayer reel={reel} t={t} />
      <PillCaption t={t} />
      <Audio src={staticFile(reel.voice.mix)} />
    </AbsoluteFill>
  );
};
