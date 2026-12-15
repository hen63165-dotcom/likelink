// The four Gemini (Veo) clips of the radar film joined into one (2026-12-15; the owner: "combine the clips into one
// video"). Clips go in public/gemini-radar/1.mp4 … 4.mp4 (about 8 s each, 9:16). Gemini writes Hebrew badly, so every
// word on screen is drawn here: the captions of the prompt sheet, the numbers of the radar's reading of 15.12.2026 (60
// new products, 46 over 2,000 similar listings, 3 open), and on every frame "נוצר בבינה מלאכותית" (the pictures are
// AI-made). Hard cuts between clips; the clips' own sound is muted (the trending sound is added in TikTok). Nothing posted.
import { loadFont } from "@remotion/fonts";
import { AbsoluteFill, Easing, OffthreadVideo, Sequence, interpolate, staticFile, useCurrentFrame } from "remotion";

const he = (w: string) => loadFont({ family: "HeeboHe", url: staticFile(`heebo-hebrew-${w}-normal.woff2`), weight: w });
const la = (w: string) => loadFont({ family: "HeeboLa", url: staticFile(`heebo-latin-${w}-normal.woff2`), weight: w });
Promise.all(["500", "800", "900"].flatMap((w) => [he(w), la(w)]));

export const CLIP_SECONDS = [8, 8, 8, 8];
export const GEMINI_RADAR_SECONDS = CLIP_SECONDS.reduce((a, b) => a + b, 0);
const FPS = 30;
const FONT = "HeeboHe, HeeboLa, sans-serif";
const WHITE = "#f5f5f7";
const OPEN = "#30d158";
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const ease = Easing.bezier(0.22, 1, 0.36, 1);

// Each caption: [from, to] in seconds inside its clip, and its lines.
type Cap = { from: number; to: number; lines: React.ReactNode[]; y?: number; size?: number };
const CAPS: Cap[][] = [
  [{ from: 0.2, to: 3.8, lines: ["יש לך מוצר בעגלה."] }, { from: 3.8, to: 8, lines: ["הוא כמעט שלך."] }],
  [{ from: 0.2, to: 4.2, lines: [<><span style={{ direction: "ltr", unicodeBidi: "isolate" }}>2,000+</span> מוכרים</>, "על אותו מוצר"] }, { from: 4.2, to: 8, lines: ["כולם מתחרים", "על אותו קונה."] }],
  [{ from: 0.2, to: 2.8, lines: ["הראדאר של LikeLink", "סורק כל בוקר"] }, { from: 2.8, to: 5.4, lines: ["60 מוצרים חדשים הבוקר:", "46 כבר מלאים"] }, { from: 5.4, to: 8, lines: [<><span style={{ color: OPEN }}>3</span> עוד פתוחים</>] }],
  [{ from: 0.2, to: 4.0, lines: ["מוצר פתוח = פחות מתחרים", <span style={{ color: OPEN }}>= מקום למכור</span>] }, { from: 4.0, to: 8, lines: ["בדקו מוצר בחינם", <span style={{ direction: "ltr", unicodeBidi: "isolate" }}>likelink.ai</span>], size: 92 }],
];

const Caption = ({ cap }: { cap: Cap }) => {
  const f = useCurrentFrame();
  const a = interpolate(f, [cap.from * FPS, (cap.from + 0.5) * FPS], [0, 1], { ...clamp, easing: ease });
  const b = 1 - interpolate(f, [(cap.to - 0.35) * FPS, cap.to * FPS], [0, 1], clamp);
  const o = Math.min(a, b);
  if (o <= 0) return null;
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "flex-start", paddingTop: cap.y ?? 230 }}>
      <div style={{ opacity: o, filter: `blur(${(1 - a) * 14}px)`, transform: `scale(${0.96 + a * 0.04})`, textAlign: "center", direction: "rtl", padding: "0 60px",
        fontFamily: FONT, fontWeight: 900, fontSize: cap.size ?? 84, lineHeight: 1.12, color: WHITE, letterSpacing: -1.5, textShadow: "0 4px 30px rgba(0,0,0,.75)" }}>
        {cap.lines.map((l, i) => <div key={i}>{l}</div>)}
      </div>
    </AbsoluteFill>
  );
};

export const GeminiRadar: React.FC = () => {
  let at = 0;
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      {CLIP_SECONDS.map((sec, i) => {
        const from = at;
        at += sec * FPS;
        return (
          <Sequence key={i} from={from} durationInFrames={sec * FPS}>
            <OffthreadVideo src={staticFile(`gemini-radar/${i + 1}.mp4`)} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            {CAPS[i].map((c, j) => <Caption key={j} cap={c} />)}
          </Sequence>
        );
      })}
      {/* on every frame: the pictures are AI-made, and where the numbers come from */}
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "flex-end", paddingBottom: 380 }}>
        <div style={{ fontFamily: FONT, fontWeight: 500, fontSize: 30, color: "rgba(245,245,247,.72)", direction: "rtl", textShadow: "0 2px 12px rgba(0,0,0,.8)" }}>
          נוצר בבינה מלאכותית · נתוני הראדאר 15.12.2026
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
