// The radar's host: the permanent character (public/brand/radar-host.jpg, copied into the studio at render
// time) with a slow, smooth camera move, or an imported talking-head clip when the reel names one. She is an
// original animated character, so "דמות AI" is on every frame she is in.
import { AbsoluteFill, Img, OffthreadVideo, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { C, CLAMP, FONT } from "../theme";

export type HostMedia = { image?: string | null; video?: string | null };

export const HostMedia: React.FC<{ host: HostMedia; focus?: string; zoom?: [number, number] }> = ({ host, focus = "50% 40%", zoom = [1.04, 1.12] }) => {
  const frame = useCurrentFrame();
  const { durationInFrames, fps } = useVideoConfig();
  const t = frame / Math.max(1, durationInFrames - 1);
  const scale = interpolate(t, [0, 1], zoom, CLAMP);
  const drift = Math.sin((frame / fps) * 0.9) * 6; // a breath, never a jump
  const style: React.CSSProperties = { width: "100%", height: "100%", objectFit: "cover", objectPosition: focus, transform: `scale(${scale}) translateY(${drift}px)`, transformOrigin: focus };
  return host.video ? <OffthreadVideo src={staticFile(host.video)} style={style} /> : <Img src={staticFile(host.image || "brand/radar-host.jpg")} style={style} />;
};

export const AiLabel: React.FC<{ top?: number; left?: number }> = ({ top = 268, left = 40 }) => (
  <div style={{ position: "absolute", top, left, padding: "8px 18px", borderRadius: 999, background: "rgba(21,19,17,.62)", color: C.ivory, fontFamily: FONT, fontWeight: 500, fontSize: 26, direction: "rtl" }}>דמות AI</div>
);

/** The host over the whole frame, for the hook and the call to action. */
export const HostScene: React.FC<{ host: HostMedia }> = ({ host }) => (
  <AbsoluteFill style={{ backgroundColor: C.ink }}>
    <HostMedia host={host} focus="50% 38%" />
    {/* a soft ink gradient at the bottom so the white captions read on any frame */}
    <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(21,19,17,0) 45%, rgba(21,19,17,.55) 78%, rgba(21,19,17,.7) 100%)" }} />
    <AiLabel />
  </AbsoluteFill>
);
