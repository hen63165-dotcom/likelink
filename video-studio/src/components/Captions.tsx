// Timed RTL Hebrew captions: big, bold, one short line at a time, the key words in warm gold (#FACC15): gold
// letters over the host's dark frame, a gold marker under ink letters on the ivory split-screen.
// Each caption pops in gently and leaves before the next; captions never overlap each other or the cards
// (their band is fixed per scene kind, see the `top` prop).
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { captionWords } from "../../reels/radar-explainer.mjs";
import { C, CLAMP, FONT } from "../theme";

export type Caption = { text: string; em?: string[]; at: number; until: number };

export const Captions: React.FC<{ captions: Caption[]; top: number; dark?: boolean; size?: number }> = ({ captions, top, dark = true, size = 66 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const now = frame / fps;
  const c = captions.find((x) => now >= x.at && now < x.until);
  if (!c) return null;
  const local = frame - Math.round(c.at * fps);
  const pop = spring({ frame: local, fps, config: { damping: 14, stiffness: 160, mass: 0.6 } });
  const out = interpolate(now, [c.until - 0.18, c.until], [1, 0], CLAMP);
  const words = captionWords(c);
  return (
    <div style={{ position: "absolute", top, left: 56, right: 56, display: "flex", justifyContent: "center", opacity: out }}>
      <div
        dir="rtl"
        style={{
          fontFamily: FONT, fontWeight: 900, fontSize: size, lineHeight: 1.18, textAlign: "center", direction: "rtl",
          color: dark ? "#ffffff" : C.ink,
          textShadow: dark ? "0 4px 18px rgba(0,0,0,.55), 0 0 2px rgba(0,0,0,.8)" : "none",
          transform: `scale(${0.92 + 0.08 * pop}) translateY(${(1 - pop) * 14}px)`,
          textWrap: "balance" as never,
        }}
      >
        {words.map((x, i) => (
          <span key={i}><span style={x.em ? (dark ? { color: C.gold } : { background: C.gold, color: C.ink, padding: "0 10px", borderRadius: 10, boxDecorationBreak: "clone" }) : undefined}>{x.w}</span>{i < words.length - 1 ? " " : ""}</span>
        ))}
      </div>
    </div>
  );
};
