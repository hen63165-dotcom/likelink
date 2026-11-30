// The split-screen explainer: the radar's card on warm ivory in the top half, the caption on the seam, the
// host in a framed podcast window in the bottom half. Fixed bands, so nothing overlaps: the card lives in
// 230–800, the caption in 810–990, the host in 1010–1890 (Instagram's own bar covers the top 230 px).
import { AbsoluteFill } from "remotion";
import { C, FONT } from "../theme";
import { AiLabel, HostMedia } from "./Host";
import type { HostMedia as Media } from "./Host";
import { Captions } from "./Captions";
import type { Caption } from "./Captions";

export const BANDS = { card: [230, 800], caption: [810, 990], host: [1010, 1890] } as const;

export const SplitScene: React.FC<{ host: Media; card: React.ReactNode; captions: Caption[] }> = ({ host, card, captions }) => (
  <AbsoluteFill style={{ backgroundColor: C.ivory, fontFamily: FONT }}>
    <div style={{ position: "absolute", left: 0, right: 0, top: BANDS.card[0], height: BANDS.card[1] - BANDS.card[0] }}>{card}</div>
    <div style={{ position: "absolute", left: 56, right: 56, top: BANDS.caption[0] - 6, height: 1, background: C.hair }} />
    <Captions captions={captions} top={BANDS.caption[0] + 22} dark={false} size={56} />
    <div style={{ position: "absolute", left: 40, right: 40, top: BANDS.host[0], height: BANDS.host[1] - BANDS.host[0], borderRadius: 36, overflow: "hidden", background: C.ink, boxShadow: "0 24px 60px rgba(21,19,17,.28)" }}>
      <HostMedia host={host} focus="50% 47%" zoom={[1.18, 1.26]} />
      <div style={{ position: "absolute", inset: 0, borderRadius: 36, boxShadow: `inset 0 0 0 6px ${C.ink}` }} />
      <AiLabel top={24} left={24} />
    </div>
  </AbsoluteFill>
);
