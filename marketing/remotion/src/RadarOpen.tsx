// "60 started running, 46 already full, 3 still open" (2026-12-15, skill minimalistic-graphics; the owner: "a TikTok
// with the radar's problem and solution, curiosity, visits to the site"). Every number is the radar's own reading of
// the morning of 15.12.2026 (the hunter's race on the real pool, run 49550690123): the radar's way read 60 new
// listings that started selling fast, 46 of them came back SATURATED (over 2,000 similar listings on AliExpress) and
// 3 came back early (the market open and the world quiet). 16 = Radar 2's sealed mornings in a row (the pulse, 15.12).
// One dot = one product, the whole way through: grey = sold by over 2,000 sellers, emerald = still open.
// Silent on purpose: the trending sound is added in TikTok's own library. No promise, no "לא/אין".
import { loadFont } from "@remotion/fonts";
import { AbsoluteFill, Easing, interpolate, staticFile, useCurrentFrame } from "remotion";

const he = (w: string) => loadFont({ family: "HeeboHe", url: staticFile(`heebo-hebrew-${w}-normal.woff2`), weight: w });
const la = (w: string) => loadFont({ family: "HeeboLa", url: staticFile(`heebo-latin-${w}-normal.woff2`), weight: w });
Promise.all(["500", "800", "900"].flatMap((w) => [he(w), la(w)]));

export const RADAR_OPEN_SECONDS = 17;
const FPS = 30;
const FONT = "HeeboHe, HeeboLa, sans-serif";
const BG = "#fbfbfd";
const INK = "#18181b";
const MUTED = "#a1a1aa";
const FULL = "#d4d4d8";
const OPEN = "#10b981";
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const ease = Easing.bezier(0.45, 0, 0.2, 1);
const s = (sec: number) => Math.round(sec * FPS);

// The 60 products of that morning, on a 6 × 10 grid; which 46 were full and which 3 stayed open is fixed here
// (positions only: the counts are the reading's, the order is drawn).
const COLS = 6, ROWS = 10, GAP = 96, DOT = 54;
const OPEN_AT = new Set([13, 34, 52]);
// 46 of the 57 others, in a fixed shuffled order (a test-free check below: exactly 46, none of the 3 open).
const FULL_AT = new Set(Array.from({ length: 60 }, (_, i) => i).filter((i) => !OPEN_AT.has(i)).sort((a, b) => ((a * 37) % 61) - ((b * 37) % 61)).slice(0, 46));
if (FULL_AT.size !== 46 || [...OPEN_AT].some((i) => FULL_AT.has(i))) throw new Error("the reading is 46 full and 3 open");
const fade = (f: number, a: number, b: number) => interpolate(f, [s(a), s(b)], [0, 1], { ...clamp, easing: ease });

const Line = ({ children, size, color = INK, weight = 900 }: { children: React.ReactNode; size: number; color?: string; weight?: number }) => (
  <div style={{ fontFamily: FONT, fontWeight: weight, fontSize: size, color, lineHeight: 1.12, textAlign: "center", direction: "rtl", letterSpacing: -1 }}>{children}</div>
);

export const RadarOpen: React.FC = () => {
  const f = useCurrentFrame();
  const grid = fade(f, 0, 0.9);
  const greyed = fade(f, 3.4, 4.6);
  const others = fade(f, 7.2, 8.2); // the 11 the radar read but kept back (the world already knew them)
  const focus = fade(f, 8.2, 9.2);
  const toLock = fade(f, 10.6, 11.6);
  const chain = interpolate(f, [s(11.8), s(13.8)], [0, 16], clamp);
  const cta = fade(f, 14.2, 15.0);

  const text = f < s(3.4) ? 0 : f < s(7.2) ? 1 : f < s(10.6) ? 2 : f < s(14.2) ? 3 : 4;
  const tIn = (a: number) => fade(f, a, a + 0.35);

  const gridW = (COLS - 1) * GAP, gridH = (ROWS - 1) * GAP;
  const ox = 540 - gridW / 2, oy = 1060 - gridH / 2;

  return (
    <AbsoluteFill style={{ background: BG }}>
      {/* the dots: one per product */}
      <svg width={1080} height={1920} style={{ position: "absolute", inset: 0, opacity: 1 - toLock }}>
        {Array.from({ length: 60 }, (_, i) => {
          const c = i % COLS, r = Math.floor(i / COLS);
          const isOpen = OPEN_AT.has(i), isFull = FULL_AT.has(i);
          const appear = fade(f, (i % 12) * 0.05, (i % 12) * 0.05 + 0.6) * grid;
          let fill = OPEN, op = appear;
          if (isFull) { fill = greyed > 0.5 ? FULL : OPEN; op = appear * (1 - focus * 0.55); }
          else if (!isOpen) { fill = others > 0.5 ? FULL : OPEN; op = appear * (1 - focus * 0.55); }
          const grow = isOpen ? 1 + focus * 0.45 : 1;
          return <circle key={i} cx={ox + c * GAP} cy={oy + r * GAP} r={(DOT / 2) * grow} fill={fill} opacity={op} />;
        })}
      </svg>

      {/* the lock and the 16 sealed mornings */}
      <AbsoluteFill style={{ opacity: toLock * (1 - cta), alignItems: "center", justifyContent: "center", transform: `translateY(${40 + (1 - toLock) * 40}px)` }}>
        <svg width={260} height={300} viewBox="0 0 260 300">
          <path d="M60 130 V90 a70 70 0 0 1 140 0 V130" fill="none" stroke={INK} strokeWidth={22} strokeLinecap="round" />
          <rect x={30} y={130} width={200} height={150} rx={6} fill={INK} />
          <circle cx={130} cy={195} r={20} fill={OPEN} />
        </svg>
        <div style={{ display: "flex", gap: 14, marginTop: 60, direction: "ltr" }}>
          {Array.from({ length: 16 }, (_, i) => (
            <div key={i} style={{ width: 40, height: 40, background: i < chain ? OPEN : FULL, transition: "none" }} />
          ))}
        </div>
      </AbsoluteFill>

      {/* the words, one beat at a time */}
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "flex-start", paddingTop: 170 }}>
        {text === 0 && (
          <div style={{ opacity: tIn(0) }}>
            <Line size={96}>60 מוצרים חדשים</Line>
            <Line size={96}>התחילו לרוץ הבוקר</Line>
          </div>
        )}
        {text === 1 && (
          <div style={{ opacity: tIn(3.4) }}>
            <Line size={190} color={MUTED}>46</Line>
            <Line size={76}>מהם כבר נמכרים</Line>
            <Line size={76}>אצל יותר מ־2,000 מוכרים</Line>
          </div>
        )}
        {text === 2 && (
          <div style={{ opacity: tIn(7.2) }}>
            <Line size={190} color={OPEN}>3</Line>
            <Line size={76}>עוד פתוחים</Line>
            <Line size={76}>וגם בעולם עוד שקט</Line>
          </div>
        )}
        {text === 3 && (
          <div style={{ opacity: tIn(10.6) }}>
            <Line size={80}>הראדאר בודק כל בוקר</Line>
            <Line size={80}>וחותם מראש בביטקוין</Line>
          </div>
        )}
        {text === 4 && (
          <div style={{ opacity: cta }}>
            <Line size={84}>בדקו מוצר</Line>
            <Line size={84}>לפני שאתם קונים</Line>
          </div>
        )}
      </AbsoluteFill>

      {text === 3 && (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "flex-end", paddingBottom: 560, opacity: fade(f, 12.4, 13.0) }}>
          <Line size={62} weight={800}>16 בקרים ברצף</Line>
        </AbsoluteFill>
      )}

      {text === 4 && (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", opacity: cta, transform: `scale(${0.96 + cta * 0.04})` }}>
          <div style={{ background: INK, padding: "34px 64px" }}>
            <div style={{ fontFamily: FONT, fontWeight: 900, fontSize: 104, color: BG, direction: "ltr", letterSpacing: 2 }}>likelink.ai</div>
          </div>
          <div style={{ marginTop: 40 }}><Line size={56} weight={800} color={INK}>הבדיקה חינמית · הקישור בביו</Line></div>
        </AbsoluteFill>
      )}

      {/* the source line, on every frame */}
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "flex-end", paddingBottom: 440 }}>
        <Line size={34} weight={500} color={MUTED}>נתוני הראדאר · בוקר 15.12.2026</Line>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
